import { limit, rad } from './aircraft'
import { fileUrl } from './files'
// Orthographic globe. Encode the sphere's normal in view space, then rotate into geographic coordinates.
export function picker(
  canvas: HTMLCanvasElement,
  latitude: HTMLInputElement,
  longitude: HTMLInputElement,
) {
  const ctx = canvas.getContext('2d')!,
    img = new Image(),
    w = canvas.width,
    h = canvas.height
  const image = ctx.createImageData(w, h),
    rgb = image.data
  let pixels: Uint8ClampedArray | undefined
  let cx = +longitude.value * rad,
    cy = +latitude.value * rad
  let radius = h * 0.469,
    moved = false,
    lastX = 0,
    lastY = 0
  function unproject(x: number, y: number) {
    const u = (x - w / 2) / radius,
      v = (h / 2 - y) / radius
    const z = Math.sqrt(Math.max(0, 1 - u * u - v * v))
    const lat = Math.asin(limit(v * Math.cos(cy) + z * Math.sin(cy)))
    const lon = cx + Math.atan2(u, z * Math.cos(cy) - v * Math.sin(cy))
    return [lat, Math.atan2(Math.sin(lon), Math.cos(lon))]
  }
  function draw() {
    if (!pixels) return
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        const r2 = ((x - w / 2) ** 2 + (y - h / 2) ** 2) / radius ** 2
        rgb[i + 3] = 255
        if (r2 > 1) {
          const glow = Math.exp((1 - r2) * 7)
          rgb[i] = 9 + 30 * glow
          rgb[i + 1] = 21 + 75 * glow
          rgb[i + 2] = 32 + 128 * glow
          continue
        }
        const [lat, lon] = unproject(x, y)
        const idx =
          ((Math.floor((lon / (2 * Math.PI) + 0.5) * img.width) % img.width) +
            Math.min(img.height - 1, Math.floor((0.5 - lat / Math.PI) * img.height)) * img.width) *
          4
        const shade = 0.62 + Math.sqrt(1 - r2) * 0.48 - (0.23 * (x - w / 2)) / radius
        for (let j = 0; j < 3; j++) rgb[i + j] = pixels[idx + j] * shade + (j + 1) * 28 * r2 ** 7
      }
    ctx.putImageData(image, 0, 0)
    const a = +latitude.value * rad,
      d = +longitude.value * rad - cx
    if (Math.cos(cy) * Math.cos(d) * Math.cos(a) + Math.sin(a) * Math.sin(cy) > 0) {
      const x = w * 0.5 + radius * Math.cos(a) * Math.sin(d),
        y = h * 0.5 - radius * (Math.sin(a) * Math.cos(cy) - Math.cos(a) * Math.cos(d) * Math.sin(cy))
      ctx.strokeStyle = 'white'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x, y, 8, 0, 7)
      ctx.fillStyle = '#ff6528'
      ctx.fill()
      ctx.stroke()
    }
    ctx.fillStyle = '#afc2ce'
    ctx.font = '14px sans-serif'
    ctx.fillText('Drag to rotate', 14, h - 32)
    ctx.fillText('Scroll to zoom', 14, h - 13)
  }
  function focus() {
    cx = +longitude.value * rad
    cy = +latitude.value * rad
    draw()
  }
  latitude.onchange = longitude.onchange = focus
  img.onload = () => {
    const buffer = document.createElement('canvas')
    buffer.width = img.width
    buffer.height = img.height
    const c = buffer.getContext('2d')!
    c.drawImage(img, 0, 0)
    pixels = c.getImageData(0, 0, img.width, img.height).data
    draw()
  }
  img.src = fileUrl('earth.jpg')
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    lastX = e.clientX
    lastY = e.clientY
    moved = false
  }
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return
    const dx = e.clientX - lastX,
      dy = e.clientY - lastY
    if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return
    moved = true
    lastX = e.clientX
    lastY = e.clientY
    cx -= dx / radius
    cy = limit(cy + dy / radius, -Math.PI / 2, Math.PI / 2)
    draw()
  }
  canvas.onpointerup = (e) => {
    const b = canvas.getBoundingClientRect(),
      x = ((e.clientX - b.left) * w) / b.width,
      y = ((e.clientY - b.top) * h) / b.height
    if (moved || Math.hypot(x - w / 2, y - h / 2) > radius) return
    const [a, d] = unproject(x, y)
    latitude.value = limit(a / rad, -85, 85).toFixed(5)
    longitude.value = (d / rad).toFixed(5)
    draw()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    radius = limit(radius * Math.exp(-e.deltaY * 0.002), h * 0.46, h * 3)
    draw()
  }
  return focus
}
