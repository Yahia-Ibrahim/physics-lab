export type Vec3 = [number, number, number]
export type BodyState = { name: string; position: Vec3; velocity: Vec3 }
export type SimulationState = { time: number; bodies: BodyState[] }
export type BodyInput = BodyState & { mass: number; radius: number }
export type Body = BodyInput & { readonly id: string; color: string; tracked: boolean }
export type StreamFrame =
  | { type: 'initialized'; state: SimulationState }
  | { type: 'batch'; index: number; states: SimulationState[] }
  | { type: 'completed'; batches: number }
  | { type: 'error'; message: string }
