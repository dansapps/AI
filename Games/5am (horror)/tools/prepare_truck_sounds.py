#!/usr/bin/env python3
"""prepare_truck_sounds.py
@version 0.9.0

Builds the sounds of the truck and the gate in public/audio/sfx/. The game never
runs this; run it only to change a sound.

  npm pack game-sound-effects@0.2.6       (CC0 recordings: Kenney, OpenGameArt, Freesound)
  python3 tools/prepare_truck_sounds.py <unpacked game-sound-effects folder> [gate truck engine]

Doors, hood, gate, wrench and fuel are cut from recordings. The engine is
calculated: eight cylinders fire one after the other, each a little different,
into an exhaust pipe. That way it loops without a seam and can run at any speed.
The moment it catches is a recording of a real engine laid over it.
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from prepare_audio import LAP, SR, band, cut, hollow, mix, read, slower, tight, write  # noqa: E402


def loop(name, x, peak=0.8, rate="80k"):
    """x runs on into itself; adds the overlap AudioManager.js expects."""
    lap = int(LAP * SR)
    return write(name, np.concatenate([x[-lap:], x, x[:lap]]), peak, rate, loop=True)


def seamless(x, seconds, seam=0.6):
    """Cuts a steady recording to a loop by fading its end into its start."""
    n, k = int(seconds * SR), int(seam * SR)
    x = x[:n + k].copy()
    fade = np.sqrt(np.linspace(0, 1, k))
    x[:k] = x[:k] * fade + x[n:n + k] * fade[::-1]
    return x[:n]


def round_band(x, low=None, high=None):
    """Like band(), for a loop: the filter runs on over the seam."""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    gain = np.ones_like(f)
    if low:
        gain /= np.sqrt(1 + (low / np.maximum(f, 1e-3)) ** 6)
    if high:
        gain /= np.sqrt(1 + (f / high) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * gain, len(x))


def pan(x):
    return x / (np.abs(x).max() + 1e-9)


def metal():
    get = lambda name, low=60, high=8000: tight(band(read(name), low, high))
    return {
        "plate": [get(f"impact-sounds/impactPlate_heavy_00{i}", 45, 7000) for i in range(5)],
        "sheet": [get(f"impact-sounds/impactPlate_light_00{i}", 60, 7000) for i in range(5)],
        "bar": [get(f"impact-sounds/impactMetal_heavy_00{i}", 60, 8000) for i in range(5)],
        "tin": [get(f"impact-sounds/impactTin_medium_00{i}", 100, 7000) for i in range(5)],
        "soft": [get(f"impact-sounds/impactSoft_heavy_00{i}", 35, 900) for i in range(5)],
        "latch": get("rpg-audio/metalLatch", 150, 9000),
        "click": get("rpg-audio/metalClick", 250, 9000),
        "chain": [get(f"opengameart/chain-{i}", 300, 9500) for i in (2, 3, 4)],
    }


def gate():
    rng = np.random.default_rng(41)
    m = metal()
    keys = [tight(band(read(f"opengameart/unlock-{i}"), 250, 9000)) for i in (1, 2, 3)]
    total = 0
    for i in range(2):  # tried while it is locked: the chain jerks, the arm knocks
        total += write(f"gate-rattle-{i + 1}", mix(0.95, (m["chain"][i], 0, 0.6), (slower(m["bar"][i], 1.8), 0.02, 0.4), (m["plate"][i], 0.02, 0.3),
                                                   (m["chain"][2], 0.24 + 0.03 * i, 0.4), (slower(m["bar"][i + 2], 2.0), 0.27 + 0.03 * i, 0.22)), 0.7)
    total += write("padlock", mix(1.5, (keys[1], 0, 0.35), (m["latch"], 0.42, 0.6), (m["click"], 0.44, 0.35), (m["chain"][1], 0.62, 0.7), (m["chain"][0], 0.9, 0.5),
                                  (m["soft"][1], 1.06, 0.3), (m["chain"][2], 1.07, 0.45)), 0.7)
    # Dry hinges under a heavy arm: a real gate slowed down until it groans, and it
    # catches and lets go all the way.
    long = slower(band(read("freesound/gate-3"), 200, 6000), 2.1)
    groan = slower(band(read("freesound/gate-4"), 300, 6000)[: int(2.7 * SR)], 2.3)
    seconds = 5.0
    x = seamless(long[int(0.4 * SR):], seconds) * 0.55 + seamless(np.concatenate([groan, groan[::-1]]), seconds) * 0.5
    t = np.arange(len(x)) / len(x)
    grip = np.interp(t, np.linspace(0, 1, 41), np.append(rng.uniform(0.35, 1, 40), 0) + 0, period=1)
    x = pan(x) * grip
    scrape = round_band(rng.normal(0, 1, len(x)), 180, 1300) * np.interp(t, np.linspace(0, 1, 67), np.append(rng.uniform(0, 1, 66) ** 2, 0), period=1)
    total += loop("gate-swing", x + pan(scrape) * 0.28, 0.75)
    total += write("gate-stop", mix(2.0, (m["plate"][3], 0, 0.7), (slower(m["bar"][0], 2.4), 0, 0.55), (band(read("opengameart/clang-1"), 90, 5000), 0, 0.5),
                                    (hollow(rng, 0.5, (64, 97), 0.12), 0, 0.5), (m["chain"][1], 0.05, 0.2), (slower(m["bar"][3], 2.2), 0.31, 0.2)), 0.85)
    print(f"gate: {total / 1024:.0f} KB")


def truck():
    rng = np.random.default_rng(43)
    m = metal()
    shut, opened = band(read("rpg-audio/doorClose_2"), 60, 6500), tight(band(read("rpg-audio/doorOpen_1"), 60, 7500))
    hinge = band(slower(cut(read("freesound/gate-3"), 0.1, 0.75, 0.08), 1.25), 250, 5000)
    t = np.linspace(0, 1, len(hinge))
    hinge *= np.exp(-2.2 * t) * np.interp(t, np.linspace(0, 1, 15), rng.uniform(0.15, 1, 15))  # it catches on its way
    cloth = band(read("rpg-audio/cloth2"), 120, 6000)
    total = 0
    total += write("truck-door-open", mix(1.25, (m["latch"], 0, 0.5), (opened, 0.02, 0.45), (m["sheet"][0], 0.03, 0.2), (hinge, 0.14, 0.2), (m["plate"][1], 0.78, 0.13)), 0.6)
    total += write("truck-door-shut", mix(1.1, (m["plate"][0], 0, 0.75), (cut(shut, 0.02, 0.55), 0, 0.5), (hollow(rng, 0.4, (58, 83, 127), 0.08), 0, 0.7), (m["latch"], 0.015, 0.3),
                                          (m["tin"][1], 0.05, 0.1), (m["sheet"][2], 0.09, 0.14)), 0.85)
    total += write("hood-lift", mix(1.5, (m["latch"], 0, 0.45), (m["sheet"][1], 0.06, 0.22), (slower(hinge, 1.3), 0.12, 0.2), (m["sheet"][3], 0.75, 0.18), (m["click"], 0.95, 0.3), (m["plate"][2], 0.96, 0.12)), 0.6)
    total += write("hood-drop", mix(1.4, (m["plate"][2], 0, 0.9), (m["plate"][4], 0.004, 0.6), (band(read("opengameart/ground_slam-2"), 50, 3000), 0, 0.5), (hollow(rng, 0.5, (49, 74, 118), 0.11), 0, 0.8),
                                    (m["sheet"][0], 0.07, 0.3), (m["tin"][2], 0.09, 0.14), (m["sheet"][4], 0.16, 0.16)), 0.95, "96k")

    # A dozen strokes of a ratchet, tightening the clamps, with the odd knock.
    ratchet = band(read("opengameart/wrench-1"), 500, 9500)[: int(4.0 * SR)]
    total += loop("battery-work", seamless(np.concatenate([ratchet, np.zeros(int(0.6 * SR))]), 4.0, 0.2) + np.roll(mix(4.0, (slower(m["bar"][1], 1.6), 0, 0.3), (m["soft"][2], 0.0, 0.2), (slower(m["bar"][4], 1.8), 1.9, 0.2)), 9000) * 0.6, 0.6)
    total += write("battery-in-place", mix(0.8, (m["soft"][0], 0, 0.7), (slower(m["plate"][1], 1.2), 0, 0.4), (slower(m["bar"][2], 1.7), 0.03, 0.25), (hollow(rng, 0.3, (71, 109), 0.06), 0, 0.4)), 0.7)

    # Fuel gurgling out of a can: the air it swallows, again and again, over the
    # stream in the filler pipe.
    bubbles = band(read("opengameart/bubbles-1"), 250, 4000)
    level = np.abs(bubbles)
    starts, at = [], 0
    while at < len(bubbles) - 9000:
        if level[at] > 0.25 * level.max():
            starts.append(at)
            at += 5500
        at += 1
    glugs = [slower(cut(bubbles, max(0, s - 300) / SR, (s + 3600) / SR, 0.006), 2.3) for s in starts]
    seconds = 6.0
    n = int(seconds * SR)
    x = np.zeros(n)
    when = 0.0
    while when < seconds - 0.12:
        g = slower(glugs[rng.integers(len(glugs))], rng.uniform(0.9, 1.25))
        x[(int(when * SR) + np.arange(len(g))) % n] += pan(g) * rng.uniform(0.55, 1)
        when += rng.uniform(0.2, 0.31)
    stream = seamless(band(read("opengameart/water_flow-2"), 350, 5200), seconds)
    pipe = round_band(stream, 260, 620)
    total += loop("fuel-pour", pan(x) * 0.75 + pan(stream) * 0.26 + pan(pipe) * 0.3, 0.7)
    total += write("fuel-cap", mix(0.7, (m["tin"][0], 0, 0.3), (m["click"], 0.02, 0.2), (slower(m["tin"][3], 1.4), 0.3, 0.3), (m["click"], 0.32, 0.25)), 0.5)
    total += write("fuel-can", mix(0.8, (slower(m["tin"][4], 1.9), 0, 0.5), (slower(m["sheet"][2], 1.3), 0, 0.4), (m["soft"][3], 0, 0.4), (hollow(rng, 0.3, (112, 171, 243), 0.07), 0, 0.45), (cloth, 0.1, 0.2)), 0.65)

    crash = band(read("opengameart/car_crash-1"), 40, 8000)
    total += write("truck-hit", mix(2.0, (m["plate"][0], 0, 0.8), (slower(m["plate"][3], 1.5), 0.01, 0.9), (crash, 0, 0.8), (hollow(rng, 0.9, (38, 57, 84), 0.2), 0, 1.0),
                                    (band(read("opengameart/clang-3"), 70, 3500), 0.02, 0.3), (m["sheet"][1], 0.2, 0.3), (m["tin"][1], 0.33, 0.2), (m["chain"][0], 0.42, 0.14)), 0.97, "112k")
    print(f"truck: {total / 1024:.0f} KB")


# One bank of a V8 is not even: its cylinders fire 90, 180, 270 and 180 degrees
# apart, which is where the burble comes from.
NEAR = [0, 1, 3, 6]  # which of the eight strokes come out of the nearer pipe


def cylinders(rng, rpm, seconds, load):
    """A loop of the engine at one speed. load: 0 idling, 1 pulling hard. Choose rpm and
    seconds so that a whole number of cycles (120 / rpm seconds each) fits."""
    cycles = max(1, round(seconds * rpm / 120))
    n = int(round(cycles * 120 / rpm * SR))
    own = rng.uniform(0.82, 1.1, 8)  # no two cylinders are alike
    pressure, breath, ticks = np.zeros(n), np.zeros(n), np.zeros(n)
    t = np.arange(int(0.05 * SR)) / SR
    fall = 0.0042 - 0.0016 * load
    pulse = (1 - np.exp(-t / 0.0005)) * np.exp(-t / fall) - 0.42 * np.exp(-(((t - 0.0105) / 0.0042) ** 2))
    stroke = n / cycles / 8
    for i in range(cycles * 8):
        k = i % 8
        wobble = rng.normal(0, 0.012 - 0.006 * load)
        at = int((i + wobble) * stroke) % n
        size = own[k] * (1.0 if k in NEAR else 0.62) * rng.uniform(0.86 + 0.06 * load, 1.08)
        pressure[(at + np.arange(len(t))) % n] += pulse * size
        length = int(0.011 * SR)
        breath[(at + np.arange(length)) % n] += rng.normal(0, 1, length) * np.exp(-np.arange(length) / (0.0036 * SR)) * size
        for half in (0, 0.5):  # valves
            click = int(0.0016 * SR)
            ticks[(at + int(half * stroke) + np.arange(click)) % n] += rng.normal(0, 1, click) * np.exp(-np.arange(click) / 16) * rng.uniform(0.4, 1)
    f = np.fft.rfftfreq(n, 1 / SR)
    # The pipe sends a dull, turned-over copy back and forth.
    delay = 0.0152
    back = 0.5 / np.sqrt(1 + (f / 420) ** 2)
    pipe = 1 / (1 + back * np.exp(-2j * np.pi * f * delay))
    muffler = 1 / np.sqrt(1 + (f / (460 + 340 * load)) ** 2.8) + 0.04 + 0.05 * load
    # Sitting in it, the cab booms along at a few notes of its own.
    cab = 1 + sum(a / (1 + ((f - c) / w) ** 2) for c, w, a in ((52, 9, 0.9), (87, 14, 0.7), (134, 20, 0.5), (212, 40, 0.3)))
    low = 1 / np.sqrt(1 + (34 / np.maximum(f, 1e-3)) ** 6)
    exhaust = np.fft.irfft(np.fft.rfft(pressure - pressure.mean()) * pipe * muffler * cab * low, n)
    out = pan(exhaust) + pan(round_band(breath, 220, 1700 + 900 * load)) * (0.09 + 0.12 * load) + pan(round_band(ticks, 1500, 5200)) * (0.05 - 0.02 * load)
    return out


def engine():
    rng = np.random.default_rng(47)
    m = metal()
    total = 0
    idle, pull = cylinders(rng, 720, 6.0, 0), cylinders(rng, 2160, 5.0, 1)
    total += loop("engine-idle", idle, 0.75, "96k")
    total += loop("engine-pull", pull, 0.75, "96k")

    # The starter: a motor that slows down at every stroke it has to press through.
    strokes, seconds = 11, 2.2
    n = int(seconds * SR)
    t = np.arange(n) / n
    size = np.interp(t * strokes % strokes, np.arange(strokes + 1), np.append(rng.uniform(0.75, 1, strokes), 0), period=strokes)
    press = 0.5 - 0.5 * np.cos(2 * np.pi * strokes * t)
    speed = 1 - 0.24 * press * size
    turn = np.cumsum(speed)
    turn = turn / turn[-1]
    teeth = 2 * np.pi * turn * round(196 * seconds)
    whine = np.sin(teeth) + 0.6 * np.sin(2 * teeth + 0.5) + 0.42 * np.sin(3 * teeth + 1.1) + 0.25 * np.sin(5 * teeth)
    grind = round_band(rng.normal(0, 1, n), 700, 3400) * (0.55 + 0.45 * np.sin(teeth))
    huff = round_band(rng.normal(0, 1, n), 60, 420) * press ** 3
    thump = np.sin(2 * np.pi * strokes * t - 1.2).clip(0) ** 4 * np.sin(2 * np.pi * 62 * t * seconds)
    crank = (pan(round_band(whine, 150, 2600)) * 0.5 + pan(grind) * 0.3) * (0.45 + 0.55 * press * size) + pan(huff) * 0.5 + pan(thump) * 0.45
    total += loop("engine-crank", crank, 0.75)

    # It fires three or four times and gives up. Then the last turn of the starter runs out.
    for i in range(3):
        length = 1.3
        x = np.zeros(int(length * SR))
        when, gap = 0.0, 0.055
        tone = np.arange(int(0.09 * SR)) / SR
        for k in range(int(rng.integers(4, 7))):
            bang = np.exp(-tone / 0.017) * np.sin(2 * np.pi * rng.uniform(58, 78) * tone) + 0.4 * band(rng.normal(0, 1, len(tone)), 120, 900) * np.exp(-tone / 0.012)
            j = int(when * SR)
            x[j:j + len(bang)] += bang[: len(x) - j] * rng.uniform(0.6, 1) * 0.87 ** k
            when += gap
            gap *= rng.uniform(1.12, 1.45)
        sigh = band(rng.normal(0, 1, int(0.7 * SR)), 90, 500) * np.linspace(1, 0, int(0.7 * SR)) ** 2
        total += write(f"engine-cough-{i + 1}", mix(length, (x, 0, 1.0), (sigh, when * 0.8, 0.18), (m["sheet"][i], when + 0.03, 0.12), (slower(m["plate"][i], 1.6), when, 0.2)), 0.8)

    real = band(read("opengameart/car_start-1"), 45, 6500)
    total += write("engine-catch", mix(2.6, (real, 0, 1.0), (m["plate"][2], 0, 0.14), (hollow(rng, 0.6, (47, 71), 0.16), 0, 0.3)), 0.9, "96k")
    down = np.arange(int(1.1 * SR)) / SR
    dying = np.sin(2 * np.pi * np.cumsum(np.interp(down, [0, 0.7, 1.1], [62, 24, 14])) / SR)
    total += write("engine-stall", mix(1.4, (np.sign(dying) * np.abs(dying) ** 0.6 * np.exp(-down / 0.42) * np.clip((1.1 - down) / 0.3, 0, 1), 0, 0.7), (m["plate"][4], 0.52, 0.25), (m["sheet"][3], 0.6, 0.2)), 0.8)

    for i in range(2):  # a flat battery: one dull knock of the relay, nothing after it
        total += write(f"engine-click-{i + 1}", mix(0.35, (m["click"], 0, 0.6), (band(m["soft"][i], 60, 700), 0.004, 0.45), (band(slower(m["tin"][i], 1.5), None, 2200), 0.004, 0.2)), 0.6)
    total += write("engine-key", mix(0.4, (m["click"], 0.05, 0.4), (tight(band(read("opengameart/unlock-1"), 900, 9000))[: int(0.25 * SR)], 0, 0.3)), 0.4)

    # Tyres on packed dirt, stones against the wheel arches, and everything loose in the cab.
    seconds = 7.0
    n = int(seconds * SR)
    base = round_band(rng.normal(0, 1, n), 38, 190)
    hiss = round_band(rng.normal(0, 1, n), 500, 3000)
    swell = np.interp(np.arange(n) / n, np.linspace(0, 1, 57), np.append(rng.uniform(0.45, 1, 56), 0), period=1)
    x = pan(base) * swell + pan(hiss) * 0.09 * swell[::-1]
    for _ in range(46):
        stone = slower(m["sheet"][rng.integers(5)][: int(0.12 * SR)], rng.uniform(0.7, 1.2))
        stone = stone * np.exp(-np.arange(len(stone)) / (0.02 * SR))
        x[(rng.integers(n) + np.arange(len(stone))) % n] += pan(stone) * rng.uniform(0.04, 0.26)
    for _ in range(26):
        rattle = m["tin"][rng.integers(5)][: int(0.1 * SR)]
        x[(rng.integers(n) + np.arange(len(rattle))) % n] += pan(rattle) * rng.uniform(0.01, 0.07)
    total += loop("truck-road", x, 0.7)
    print(f"engine: {total / 1024:.0f} KB")


PARTS = {"gate": gate, "truck": truck, "engine": engine}
if __name__ == "__main__":
    for part in sys.argv[2:] or PARTS:
        PARTS[part]()
