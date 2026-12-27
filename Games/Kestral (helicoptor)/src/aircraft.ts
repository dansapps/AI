export const A = {
  // kg, m/s², kg/m³, m, rad⁻¹, rad/s, W, N·m and seconds
  mass: 1350,
  g: 9.80665,
  rho: 1.225,
  radius: 5.05,
  blades: 3,
  chord: 0.18,
  liftSlope: 5.65,
  rpm: 400,
  omega: (400 * Math.PI) / 30,
  engine: 310000,
  maxTorque: 7900,
  efficiency: 0.94,
  governorLag: 0.24,
  // kg m² about CG, X right, Y up, Z aft
  inertia: [2100, 2850, 920],
  rotorInertia: 465,
  hubHeight: 1.45,
  tailArm: 5.4,
  tailHeight: 0.28,
  gear: 5.35,
  // equivalent frontal areas m²; skid contact geometry relative to CG (m)
  area: [3.7, 4.3, 1.45],
  skidHalfWidth: 0.94,
  skidHalfLength: 1.11,
  skidDepth: 1.22,
  // pitch and disk tilt radians, 1/e response times in seconds
  pitchMin: 0.023,
  pitchRange: 0.224,
  tilt: 0.155,
  flapTime: 0.092,
  servoTime: 0.055,
  inflowTime: 0.21,
  // skid vertical N/m, N·s/m, dry friction, max tail thrust N
  spring: 160000,
  damper: 12900,
  friction: 0.79,
  tailLimit: 2050,
}
export const dt = 1 / 120,
  kt = 0.514444,
  rad = Math.PI / 180
export const limit = (n: number, l = -1, h = 1) => Math.max(l, Math.min(h, n))
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export type Surface = {
  height: (x: number, z: number) => number
  water: (x: number, z: number) => boolean
  strike?: (x: number, y: number, z: number, r: number) => boolean
}
