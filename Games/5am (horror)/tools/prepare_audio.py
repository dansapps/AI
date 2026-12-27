#!/usr/bin/env python3
"""prepare_audio.py
@version 0.9.0

Builds the sounds in public/audio/sfx/ from free recordings. The game never runs
this; run it only to change a sound. To use your own recording instead, replace
the .mp3 with the same name.

  npm pack game-sound-effects@0.2.6       (CC0 recordings: Kenney, OpenGameArt, Freesound)
  python3 tools/prepare_audio.py <unpacked game-sound-effects folder> [steps breath flashlight floor door items evening places]

A step on forest litter is two real sounds laid together: a soft heel thud and a
crunch cut from recordings of dry leaves, shaped to follow heel, then toe.
A step on the cabin's boards is a shoe, a knock of thin plank and the hollow under
the floor. The door's creaks are recorded ones slowed down to suit a heavy door.
A drawer is wood dragging on wood: smoothed noise with the grain of a real creak.
Splitting a round is an axe stroke, the crack of a plank and the thud of the block.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 44100
SRC = Path(sys.argv[1]) / "public" / "sounds"
OUT = Path(__file__).resolve().parent.parent / "public" / "audio" / "sfx"
OUT.mkdir(parents=True, exist_ok=True)
LAP = 0.25  # seconds of overlap at each end of a loop; AudioManager.js has the same number


def read(name):
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(SRC / f"{name}.mp3"), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x - x.mean()


def write(name, x, peak=0.85, rate="80k", loop=False):
    x = np.tanh(x / (np.abs(x).max() + 1e-9) * 1.4)  # rounds off the tallest spikes
    x = x / (np.abs(x).max() + 1e-9) * peak
    fade = 0 if loop else min(len(x) // 4, int(0.02 * SR))
    if fade:
        x[-fade:] *= np.linspace(1, 0, fade)
    path = OUT / f"{name}.mp3"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-codec:a", "libmp3lame", "-b:a", rate, str(path)],
                   input=x.astype(np.float32).tobytes(), check=True)
    return path.stat().st_size


def band(x, low=None, high=None):
    """Gentle filter: fades frequencies out below `low` and above `high`."""
    n = len(x) + 2048
    f = np.fft.rfftfreq(n, 1 / SR)
    gain = np.ones_like(f)
    if low:
        gain *= 1 / np.sqrt(1 + (low / np.maximum(f, 1e-3)) ** 6)
    if high:
        gain *= 1 / np.sqrt(1 + (f / high) ** 4)
    return np.fft.irfft(np.fft.rfft(x, n) * gain, n)[:len(x)]


def loudness(x, size=441):
    return np.sqrt(np.convolve(x**2, np.ones(size) / size, "same"))


def leafy(leaves, rng, seconds):
    """A stretch of rustling from a random busy place in the leaf recordings, evened out."""
    n = int(seconds * SR)
    x = leaves[rng.integers(len(leaves))]
    level = loudness(x, 4410)
    starts = np.arange(0, max(1, len(x) - n), 441)
    busy = np.array([level[s:s + n // 2].mean() for s in starts])
    s = rng.choice(starts[busy >= np.quantile(busy, 0.45)])
    piece = np.zeros(n)
    got = x[s:s + n]
    piece[:len(got)] = got
    return piece / (loudness(piece, 2205) + 0.02 * np.abs(piece).max())


def steps():
    rng = np.random.default_rng(12)
    leaves = [band(read(f"opengameart/leaves-{i}"), 300, 9500) for i in range(1, 6)]
    snaps = [band(read(f"opengameart/twig_snap-{i}"), 900) for i in (1, 2)]
    soft = [band(read(f"impact-sounds/footstep_grass_00{i}"), 45, 700) for i in range(5)]
    hard = [band(read(f"rpg-audio/footstep0{i}"), 60, 1500) for i in range(10)]
    total = 0

    def thump(x):
        """Heel thud with the click taken off its front."""
        t = np.arange(len(x)) / SR
        return x / np.abs(x).max() * (1 - np.exp(-t / 0.0035))

    def put(out, x, at, gain):
        i = int(at * SR)
        n = min(len(x), len(out) - i)
        if n > 0:
            out[i:i + n] += x[:n] * gain

    def crunch(length, heel, toe, gap):
        t = np.arange(int(length * SR)) / SR
        shape = np.clip(t / 0.006, 0, 1) * np.exp(-t / heel)
        shape += toe * np.exp(-(((t - gap) / 0.034) ** 2)) + toe * 0.45 * np.exp(-np.maximum(t - gap, 0) / 0.06) * (t > gap)
        # Leaves break in tiny bursts, not as one smooth hiss.
        grit = np.interp(t, np.arange(0, length + 0.02, 0.011), rng.uniform(0.25, 1.0, int((length + 0.02) / 0.011) + 1)[: len(np.arange(0, length + 0.02, 0.011))])
        return leafy(leaves, rng, length) * shape * grit

    for i in range(8):  # forest floor
        out = np.zeros(int(0.46 * SR))
        put(out, thump(soft[i % 5]), 0, 0.8)
        put(out, crunch(0.44, rng.uniform(0.055, 0.085), rng.uniform(0.35, 0.6), rng.uniform(0.12, 0.17)), 0.004, 0.24)
        for _ in range(rng.integers(3, 8)):
            snap = snaps[rng.integers(2)]
            k = rng.integers(0, len(snap) - 900)
            put(out, snap[k:k + 900] * np.hanning(900), rng.uniform(0.01, 0.24), rng.uniform(0.05, 0.22))
        total += write(f"step-leaves-{i + 1}", out)
    for i in range(6):  # packed dirt of the trail
        out = np.zeros(int(0.36 * SR))
        put(out, thump(hard[rng.integers(10)]), 0, 0.6)
        put(out, thump(soft[i % 5]), 0, 0.7)
        put(out, crunch(0.32, rng.uniform(0.028, 0.045), rng.uniform(0.18, 0.34), rng.uniform(0.10, 0.14)), 0.004, 0.11)
        total += write(f"step-dirt-{i + 1}", out)
    for i in range(5):  # pushing through branches
        length = rng.uniform(0.6, 0.95)
        t = np.linspace(0, 1, int(length * SR))
        swell = np.sin(np.pi * t**0.6) ** 1.3
        flutter = np.interp(t, np.linspace(0, 1, 26), rng.uniform(0.3, 1, 26))
        total += write(f"brush-{i + 1}", band(leafy(leaves, rng, length) * swell * flutter, 500, 7000), 0.7)
    for i in (1, 2):
        total += write(f"twig-{i}", read(f"opengameart/twig_snap-{i}"), 0.85, "96k")
    print(f"steps: {total / 1024:.0f} KB")


def breath():
    """The player's own breathing, calm and hard.

    The only free recording of tired breathing is short and has a hum behind it.
    So this measures how the real breaths are coloured by the throat and mouth,
    moment by moment, and gives fresh noise the same colour. That is what a breath
    is anyway: noise from moving air. The result is clean, any length, and never
    the same twice.
    """
    rng = np.random.default_rng(31)
    n, hop = 1024, 256
    window = np.hanning(n)
    freqs = np.fft.rfftfreq(n, 1 / SR)

    def frames(x):
        x = np.pad(x, (n // 2, n))
        return np.array([np.fft.rfft(x[i:i + n] * window) for i in range(0, len(x) - n, hop)])

    def smooth(a, width, axis):
        k = np.exp(-0.5 * (np.arange(-3 * width, 3 * width + 1) / width) ** 2)
        k /= k.sum()
        return np.apply_along_axis(lambda r: np.convolve(np.pad(r, 3 * width, mode="edge"), k, "valid"), axis, a)

    def colour(x, floor=None):
        """How loud each frequency is over time, without the hiss behind it."""
        power = np.abs(frames(x)) ** 2
        if floor is not None:
            power = np.maximum(power - floor * 1.6, floor * 0.004)
        power = smooth(smooth(power, 4, 1), 2, 0)
        level = np.sqrt(power)
        loud = level[level.sum(1) > level.sum(1).max() * 0.25]  # the breath itself, not the silence round it
        return loud / np.sqrt((loud**2).mean(1, keepdims=True))

    tired = read("opengameart/breath-3")
    cut = lambda x, a, b: x[int(a * SR):int(b * SR)]
    floor = (np.abs(frames(cut(tired, 2.28, 2.42))) ** 2).mean(0)
    out_colours = [colour(cut(tired, a, b), floor) for a, b in ((0.13, 0.52), (1.31, 1.70), (2.43, 2.92))]
    in_soft = [colour(cut(tired, a, b), floor) for a, b in ((0.62, 1.02), (1.83, 2.18))]
    in_hard = [colour(cut(read("freesound/gasp-1"), 0.03, 0.36))]

    def make(kind, colours, seconds, shape, low, high, tilt=0.0, rasp=0.0, throat=1.0):
        count = int(seconds * SR / hop) + 5
        path = colours[rng.integers(len(colours))]
        at = np.linspace(0, len(path) - 1, count)
        whole = np.minimum(at.astype(int), len(path) - 2)
        part = (at - whole)[:, None]
        paint = path[whole] * (1 - part) + path[whole + 1] * part
        # A slightly longer or shorter throat makes each breath its own.
        paint = np.array([np.interp(freqs * throat, freqs, row) for row in paint])
        paint *= (np.maximum(freqs, 60) / 1000) ** tilt
        paint *= 1 / np.sqrt(1 + (low / np.maximum(freqs, 1)) ** 6) / np.sqrt(1 + (freqs / high) ** 5)
        noise = frames(rng.normal(0, 1, count * hop))[:count] * paint
        x = np.zeros(count * hop + n)
        for i, row in enumerate(noise):
            x[i * hop:i * hop + n] += np.fft.irfft(row, n) * window
        x = x[n // 2:n // 2 + int(seconds * SR)]
        t = np.linspace(0, 1, len(x))
        flow = smooth(rng.normal(0, 1, len(x) // 441 + 2), 3, 0)  # air never flows quite evenly
        x *= shape(t) * np.exp(0.22 * np.interp(np.arange(len(x)), np.arange(len(flow)) * 441, flow / flow.std()))
        if rasp:
            flutter = smooth(rng.normal(0, 1, len(x) // 88 + 2), 3, 0)  # a dry throat, trembling about 40 times a second
            x *= np.clip(1 + rasp * np.interp(np.arange(len(x)), np.arange(len(flutter)) * 88, flutter / flutter.std()), 0.1, 2)
        return x

    def exhale(attack, fall, tail):
        return lambda t: np.clip(t / attack, 0, 1) ** 1.4 * (np.exp(-np.maximum(t - attack, 0) / fall) * (1 - tail) + tail * (1 - t)) * np.clip((1 - t) / 0.15, 0, 1)

    def inhale(peak, drop):
        return lambda t: np.where(t < peak, (t / peak) ** 1.25, np.exp(-(((t - peak) / drop) ** 2))) * np.clip((1 - t) / 0.08, 0, 1)

    total = 0
    for i in range(5):
        throat = rng.uniform(0.95, 1.07)
        total += write(f"breath-out-hard-{i + 1}", make("out", out_colours, rng.uniform(0.62, 0.82), exhale(0.12, 0.26, 0.16), 170, 6500, 0.05, 0.22, throat), 0.8, "64k")
        total += write(f"breath-in-hard-{i + 1}", make("in", in_hard + in_soft, rng.uniform(0.5, 0.62), inhale(rng.uniform(0.56, 0.68), 0.17), 260, 7500, 0.12, 0.12, throat), 0.7, "64k")
    for i in range(4):
        throat = rng.uniform(0.96, 1.05)
        total += write(f"breath-out-calm-{i + 1}", make("out", out_colours, rng.uniform(1.0, 1.25), exhale(0.2, 0.42, 0.2), 200, 3000, -0.15, 0, throat), 0.7, "64k")
        total += write(f"breath-in-calm-{i + 1}", make("in", in_soft, rng.uniform(0.85, 1.05), inhale(rng.uniform(0.5, 0.62), 0.24), 350, 4500, 0.0, 0, throat), 0.6, "64k")
    print(f"breath: {total / 1024:.0f} KB")


def flashlight():
    total = write("flashlight-on", band(read("ui-audio/switch25"), 150, 9000), 0.8, "96k")
    total += write("flashlight-off", band(read("ui-audio/switch21"), 150, 8000), 0.8, "96k")
    print(f"flashlight: {total / 1024:.0f} KB")


def slower(x, times):
    """Plays a recording slower, which also makes it deeper."""
    return np.interp(np.arange(int(len(x) * times)) / times, np.arange(len(x)), x)


def cut(x, a, b, soften=0.012):
    """Seconds a to b, with soft ends."""
    piece = x[int(a * SR):int(b * SR)].copy()
    n = min(len(piece) // 3, int(soften * SR))
    piece[:n] *= np.linspace(0, 1, n) ** 2
    piece[-n:] *= np.linspace(1, 0, n) ** 2
    return piece / (np.abs(piece).max() + 1e-9)


def tight(x):
    """Cuts the quiet before a knock, so that it lands on time."""
    start = np.argmax(np.abs(x) > 0.2 * np.abs(x).max())
    return x[max(0, start - int(0.003 * SR)):]


def mix(seconds, *layers):
    """Lays sounds together: each layer is (sound, start in seconds, gain)."""
    out = np.zeros(int(seconds * SR))
    for x, at, gain in layers:
        i = int(at * SR)
        n = min(len(x), len(out) - i)
        out[i:i + n] += x[:n] / (np.abs(x).max() + 1e-9) * gain
    return out


def hollow(rng, seconds, notes, fall):
    """The air and wood under a floor or behind a door, ringing briefly."""
    t = np.arange(int(seconds * SR)) / SR
    x = sum(np.sin(2 * np.pi * note * rng.uniform(0.95, 1.06) * t + rng.uniform(0, 1)) * np.exp(-t / (fall * rng.uniform(0.8, 1.2))) for note in notes)
    return x * (1 - np.exp(-t / 0.002))


def creaks():
    """The six separate creaks in the recordings."""
    one, two, three = (band(read(f"rpg-audio/creak{i}"), 180, 9000) for i in (1, 2, 3))
    return [cut(one, 0.08, 0.24), cut(one, 0.25, 0.52), cut(two, 0.0, 0.16), cut(two, 0.29, 0.45), cut(two, 0.49, 0.74), cut(three, 0.02, 0.3)]


def floor():
    rng = np.random.default_rng(7)
    shoes = [tight(band(read(f"rpg-audio/footstep0{i}"), 120, 3800)) for i in range(10)]
    knocks = [tight(band(read(f"impact-sounds/impactPlank_medium_00{i}"), 90, 2600)) for i in range(5)]
    thuds = [read(f"impact-sounds/footstep_wood_00{i}") for i in range(5)]
    carpet = [band(read(f"impact-sounds/footstep_carpet_00{i}"), 50, 3200) for i in range(5)]
    total = 0
    for i in range(7):  # boards: heel, then a lighter toe
        toe = rng.uniform(0.1, 0.15)
        total += write(f"step-boards-{i + 1}", mix(
            0.44,
            (thuds[i % 5], 0, 0.75),
            (hollow(rng, 0.3, (92, 148, 231), 0.045), 0.002, 0.42),
            (knocks[rng.integers(5)], 0.001, rng.uniform(0.2, 0.32)),
            (shoes[rng.integers(10)], 0.002, 0.3),
            (hollow(rng, 0.2, (118, 190), 0.03), toe, 0.16),
            (shoes[rng.integers(10)], toe, 0.13)))
    for i in range(5):  # a rug over the boards
        total += write(f"step-rug-{i + 1}", mix(
            0.36,
            (carpet[i], 0, 0.6),
            (band(thuds[i], None, 260), 0, 0.45),
            (hollow(rng, 0.2, (84, 131), 0.035), 0.003, 0.2)), 0.8)
    parts = creaks()
    for i, (k, times) in enumerate(((5, 1.45), (1, 1.9), (4, 1.75), (0, 2.2), (3, 2.0))):  # a board giving under a foot
        total += write(f"board-creak-{i + 1}", band(slower(parts[k], times * rng.uniform(0.95, 1.05)), 150, 3400), 0.7)
    print(f"floor: {total / 1024:.0f} KB")


def door():
    rng = np.random.default_rng(19)
    parts = creaks()
    total = 0
    for i, (k, times) in enumerate(((1, 2.1), (4, 2.3), (5, 1.9), (2, 2.4), (0, 2.6), (3, 2.2))):  # long, for a door eased open
        x = band(slower(parts[k], times), 110, 4200)
        total += write(f"door-creak-{i + 1}", x, 0.75)
    knock = band(read("impact-sounds/impactPlank_medium_002"), 300, 5200)
    for i in range(5):  # the hinge catching and letting go, once
        t = np.arange(int(0.07 * SR)) / SR
        grain = slower(knock, rng.uniform(0.8, 1.25))[: len(t)] * np.exp(-t / 0.011)
        total += write(f"door-tick-{i + 1}", grain, 0.6, "64k")
    close = [band(read(f"rpg-audio/doorClose_{i}"), 45, 9000) for i in (1, 2, 3, 4)]
    heavy = [read(f"impact-sounds/impactWood_heavy_00{i}") for i in range(5)]
    latch, click = (tight(band(read(f"rpg-audio/{name}"), 250, 9000)) for name in ("metalLatch", "metalClick"))
    for i in range(2):  # slammed
        total += write(f"door-slam-{i + 1}", mix(
            1.3,
            (cut(close[0], 0.15, 0.67, 0.002), 0.004, 0.62),
            (heavy[i], 0, 0.8),
            (hollow(rng, 1.1, (52, 71, 113), 0.16), 0.002, 0.75),
            (click, 0.05, 0.16),
            (cut(close[3], 0.12, 0.55, 0.004), 0.09, 0.14)), 0.95, "112k")
    for i in range(2):  # eased shut: a soft bump and the latch dropping
        total += write(f"door-shut-{i + 1}", mix(
            0.8,
            (band(heavy[i + 2], None, 900), 0, 0.34),
            (hollow(rng, 0.3, (76, 121), 0.05), 0, 0.3),
            (latch if i == 0 else click, 0.07, 0.42)), 0.7)
    total += write("door-latch-1", mix(0.5, (latch, 0, 0.6), (band(heavy[1], None, 500), 0.01, 0.12)), 0.7)
    total += write("door-latch-2", mix(0.5, (click, 0, 0.6), (latch, 0.06, 0.3)), 0.7)
    for i in range(2):  # stopped by the wall, or by somebody
        total += write(f"door-bump-{i + 1}", mix(0.6, (heavy[i + 3], 0, 0.7), (hollow(rng, 0.4, (66, 109), 0.07), 0, 0.4)), 0.8)
    whoosh = np.random.default_rng(3).normal(0, 1, int(0.5 * SR))
    t = np.linspace(0, 1, len(whoosh))
    total += write("door-swing", band(whoosh * np.sin(np.pi * t**0.7) ** 2, 120, 700), 0.6)
    print(f"door: {total / 1024:.0f} KB")


def items():
    rng = np.random.default_rng(23)
    wood = [tight(band(read(f"impact-sounds/impactWood_light_00{i}"), 90, 5000)) for i in range(5)]
    plank = [tight(band(read(f"impact-sounds/impactPlank_medium_00{i}"), 70, 2400)) for i in range(5)]
    tin = [tight(band(read(f"impact-sounds/impactMetal_light_00{i}"), 400, 7000)) for i in range(5)]
    latch, click = (tight(band(read(f"rpg-audio/{name}"), 250, 9000)) for name in ("metalLatch", "metalClick"))
    coins, few = (tight(band(read(f"rpg-audio/{name}"), 900, 12000)) for name in ("handleCoins", "handleCoins2"))
    cloth = [band(read(f"rpg-audio/cloth{i}"), 120, 6500) for i in (1, 2, 3, 4)]
    leather = band(read("rpg-audio/handleSmallLeather"), 100, 5000)
    parts = creaks()
    total = 0
    for i in range(4):
        total += write(f"cloth-{i + 1}", mix(0.62, (cloth[i], 0, 0.6), (band(leather, None, 1800), 0.05, 0.2)), 0.6)
    for i in range(3):
        total += write(f"paper-{i + 1}", band(read(f"rpg-audio/bookFlip{i + 1}"), 350, 9000), 0.55)
    for i in range(2):  # two heavy cells knocking together in a glove
        total += write(f"take-batteries-{i + 1}", mix(0.5, (band(slower(tin[i], 1.35), None, 3200), 0.02, 0.4), (wood[i], 0, 0.3), (band(slower(tin[i + 2], 1.5), None, 2600), 0.13, 0.22), (cloth[i + 1], 0.1, 0.2)), 0.65)
    total += write("take-key", mix(0.7, (cut(few, 0, 0.28), 0, 0.5), (cut(coins, 0.05, 0.3), 0.16, 0.25), (cloth[3], 0.2, 0.22)), 0.6)

    def slide(seconds, swell):
        """Wood dragging along wood, with small catches in it."""
        t = np.linspace(0, 1, int(seconds * SR))
        catches = np.interp(t, np.linspace(0, 1, 34), rng.uniform(0.25, 1, 34) ** 1.6)
        rub = band(rng.normal(0, 1, len(t)), 160, 1500) + 0.35 * band(rng.normal(0, 1, len(t)), 1500, 4200)
        return rub * catches * swell(t)

    pull = lambda t: np.clip(t / 0.12, 0, 1) * np.clip((1 - t) / 0.25, 0, 1)
    total += write("drawer-open", mix(0.85, (slide(0.5, pull), 0, 0.42), (band(slower(parts[3], 1.3), 220, 3000), 0.05, 0.14), (wood[1], 0, 0.16), (plank[2], 0.47, 0.4), (wood[3], 0.475, 0.2)), 0.65)
    total += write("drawer-shut", mix(0.95, (slide(0.5, pull), 0, 0.36), (plank[0], 0.5, 0.6), (hollow(rng, 0.25, (104, 167), 0.04), 0.5, 0.35), (wood[2], 0.503, 0.25)), 0.7)
    for i in range(2):  # it gives a few millimetres and stops, twice
        total += write(f"drawer-locked-{i + 1}", mix(0.55, (wood[i], 0, 0.5), (click, 0.004, 0.22), (plank[i], 0.002, 0.25), (wood[i + 2], 0.13 + 0.02 * i, 0.34), (latch, 0.135 + 0.02 * i, 0.12)), 0.65)
    total += write("drawer-unlock", mix(0.75, (cut(few, 0, 0.2), 0, 0.14), (tin[4], 0.1, 0.12), (click, 0.33, 0.5), (latch, 0.4, 0.32), (wood[0], 0.4, 0.16)), 0.6)

    total += write("battery-out", mix(0.8, (band(read("ui-audio/switch30"), 300, 6000), 0, 0.3), (slide(0.34, pull), 0.02, 0.1), (band(slower(tin[1], 1.4), None, 3000), 0.42, 0.36), (band(slower(tin[3], 1.5), None, 2600), 0.55, 0.22)), 0.55)
    total += write("battery-in", mix(0.7, (band(slower(tin[0], 1.6), None, 2400), 0, 0.42), (plank[4], 0, 0.14), (band(slower(tin[2], 1.7), None, 2200), 0.3, 0.46), (plank[3], 0.3, 0.16)), 0.55)
    total += write("battery-close", mix(0.7, (slide(0.36, pull), 0, 0.1), (band(read("ui-audio/switch30"), 300, 6000), 0.16, 0.18), (click, 0.36, 0.34)), 0.5)

    for i, k in enumerate((4, 1)):  # light doors on small hinges
        total += write(f"wardrobe-open-{i + 1}", mix(1.1, (latch, 0, 0.12), (band(slower(parts[k], 1.35), 260, 5200), 0.06, 0.34), (wood[i + 1], 0.02, 0.2)), 0.55)
    total += write("wardrobe-shut", mix(0.6, (wood[4], 0, 0.42), (hollow(rng, 0.3, (126, 197), 0.05), 0, 0.3), (wood[2], 0.07, 0.16), (latch, 0.075, 0.1)), 0.55)
    for i in range(2):  # sliding in under the bed on your back
        total += write(f"crawl-{i + 1}", mix(1.3, (slower(cloth[i], 1.7), 0, 0.5), (plank[i], 0.05, 0.22), (slower(cloth[i + 2], 1.6), 0.45, 0.42), (plank[i + 2], 0.52, 0.16), (band(leather, None, 1500), 0.85, 0.2)), 0.6)
    print(f"items: {total / 1024:.0f} KB")


def places():
    """The ranger's shed and the logging camp: steel lockers, a truck battery, a fuel can."""
    rng = np.random.default_rng(41)
    sheet = [tight(band(read(f"impact-sounds/impactTin_medium_00{i}"), 110, 5200)) for i in range(5)]
    plate = [tight(band(read(f"impact-sounds/impactMetal_medium_00{i}"), 90, 4200)) for i in range(5)]
    latch, click = (tight(band(read(f"rpg-audio/{name}"), 250, 9000)) for name in ("metalLatch", "metalClick"))
    wood = [tight(band(read(f"impact-sounds/impactWood_medium_00{i}"), 60, 2600)) for i in range(3)]
    cloth = [band(read(f"rpg-audio/cloth{i}"), 120, 6500) for i in (1, 2, 3, 4)]
    water = band(read("opengameart/water_flow-1"), 120, 3600)
    parts = creaks()
    total = 0
    for i, k in enumerate((2, 5)):  # a latch, then thin steel on a dry hinge
        total += write(f"locker-open-{i + 1}", mix(1.15, (latch, 0, 0.3), (slower(sheet[i], 1.3), 0.02, 0.26), (band(slower(parts[k], 1.15), 420, 6500), 0.1, 0.36), (slower(sheet[i + 2], 1.6), 0.62, 0.14)), 0.6)
    for i in range(2):  # pulled shut from inside, as quietly as steel allows
        total += write(f"locker-shut-{i + 1}", mix(0.8, (slower(sheet[i + 1], 1.5), 0, 0.42), (hollow(rng, 0.5, (143, 218, 331), 0.09), 0, 0.3), (slower(plate[i], 1.4), 0.004, 0.16), (click, 0.09, 0.22)), 0.6)
    # Lead and acid dragged off a bench and caught with both arms.
    total += write("take-battery", mix(1.0, (band(slower(wood[0], 1.3), None, 1500), 0, 0.5), (slower(cloth[2], 1.4), 0.05, 0.3), (hollow(rng, 0.25, (88, 131), 0.04), 0.0, 0.3), (band(slower(wood[1], 1.5), None, 1100), 0.34, 0.34), (cloth[0], 0.38, 0.32)), 0.65)
    # A half empty can: the handle, the hollow steel, and what is left inside washing about.
    t = np.linspace(0, 1, int(1.3 * SR))
    slosh = np.interp(t * 1.3, np.arange(len(water)) / SR, water)
    slosh = slosh * (np.exp(-(((t - 0.3) / 0.11) ** 2)) + 0.65 * np.exp(-(((t - 0.62) / 0.1) ** 2)) + 0.3 * np.exp(-(((t - 0.88) / 0.07) ** 2)))
    total += write("take-can", mix(1.45, (click, 0, 0.16), (slower(sheet[3], 1.7), 0.03, 0.4), (hollow(rng, 0.7, (117, 187, 263), 0.12), 0.03, 0.3), (band(slosh, 200, 2600), 0.08, 0.4), (cloth[1], 0.1, 0.16)), 0.65)
    print(f"places: {total / 1024:.0f} KB")


def evening():
    rng = np.random.default_rng(31)
    chops = {i: read(f"opengameart/wood_chop-{i}") for i in (1, 2, 3, 4, 5)}
    plank = [tight(band(read(f"impact-sounds/impactPlank_medium_00{i}"), 60, 4200)) for i in range(5)]
    heavy = [tight(band(read(f"impact-sounds/impactWood_heavy_00{i}"), 45, 3200)) for i in range(5)]
    medium = [tight(band(read(f"impact-sounds/impactWood_medium_00{i}"), 70, 4200)) for i in range(5)]
    light = [tight(band(read(f"impact-sounds/impactWood_light_00{i}"), 90, 5000)) for i in range(5)]
    soft = [tight(band(read(f"impact-sounds/impactSoft_heavy_00{i}"), 35, 900)) for i in range(5)]
    gravel = [tight(band(read(f"impact-sounds/footstep_snow_00{i}"), 200, 5200)) for i in range(5)]
    iron = [tight(band(read(f"impact-sounds/impactMetal_light_00{i}"), 500, 5000)) for i in range(5)]
    cloth = [band(read(f"rpg-audio/cloth{i}"), 120, 6500) for i in (1, 2, 3, 4)]
    leather = band(read("rpg-audio/handleSmallLeather"), 100, 5000)
    parts = creaks()
    total = 0

    def rush(seconds, low, high, peak):
        """Air giving way to something quick."""
        t = np.linspace(0, 1, int(seconds * SR))
        return band(rng.normal(0, 1, len(t)), low, high) * np.exp(-(((t - peak) / 0.2) ** 2))

    total += write("axe-raise", mix(0.55, (cloth[1], 0, 0.6), (band(leather, None, 2200), 0.08, 0.3), (light[2], 0.02, 0.12)), 0.5)
    for i in range(2):
        total += write(f"axe-swing-{i + 1}", rush(0.3 + 0.03 * i, 170, 1500, 0.68), 0.5)
    # The stroke, the crack that runs through the wood, and the block under it.
    for i, (chop, k) in enumerate(((3, 0), (4, 1), (5, 3))):
        total += write(f"axe-split-{i + 1}", mix(0.9, (band(chops[chop], 60, 7500), 0, 0.8), (cut(band(chops[1], 500, 9000), 0.04, 0.55), 0.006, 0.5), (plank[k], 0.004, 0.6),
                                                 (soft[i], 0, 0.7), (hollow(rng, 0.28, (74, 117), 0.05), 0, 0.5), (medium[k], 0.05 + 0.015 * i, 0.22)), 0.88)
    for i in range(2):  # it bites and stays there
        total += write(f"axe-stuck-{i + 1}", mix(0.5, (band(chops[5 - 2 * i], 60, 3400), 0, 0.7), (soft[i + 2], 0, 0.6), (hollow(rng, 0.22, (82, 131), 0.04), 0, 0.4)), 0.7)
    for i in range(2):
        total += write(f"wood-set-{i + 1}", mix(0.5, (heavy[i], 0, 0.6), (plank[i + 2], 0.003, 0.3), (light[i], 0.055, 0.16), (soft[i], 0, 0.3)), 0.65)
    for i in range(3):  # bouncing once on hard ground
        total += write(f"wood-land-{i + 1}", mix(0.6, (medium[i], 0, 0.5), (soft[i + 1], 0, 0.45), (gravel[i], 0.004, 0.34), (medium[i + 2], 0.13 + 0.02 * i, 0.2), (gravel[i + 2], 0.135 + 0.02 * i, 0.16)), 0.6)
    for i in range(3):
        total += write(f"wood-take-{i + 1}", mix(0.4, (light[i], 0.015, 0.4), (medium[i + 1], 0.02, 0.25), (cloth[i], 0, 0.35)), 0.5)
    for i in range(4):
        total += write(f"wood-stack-{i + 1}", mix(0.45, (medium[i], 0, 0.55), (plank[(i + 1) % 5], 0.002, 0.3), (light[(i + 2) % 5], 0.05 + 0.012 * i, 0.22), (hollow(rng, 0.2, (138, 211), 0.035), 0, 0.2)), 0.62)
    for i in range(2):  # onto the iron dogs
        total += write(f"wood-lay-{i + 1}", mix(0.55, (heavy[i + 2], 0, 0.4), (band(slower(iron[i], 1.6), None, 2600), 0.004, 0.2), (light[i + 1], 0.07, 0.25), (gravel[i], 0.02, 0.12)), 0.6)

    strike = read("freesound/matchstick-3")
    total += write("match-strike", mix(1.6, (band(strike, 250, 11000), 0, 1.0)), 0.6)
    burn = band(read("opengameart/campfire-1"), 45, 9500)
    crackle = band(read("opengameart/campfire-2"), 60, 8000)
    t = np.linspace(0, 1, int(2.6 * SR))
    total += write("fire-catch", mix(2.6, (crackle[:len(t)] * np.clip(t / 0.35, 0, 1) * np.clip((1 - t) / 0.4, 0, 1), 0, 1.0), (rush(1.5, 60, 420, 0.35), 0, 0.5)), 0.6)
    # Twelve seconds that run on into themselves, with a bit of overlap at both ends.
    n, seam, lap = 12 * SR, int(1.2 * SR), int(LAP * SR)
    roar = band(rng.normal(0, 1, n + seam), 40, 260) * (1 + 0.35 * np.sin(np.linspace(0, 9 * np.pi, n + seam)))
    fire = burn[:n + seam] / np.abs(burn).max() + roar / np.abs(roar).max() * 0.05
    fade = np.sqrt(np.linspace(0, 1, seam))
    fire[:seam] = fire[:seam] * fade + fire[n:n + seam] * fade[::-1]
    fire = fire[:n]
    total += write("fire", np.concatenate([fire[-lap:], fire, fire[:lap]]), 0.8, loop=True)

    for i, name in enumerate(("clock_tick-3", "clock_tick-4")):
        total += write(f"clock-tick-{i + 1}", tight(band(read(f"opengameart/{name}"), 300, 6500))[:int(0.14 * SR)], 0.5)
    total += write("couch-in", mix(1.2, (slower(cloth[0], 1.6), 0, 0.5), (soft[3], 0.1, 0.3), (band(slower(parts[2], 1.5), 160, 1500), 0.12, 0.12), (band(leather, None, 1600), 0.5, 0.25)), 0.55)
    total += write("couch-out", mix(1.1, (slower(cloth[2], 1.5), 0, 0.5), (band(slower(parts[1], 1.4), 160, 1700), 0.05, 0.12), (cloth[3], 0.45, 0.3)), 0.5)
    hiss = band(rng.normal(0, 1, int(0.3 * SR)), 500, 3200)
    total += write("radio-on", mix(0.4, (tight(band(read("ui-audio/switch30"), 400, 6000)), 0, 0.4), (hiss * np.linspace(1, 0.25, len(hiss)), 0.03, 0.4)), 0.4)
    total += write("radio-off", mix(0.35, (hiss[:int(0.16 * SR)] * np.linspace(0.6, 1, int(0.16 * SR)), 0, 0.5), (tight(band(read("ui-audio/switch30"), 400, 6000)), 0.15, 0.4)), 0.4)
    print(f"evening: {total / 1024:.0f} KB")


PARTS = {"steps": steps, "breath": breath, "flashlight": flashlight, "floor": floor, "door": door, "items": items, "evening": evening, "places": places}
if __name__ == "__main__":
    for part in sys.argv[2:] or PARTS:
        PARTS[part]()
