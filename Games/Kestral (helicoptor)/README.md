# Kestrel

![Kestrel: a run through the gorge, a fight at sunset and patrol boats on the fjord](docs/demo.webp)

Two games in one: helicopter combat missions in the mountains of Raven Fjord, and the original flight simulator with its full flight model.

## Play

Open **`Kestrel.html`** in a browser (double click). Everything is inside that one file, so it needs no server and no internet connection, and it can be copied to another PC. It needs WebGL 2 with hardware acceleration.

### Missions

| | |
| --- | --- |
| **First Light** | Sink the patrol boats, burn the fuel depot, blind the radar on the ridge and get home through a drone swarm. |
| **Gorge Run** | Race through the canyon against the clock, below the rim, and break the harbor behind it. The Goliath is based there. |
| **No One Left** | Thunderstorm. Stop the convoy, set down under fire, load six people and bring them home. |
| **Last Stand** | Endless waves over the base. Land on the pad between attacks to repair. |

Three difficulties. Each mission saves a checkpoint at every objective, and the best score and rank are kept for each difficulty.

| Control | Mouse and keyboard | Gamepad |
| --- | --- | --- |
| Aim (the nose follows) | Mouse, or arrow keys | Right stick |
| Fly | W A S D | Left stick |
| Climb / descend | Space / C | A / B |
| Sprint | Left Shift | X or press left stick |
| Cannon | Left button, or Enter | RT |
| Guided missiles | Hold right button to lock up to four targets, release to fire | LT |
| Rockets | E | RB |
| Flares against missiles | F | LB |
| Overdrive, when the bar under the hull is full | Q | Press right stick |
| Camera: chase, far, cockpit | V | Y |
| Pause | Esc or P | |

Keys can be changed with the keyboard button on the title screen. The helicopter keeps its height by itself and lifts over rising ground, except on Ace. Kills in quick succession multiply the score up to five times and patch the hull a little. Damage also repairs itself up to the next quarter of the hull after four quiet seconds.

**Settings** has graphics quality, field of view, motion, volume, music, mouse speed and vertical aim. *Auto* starts on High and falls back to Low if frames take longer than 26 ms. *Reduced* motion turns off motion blur and softens the camera shake.

## Free flight

The simulator of the Kestrel H41, a recreational four-seat turbine helicopter. Choose **Free flight** on the title screen, a landscape by clicking its name, and **Fly**. There is no startup checklist. Practice Lake is fictional and contains the airfield, Wachusett Reservoir is surveyed ground, and Raven Fjord is where the missions take place.

### First circuit

Select **Practice Lake**, change **Airborne** to **Helipad**, leave Calm and Assisted on, then fly. Hold W for roughly 2.4 seconds to reach 60% collective. Ease off as the skids lift. Try H once clear of the pad. Gently push forward toward the island about 1.16 km away on heading 015°. As speed builds, reduce collective to check the climb. Pull aft early to slow down, add collective as forward speed falls, and arrest drift using the dot on the low-speed display. Aim for a descent under 150 ft/min over the H. Lower the collective after contact. H will not arrest a fast approach.

| Control | Function |
| --- | --- |
| Arrow keys | Forward, aft, left and right cyclic. Release to center the input. |
| W / S | Increase / decrease collective. The lever stays put on release. |
| A / D | Left / right pedal |
| T / Shift+T | Capture cyclic and pedal trim / progressively clear |
| H | Assisted hover capture below 5 m/s. Deliberate input releases it. |
| C | Cockpit, clear, chase and orbit |
| Drag / scroll / double-click | Look, zoom or change follow distance, recenter |
| U / F / P | Hide flight overlay, fullscreen, pause and settings |
| R held for one second | Reset to selected start |
| Backquote | Toggle engineering diagnostics |

For a panorama use C then U. Mouse drag with the pilot view can look down and out past the panel. On a standard gamepad use the left stick for cyclic, right stick to look, triggers for collective rate and shoulders for yaw. Press a controller button to expose the device to the browser. In **Controls**, select a key to rebind. The calibration drawer accepts separate device and axis numbers, inversion, dead zone and curve. A physical collective must pass within 3 percentage points of the current setting before taking over. On touchscreens use the two circular pads. Focus loss, a hidden page or a controller disconnect requires an explicit resume.

## Develop and test

Use Node 22.17 or newer and npm. The tested environment used Node 26.13.1. On a network share without links and an executable flag, work in a local copy.

```bash
npm ci
npm run dev
npm test
npm run build
npm run pack
```

`npm run build` makes the web version in `dist/`, `npm run pack` makes `Kestrel.html` (needs ImageMagick for the aerial photos). Browser tests after building. They serve their own loopback URLs. Chromium defaults to `/usr/bin/chromium`. Set `CHROME` to another Chromium executable if needed.

```bash
npm run ops
npm run smoke
npm run flight
npm run fixture
npm run benchmark
```

- **ops** lets a test pilot (`tools/bot.js`) fly all four missions at nine times the speed, through the same inputs a person has. `npm run ops -- Kestrel.html` tests the single file.
- **test** runs headless physics, seeded timing, geodesy and the circuit.
- **smoke** uses the production bundle at the root and under `/heli/`. It blocks outside requests. Use a token-free build for this test.
- **flight** creates tick-stamped input records with the headless pilot, replays them through the browser Gamepad API and keyboard on a controlled display clock, and saves screenshots and a 20 Hz CSV in `evidence/`. It never sets the aircraft transform. The pilot input rows in `route.json` are tick, stick X, stick Y, signed left pedal, signed collective rate and hold request. A row covers four 120 Hz ticks.
- **fixture** builds an isolated test bundle with dummy configuration and intercepts the ion endpoints. It runs the real Cesium client against generated elevation tiles, local aerial images and deliberate request failures. No live token is used.
- **benchmark** runs ten minutes of 1080p cockpit flight with periodic R resets to repeat the same corridor. It samples animation frame intervals and JS heap. Keep the benchmark active throughout. It reports median and p95, independently of the controlled-clock replay.
- **Pause → Export telemetry** saves the current flight. Trim, raw input, corrections and actuals have separate columns. Velocities use m/s and power uses W. See [flight model notes](MODEL.md) and [progress and test evidence](PROGRESS.md).

## Rebuild Massachusetts scenery

The following commands use Python 3.13, curl, uv and the GDAL drivers included with the pinned rasterio wheel. Allow a few GB of temporary disk space. Use a writable cache outside the public directory. The USGS GeoTIFF is read by range request. The imagery job downloads 49 intersecting 1.5 km JPEG 2000 archives, then reprojects and crops them.

```bash
uv venv --python 3.13 .venv
uv pip install -r tools/requirements.txt
.venv/bin/python tools/wachusett.py
npm run build
```

The [manifest](public/wachusett/manifest.json) records source URLs, EPSG:26986 bounds and NAVD88 elevation units. The 10 km square includes a 1025 × 1025 elevation raster, a background overview and 100 demand-loaded detail tiles. The orange boundary line and distance warning mark the finite region. A failed detail tile retains the overview. The geographic data never changes underneath a running flight. Water classification combines aerial color with the 116.11 m reservoir plateau. Avoid using imagery alone to judge small obstacles.

Source credit for imagery is **MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts EOTSS**. See the [2021 aerial imagery](https://www.mass.gov/info-details/massgis-data-2021-aerial-imagery), [tile index](https://www.mass.gov/info-details/massgis-data-2021-aerial-imagery-index) and [credit guidance](https://www.mass.gov/info-details/massgis-frequently-asked-questions). Elevation comes from [USGS 3DEP](https://www.usgs.gov/3d-elevation-program). The globe texture uses Natural Earth II supplied with CesiumJS. See [third-party licenses](public/NOTICES.txt). Run `npm run notices` after dependency changes.

## Optional world configuration

Copy `.env.example` to `.env.local`. Set `VITE_CESIUM_ION_TOKEN` to a dedicated public browser token limited to read access for the deployed URLs and allowed assets. Set `VITE_ION_IMAGERY_ID` to a compatible licensed, unlabeled aerial or satellite imagery asset available to your account, such as [Sentinel-2](https://cesium.com/platform/cesium-ion/content/sentinel-2-imagery/). Enable World Terrain asset 1 and, for visual buildings, Cesium OSM Buildings asset 96188. Restart Vite or rebuild after changes. All browser configuration is public. Never embed privileged credentials. Review [token scopes](https://cesium.com/learn/ion/cesium-ion-access-tokens/), [terms and credit requirements](https://cesium.com/learn/ion/content-usage-and-attribution-guide/) and account quotas before streaming. No subscription is created by the app.

Choose a preset, click the globe or enter latitude, longitude, clockwise heading and height in feet. The app raises low starts to clear sampled terrain in the first 900 m by at least 335 m. Buildings, trees and bridges in streamed imagery are visual only. The global flight path needs online data. The app will pause if it loses reliable samples, leaving retry and local options available. World coverage has only been exercised with test responses here.

## Static HTTPS deployment

Copy the **contents** of `dist/` into the destination. Vite uses relative assets, so the same directory serves at the root or a path ending in a slash. On an existing Linux nginx HTTPS host, copy into a new directory under the configured document root, for example using the following commands.

```bash
sudo mkdir -p /var/www/html/heli
sudo cp -a dist/. /var/www/html/heli/
```

Use the existing TLS virtual host and standard MIME mappings for JavaScript, CSS, JPEG, fonts and WebAssembly. No backend, router rewrite or client install is needed. An example location within that host is below.

```nginx
location /heli/ {
    root /var/www/html;
    index index.html;
    try_files $uri $uri/ =404;
}
```

Embed from an HTTPS page with permission for fullscreen and gamepads. The parent site's permissions policy must also allow these features. Click inside the frame for keyboard focus and audio.

```html
<iframe src="/heli/" title="Kestrel helicopter simulator"
  style="display:block;width:100%;aspect-ratio:16/9;border:0"
  allow="fullscreen; gamepad; autoplay" allowfullscreen></iframe>
```
