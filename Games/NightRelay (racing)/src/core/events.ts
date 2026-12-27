/** Typed domain events. Every event carries the simulation tick and a unique id. */
export type DeviceId = 'scanner' | 'pulse' | 'decoy' | 'shield' | 'overdrive' | 'visor' | 'clearance' | 'aero' | 'slick'
export type ReasonCode = 'NO TARGET' | 'NO LOCK' | 'NOT STEADY' | 'CHARGING' | 'LOW POWER' | 'PASS USED' | 'NO PASS' | 'HOT' | 'NO SIGHT' | 'RESERVED' | 'RACE OVER' | 'RECORDED' | 'BUSY' | 'TOO EARLY' | 'TOO SLOW'
export type LockEnd = 'hit' | 'decoy' | 'shield' | 'clearance' | 'sight' | 'range' | 'angle' | 'cancelled'

interface Payloads {
  RaceStarted: object
  GatePassed: { car: number; gate: number; time: number }
  SectorDone: { car: number; sector: number; time: number }
  ScanStarted: { car: number; target: number }
  ScanInterrupted: { car: number; target: number }
  ScanCompleted: { car: number; target: number }
  PassSpent: { car: number; use: 'express' | 'defense' }
  LockCommitted: { car: number; target: number; lock: number; duration: number }
  LockEnded: { car: number; target: number; lock: number; how: LockEnd }
  AttackDeflected: { car: number; target: number; perfect: boolean }
  PulseHit: { car: number; target: number }
  DecoyReleased: { car: number; fooled: number }
  SlickArmed: { car: number }
  SlickDropped: { car: number; slick: number }
  SlickHit: { car: number; target: number; slick: number }
  ShieldRaised: { car: number; bearing: number }
  DeviceRejected: { car: number; device: DeviceId; reason: ReasonCode }
  OverdriveOn: { car: number }
  OverdriveOff: { car: number }
  VisorToggled: { car: number; on: boolean }
  BranchEntered: { car: number; branch: 'low' | 'up' }
  BarrierHit: { car: number; energy: number; side: number; speed: number; x: number; y: number; z: number }
  Scrape: { car: number; energy: number; side: number; x: number; y: number; z: number }
  CarContact: { car: number; target: number; energy: number; x: number; y: number; z: number }
  CleanPass: { car: number; target: number }
  Overtake: { car: number; target: number }
  Recovered: { car: number; auto: boolean }
  JointCrossed: { car: number }
  ShiftStarted: { car: number; gear: number; up: boolean }
  Landing: { car: number; force: number }
  CarFinished: { car: number; place: number; time: number }
  RaceFinished: { car: number; place: number; time: number }
  PaceAssist: { car: number; on: boolean }
}
export type EventType = keyof Payloads
export type GameEvent<K extends EventType = EventType> = { [T in K]: { type: T; id: number; tick: number } & Payloads[T] }[K]

export class EventLog {
  /** Events raised since the last drain, in deterministic order. */
  readonly queue: GameEvent[] = []
  tick = 0
  private nextId = 1
  emit<K extends EventType>(type: K, payload: Payloads[K]): void {
    this.queue.push({ type, id: this.nextId++, tick: this.tick, ...payload } as unknown as GameEvent)
  }
  drain(into: GameEvent[]): void { for (const e of this.queue) into.push(e); this.queue.length = 0 }
}
