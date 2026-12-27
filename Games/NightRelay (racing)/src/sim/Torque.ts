/** Normalized engine torque at the crank. */
const TORQUE: [number, number][] = [[0, 0.4], [1000, 0.56], [2500, 0.84], [4500, 1], [6000, 0.985], [7400, 0.88], [8200, 0.74], [8700, 0.1]]
export function torqueCurve(rpm: number): number {
  for (let i = 1; i < TORQUE.length; i++) if (rpm <= TORQUE[i][0]) { const a = TORQUE[i - 1], b = TORQUE[i]; return a[1] + (b[1] - a[1]) * (rpm - a[0]) / (b[0] - a[0]) }
  return 0
}
