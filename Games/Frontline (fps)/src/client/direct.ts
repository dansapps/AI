import { GameRoom, encode, roomOptions, type JoinRequest } from '../shared/room';
import type { GameOptions, GameState, Input } from '../shared/types';
import type { Look } from '../shared/cosmetics';
import { Smoother } from './smoothing';

// Serverless multiplayer: one browser hosts the authoritative room and peers connect over WebRTC.
// Connection codes are exchanged by hand (chat, message, or reading aloud), so no signaling service is needed.
const PREFIX = 'FP1.';
// LAN-only by default. Opting in to internet play adds a public STUN server so peers behind typical home routers
// can discover their public addresses; strict NATs that need a relay (TURN) still cannot connect.
export const network = { internet: false };
const rtc = (): RTCConfiguration => ({ iceServers: network.internet ? [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] : [] });
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64 = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream) { return new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream)).arrayBuffer()); }
export async function encodeSignal(description: RTCSessionDescriptionInit) {
  return PREFIX + toBase64(await pipe(new TextEncoder().encode(JSON.stringify({ t: description.type, s: description.sdp })), new CompressionStream('deflate-raw')));
}
export async function decodeSignal(code: string, expected: RTCSdpType): Promise<RTCSessionDescriptionInit> {
  const trimmed = code.replace(/\s+/g, '');
  if (!trimmed.startsWith(PREFIX)) throw new Error('That is not a Frontline connection code.');
  let parsed: { t?: string; s?: string };
  try { parsed = JSON.parse(new TextDecoder().decode(await pipe(fromBase64(trimmed.slice(PREFIX.length)), new DecompressionStream('deflate-raw')))); }
  catch { throw new Error('The connection code is incomplete. Copy the whole code and try again.'); }
  if (parsed.t !== expected || typeof parsed.s !== 'string') throw new Error(expected === 'offer' ? 'Paste a JOIN code from the player who wants to join.' : 'Paste the REPLY code from the host.');
  return { type: expected, sdp: parsed.s };
}
function gathered(pc: RTCPeerConnection) {
  return new Promise<void>(resolve => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const timer = setTimeout(resolve, 4000);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve(); } });
  });
}
const reliable = (type: string) => !['state', 'input'].includes(type);
type Channels = { control: RTCDataChannel; fast: RTCDataChannel };
function sendOn(channels: Partial<Channels>, data: { type: string }) {
  const channel = reliable(data.type) ? channels.control : channels.fast ?? channels.control;
  if (channel?.readyState === 'open' && channel.bufferedAmount < 1 << 20) channel.send(encode(data));
}

export type ChatMessage = { from: string; hero: string; text: string; comms: boolean };
export type Endorsed = { from: string; kind: string };
export interface Link {
  state: GameState | null; playerId: string; room: string; ping: number; hosting: boolean; spectator?: boolean;
  onDisconnect: (reason: string) => void; onHeroResult: (success: boolean) => void; onChat: (message: ChatMessage) => void; onEndorsed: (message: Endorsed) => void;
  send(input: Input): void; changeHero(heroId: string, look?: Look): void; chat(text: string, comms?: boolean): void; measurePing(): void; close(): void; update(dt: number): void;
  // Emotes, sprays, voice lines, and look changes; endorsements of other people after a match.
  cosmetic(kind: 'emote' | 'spray' | 'voice' | 'look', value: unknown): void; endorse(target: string, kind: string): void;
}

export class DirectHost implements Link {
  readonly room: string; readonly hosting = true; playerId = 'host'; ping = 0;
  onDisconnect = (_reason: string) => {}; onHeroResult = (_success: boolean) => {}; onChat = (_message: ChatMessage) => {}; onPeers = (_count: number) => {}; onEndorsed = (_message: Endorsed) => {};
  private game: GameRoom; private accumulator = 0; private ticker: Worker | null = null; private last = performance.now(); private peers = new Map<string, { pc: RTCPeerConnection; channels: Partial<Channels> }>(); private sequence = 0;
  constructor(options: Partial<GameOptions> & Pick<GameOptions, 'mode' | 'mapId' | 'difficulty'>, heroId: string, name: string, look?: Look) {
    this.room = Math.random().toString(36).slice(2, 8).toUpperCase();
    this.game = new GameRoom(this.room, roomOptions(options));
    // The match keeps running when the host's tab is in the background: animation frames pause there, so a tiny
    // worker supplies the clock. If workers are unavailable the frame loop drives the simulation instead.
    try { this.ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),15)'], { type: 'text/javascript' }))); this.ticker.onmessage = () => this.advance(); } catch { this.ticker = null; }
    this.game.join(this.playerId, { heroId, name, look }, data => { const packet = data as { type: string; success?: boolean }; if (packet.type === 'heroResult') this.onHeroResult(!!packet.success); if (packet.type === 'chat') this.onChat(packet as unknown as ChatMessage); if (packet.type === 'endorsed') this.onEndorsed(packet as unknown as Endorsed); });
  }
  get state() { return this.game.sim.state; }
  get players() { return this.game.members.size; }
  send(input: Input) { this.game.input(this.playerId, input); }
  changeHero(heroId: string, look?: Look) { this.game.hero(this.playerId, heroId, look); }
  chat(text: string, comms = false) { this.game.chat(this.playerId, text, comms); }
  cosmetic(kind: string, value: unknown) { this.game.cosmetic(this.playerId, kind, value); }
  endorse(target: string, kind: string) { this.game.endorse(this.playerId, target, kind); }
  measurePing() {}
  update() { if (!this.ticker) this.advance(); }
  private advance() { const now = performance.now(); this.accumulator += Math.min((now - this.last) / 1000, .25); this.last = now; while (this.accumulator >= 1 / 60) { this.game.tick(); this.accumulator -= 1 / 60; } }
  // Answers a peer's join code; the returned reply code completes the connection on the peer's side.
  async accept(code: string): Promise<string> {
    if (this.game.members.size >= 12) throw new Error('The match already has 12 players.');
    const offer = await decodeSignal(code, 'offer'), pc = new RTCPeerConnection(rtc()), id = `peer-${++this.sequence}-${Math.random().toString(36).slice(2, 7)}`;
    const peer = { pc, channels: {} as Partial<Channels> }; this.peers.set(id, peer);
    const drop = () => { if (!this.peers.has(id)) return; this.peers.delete(id); this.game.leave(id); pc.close(); this.onPeers(this.game.members.size); };
    pc.ondatachannel = event => {
      const channel = event.channel; peer.channels[channel.label === 'fast' ? 'fast' : 'control'] = channel;
      channel.onclose = drop;
      channel.onmessage = message => {
        try {
          const packet = JSON.parse(String(message.data));
          if (packet.type === 'join' && !this.game.members.has(id)) { const error = this.game.join(id, packet as JoinRequest, data => sendOn(peer.channels, data as { type: string })); if (error) sendOn(peer.channels, { type: 'error', message: error } as { type: string }); else this.onPeers(this.game.members.size); }
          else if (packet.type === 'ping') sendOn(peer.channels, { type: 'pong', sent: packet.sent } as { type: string });
          else if (this.game.members.has(id)) this.game.handle(id, packet);
        } catch { /* Malformed peer messages are ignored. */ }
      };
    };
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) drop(); };
    await pc.setRemoteDescription(offer);
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    return encodeSignal(pc.localDescription!);
  }
  // Peers are told the match ended before their connections close, so they leave immediately.
  close() { this.ticker?.terminate(); this.ticker = null; for (const { pc, channels } of this.peers.values()) { sendOn(channels, { type: 'error', message: 'The host ended the match.' } as { type: string }); setTimeout(() => pc.close(), 150); } this.peers.clear(); }
}

export class DirectClient implements Link {
  readonly hosting = false; playerId = ''; room = ''; ping = 0; spectator = false; private smooth = new Smoother();
  get state(): GameState | null { return this.smooth.state; }
  onDisconnect = (_reason: string) => {}; onHeroResult = (_success: boolean) => {}; onChat = (_message: ChatMessage) => {}; onEndorsed = (_message: Endorsed) => {};
  private pc: RTCPeerConnection | null = null; private channels: Partial<Channels> = {}; private joined = false;
  // Creates the join code. Call connect() with the host's reply code to finish.
  async invite(): Promise<string> {
    this.close(); const pc = new RTCPeerConnection(rtc()); this.pc = pc;
    this.channels = { control: pc.createDataChannel('control'), fast: pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }) };
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    return encodeSignal(pc.localDescription!);
  }
  async connect(reply: string, request: JoinRequest): Promise<void> {
    const pc = this.pc; if (!pc) throw new Error('Create a join code first.');
    await pc.setRemoteDescription(await decodeSignal(reply, 'answer'));
    const { control, fast } = this.channels as Channels;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { reject(new Error('Could not reach the host. Both players must be on the same network, and the host must paste your current join code.')); this.close(); }, 15000);
      const receive = (message: MessageEvent) => {
        const packet = JSON.parse(String(message.data));
        if (packet.type === 'welcome') { clearTimeout(timeout); this.joined = true; this.playerId = packet.id; this.room = packet.room; this.spectator = !!packet.spectator; this.smooth.set(packet.state); resolve(); }
        else if (packet.type === 'state') { if (this.joined) this.smooth.set(packet.state); }
        else if (packet.type === 'error') { if (!this.joined) { clearTimeout(timeout); reject(new Error(packet.message)); this.close(); } else { this.joined = false; this.onDisconnect(packet.message); } }
        else if (packet.type === 'heroResult') this.onHeroResult(packet.success);
        else if (packet.type === 'chat') this.onChat(packet);
        else if (packet.type === 'endorsed') this.onEndorsed(packet);
        else if (packet.type === 'pong') this.ping = Math.round(performance.now() - packet.sent);
      };
      control.onmessage = receive; fast.onmessage = receive;
      control.onopen = () => control.send(JSON.stringify({ type: 'join', ...request }));
      if (control.readyState === 'open') control.onopen(new Event('open'));
      const lost = () => { if (this.joined) { this.joined = false; this.onDisconnect('The host ended the match or the connection was lost.'); } };
      control.onclose = lost; pc.onconnectionstatechange = () => { if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) lost(); };
    });
  }
  send(input: Input) { sendOn(this.channels, { type: 'input', input: { ...input, viewTime: this.smooth.viewTime } } as { type: string }); }
  changeHero(heroId: string, look?: Look) { sendOn(this.channels, { type: 'hero', heroId, look } as { type: string }); }
  chat(text: string, comms = false) { sendOn(this.channels, { type: 'chat', text, comms } as { type: string }); }
  cosmetic(kind: string, value: unknown) { sendOn(this.channels, { type: 'cosmetic', kind, value } as { type: string }); }
  endorse(target: string, kind: string) { sendOn(this.channels, { type: 'endorse', target, kind } as { type: string }); }
  measurePing() { sendOn(this.channels, { type: 'ping', sent: performance.now() } as { type: string }); }
  update() {}
  close() { this.joined = false; if (this.channels.control) this.channels.control.onclose = null; this.pc?.close(); this.pc = null; this.channels = {}; this.smooth.clear(); }
}
