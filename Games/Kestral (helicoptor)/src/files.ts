// Files that come with the game. On a web server they lie next to the page; in the single-file
// version they are part of the page itself, as text.
const ready = new Map<string, string>()
const types: Record<string, string> = { jpg: 'image/jpeg', webp: 'image/webp', json: 'application/json' }
export function fileUrl(path: string): string {
  const old = ready.get(path)
  if (old) return old
  const el = document.getElementById('file:' + path)
  let url = import.meta.env.BASE_URL + path
  if (el) {
    const text = el.textContent!,
      raw = atob(text),
      bytes = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
    const kind = el.dataset.kind ?? path.split('.').pop()!
    url = URL.createObjectURL(new Blob([bytes], { type: types[kind] ?? 'application/octet-stream' }))
    el.remove()
  }
  ready.set(path, url)
  return url
}
export async function readFile(path: string) {
  const r = await fetch(fileUrl(path))
  if (!r.ok) throw Error(path + ' is missing')
  return r.arrayBuffer()
}
