/** Browser playback for the supplied Night Relay cues. Durations are in seconds. */
export declare class NightRelayScore {
  constructor(context: AudioContext, output?: AudioNode, folder?: string)
  readonly state: 'off' | 'cruise' | 'pursuit' | 'combat'
  /** Returns any failed cues. Missing files do not prevent the race from starting. */
  load(): Promise<string[]>
  /** Invoke on a user gesture. */
  start(): Promise<string[]>
  setVolume(value: number): void
  setWarning(active: boolean): void
  setPursuit(active: boolean): void
  engage(): void
  update(dtSeconds: number): void
  stop(): void
  dispose(): void
}
