import { Rng } from '../core/math.ts'
import { TUNING } from '../data/tuning.ts'
import type { Branch } from '../track/TrackGraph.ts'
import { Vehicle } from './Vehicle.ts'

export type DeviceState = 'ready' | 'acquiring' | 'active' | 'cooldown' | 'unavailable'
/** Common state machine shared by every device. Lamps, audio, HUD and rules all read this object. */
export interface Device { state: DeviceState; t: number; total: number }
const dev = (): Device => ({ state: 'ready', t: 0, total: 0 })

export interface Commands {
  scan: boolean; boost: boolean
  pulse: boolean; decoy: boolean; shield: boolean; clearance: boolean; visor: boolean; cycle: boolean; recover: boolean; slick: boolean
}
export const newCommands = (): Commands => ({ scan: false, boost: false, pulse: false, decoy: false, shield: false, clearance: false, visor: false, cycle: false, recover: false, slick: false })

export class CarState {
  readonly v: Vehicle
  readonly rng: Rng
  readonly index: number
  readonly name: string
  cmd = newCommands()
  energy = TUNING.energy.capacity
  regenWait = 0
  scanner = dev(); pulse = dev(); decoy = dev(); shield = dev(); overdrive = dev(); visor = dev(); slick = dev()
  /** Oil on the tires: which slick, and how long this car is safe from the next one. */
  slickOn = -1; slickSafe = 0; slicksHit = 0; slicksLanded = 0
  scanTarget = -1; scanLink = 0; scanGrace = 0; scanValid = false; scanHeld = false; scanAnnounced = false
  heat = 0; reserveAssist = false
  shieldBearing = 0; shieldAge = 0; shieldUsed = false
  decoysSeen: number[] = []
  target = -1; prefer = -1; targetHold = 0; targetLost = 0; targetRange = 0; targetAngle = 0; targetValid = false
  pulsed = 0; protectedT = 0
  evidence = false; pass = false; reserved = false; passUse: '' | 'express' | 'defense' = ''
  // Race bookkeeping
  progress = 0; bestProgress = 0; gate = 0; place = 1; finished = false; finishTime = 0; splits: number[] = []
  route: Branch | '' = ''
  contacts = 0; barrierHits = 0; scrapes = 0; overtakes = 0; defenses = 0; attacksTaken = 0; attacksLanded = 0; recoveries = 0; topSpeed = 0
  safeS = 0; safeEdge: 0 | 1 | 2 | 3 = 0; stuck = 0; flipped = 0; recoverHold = 0
  passBonus: number[] = []; contactWith: number[] = []
  jointIndex = 0; scrapeWait = 0

  constructor(index: number, name: string, seed: number) {
    this.index = index; this.name = name; this.v = new Vehicle(index); this.rng = new Rng(seed * 7919 + index * 104729)
  }
}
