import * as THREE from 'three'
import '@fontsource-variable/saira/wdth.css'

export const FONT = '"Saira Variable", "Saira", sans-serif'
let ready: Promise<unknown> | null = null
/** The bundled face must be ready before any canvas label is drawn. */
export const loadFonts = (): Promise<unknown> => ready ??= Promise.all([400, 500, 600, 700, 800].map(w => document.fonts.load(`${w} 40px "Saira Variable"`, 'ABC 0123')))

export function drawTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, mip = true): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d'); if (!g) throw new Error('2D canvas is unavailable')
  draw(g, w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
  return t
}
export function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, o: { weight?: number; color?: string; align?: CanvasTextAlign; stretch?: CanvasFontStretch; spacing?: number; base?: CanvasTextBaseline } = {}): void {
  g.font = `${o.weight ?? 600} ${size}px ${FONT}`
  if (o.stretch) g.fontStretch = o.stretch
  g.letterSpacing = `${o.spacing ?? 0}px`; g.fillStyle = o.color ?? '#fff'; g.textAlign = o.align ?? 'center'; g.textBaseline = o.base ?? 'middle'
  g.fillText(s, x, y)
}
