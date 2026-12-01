export type Vec = [number, number, number]
export type Kind = 'star' | 'ocean' | 'rock' | 'gas' | 'ice'
export type PresetId = 'three' | 'binary' | 'solar' | 'blank'

export interface Body {
  id: string
  name: string
  kind: Kind
  color: string
  mass: number
  radius: number
  displayRadius: number
  trailDays: number
  trailStart?: number
  position: Vec
  velocity: Vec
  ringed?: boolean
}

export interface Collision {
  id: string
  position: Vec
  color: string
  names: [string, string]
}

export interface BodyPatch {
  mass?: number
  position?: (number | null)[]
  velocity?: (number | null)[]
}

export function copyBody(body: Body): Body {
  return { ...body, position: [...body.position], velocity: [...body.velocity] }
}

export const G = 0.0002959122082855911 // AU³ / (solar mass × day²)
export const DT = 0.25 // days per integration step
export const DAYS_PER_SECOND = 2
export const MAX_BODIES = 32
export const SPEEDS = [0.25, 1, 4, 16] as const

export interface TrailPoint { position: Vec; day: number }
export type Trails = Record<string, TrailPoint[]>

export interface PlacementMark {
  index: number
  name: string
  day: number
  kind: 'launch' | 'placement'
}

export interface State {
  lastPlacement?: PlacementMark
  dayMarks?: {index:number; day:number}[]
  bodies: Body[]
  day: number
  playing: boolean
  speed: number
  start: number
  cursor: number
  end: number
  startDay: number
  endDay: number
  revision: number
  reset: number
  trails?: Trails
  collisions: Collision[]
}

export type Command =
  | { type: 'preset'; preset: PresetId }
  | { type: 'play'; playing: boolean }
  | { type: 'hold'; held: boolean }
  | { type: 'speed'; speed: number }
  | { type: 'step' }
  | { type: 'rewind' }
  | { type: 'seek'; index: number }
  | { type: 'add'; body: Body; kind?: PlacementMark['kind'] }
  | { type: 'edit'; id: string; patch: BodyPatch }
  | { type: 'predict'; body: Body; sequence: number; reference?: string }
  | { type: 'visibility'; visible: boolean }

export type WorkerMessage =
  | { type: 'state'; state: State }
  | { type: 'preview'; sequence: number; path: Vec[]; reference?: string }
