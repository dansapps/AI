// Stands in for src/world.ts in the single file, which cannot carry the globe's libraries
export async function world(): Promise<never> {
  throw Error('World streaming needs a Cesium ion token and the web version. Both local landscapes are available.')
}
