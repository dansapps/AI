import { Game } from './app/Game.ts'

const canvas = document.getElementById('view') as HTMLCanvasElement, root = document.getElementById('ui') as HTMLElement
const fail = (e: unknown): void => {
  console.error(e); const gl = document.createElement('canvas').getContext('webgl2')
  root.innerHTML = ''; const d = document.createElement('div'); d.className = 'screen boot'; d.innerHTML = '<div class="column"><div class="error"><h2></h2><p></p></div></div>'
  d.querySelector('h2')!.textContent = gl ? 'The game could not start' : 'This browser cannot run WebGL 2'
  const why = e instanceof Error ? e.message : String(e), cut = e instanceof Error && e.name === 'Incomplete'
  d.querySelector('p')!.textContent = cut ? why : gl ? `Reload the page to try again. Details: ${why}` : 'Turn on hardware acceleration in the browser settings, or open the game in a current desktop browser.'
  root.append(d)
}
try {
  const game = new Game(canvas, root)
  if (new URLSearchParams(location.search).has('dev')) { game.enableDev(); (window as unknown as { __game: Game }).__game = game }
  await game.boot(); document.documentElement.dataset.ready = '1'
} catch (e) { fail(e) }
