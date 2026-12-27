import { type State } from './physics'
import { rad } from './aircraft'
export class Telemetry {
  log: string[] = []
  record(s: State) {
    if (s.tick % 6) return
    const row = [
      s.tick,
      ...s.p.toArray(),
      ...s.v.toArray(),
      ...s.q.toArray(),
      ...s.wind.toArray(),
      s.agl,
      s.rpm,
      s.thrust,
      s.power,
      ...Object.values(s.raw),
      ...Object.values(s.assist),
      ...Object.values(s.actual),
      ...Object.values(s.trim),
    ]
    this.log.push(row.map((x) => +x.toFixed(6)).join(','))
  }
  download() {
    const header =
      'tick,x,y,z,vx,vy,vz,qx,qy,qz,qw,wx,wy,wz,agl,rpm,N,W,' +
      ['raw', 'assist', 'actual', 'trim']
        .flatMap((k) => ['Pitch', 'Bank', 'Pedal', 'Collective'].map((v) => k + v))
        .join(',')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([[header, ...this.log].join('\n')], { type: 'text/csv' }))
    a.download = 'kestrel.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  debug(s: State, frame: number, cpu: number, miss: number, surface: string) {
    const fmt = (x: number[]) => x.map((v) => v.toFixed(3)).join('  ')
    return [
      'Frame ' +
        frame.toFixed(1) +
        ' ms   Physics ' +
        cpu.toFixed(2) +
        ' ms   Lost ' +
        miss.toFixed(2) +
        ' s',
      surface + ' · ' + s.tick + ' ticks',
      'XYZ ' + fmt(s.p.toArray()),
      'Euler ° ' +
        fmt(
          s.e
            .toArray()
            .slice(0, 3)
            .map(Number)
            .map((x) => x / rad),
        ),
      'Forces N ' + fmt(s.force.toArray()),
      'Moments Nm ' + fmt(s.moment.toArray()),
      'Raw ' + fmt(Object.values(s.raw)),
      'Assist ' + fmt(Object.values(s.assist)),
      'Actual ' + fmt(Object.values(s.actual)),
      'Trim ' + fmt(Object.values(s.trim)),
      'Skids ' + s.contacts + '   Vortex ' + s.vortex.toFixed(2),
    ].join('\n')
  }
}
