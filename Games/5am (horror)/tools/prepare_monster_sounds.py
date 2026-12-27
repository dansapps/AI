#!/usr/bin/env python3
"""prepare_monster_sounds.py
@version 0.11.0

Calculates what the monster and the window of the truck sound like: the drumming and
clicking in its throat, like a woodpecker on a hollow trunk, its scream, its bite, and
glass that breaks. No recordings.

  pip install scipy numpy
  python3 tools/prepare_monster_sounds.py
"""
import subprocess
from pathlib import Path

import numpy as np
from scipy.signal import butter, resample_poly, sosfiltfilt

OUT = Path(__file__).resolve().parent.parent / "public" / "audio"
SR = 44100


def band(x, low=None, high=None, order=2):
    if low:
        x = sosfiltfilt(butter(order, low, "high", fs=SR, output="sos"), x)
    return sosfiltfilt(butter(order, high, "low", fs=SR, output="sos"), x) if high else x


def slow(n, step, rng, low=-1.0, high=1.0):
    """A random line that changes every `step` seconds."""
    knots = np.arange(0, n + int(step * SR) + 1, int(step * SR))
    return np.interp(np.arange(n), knots, rng.uniform(low, high, len(knots)))


def put(out, x, at):
    at = int(at * SR)
    end = min(len(out), at + len(x))
    if end > at:
        out[at:end] += x[: end - at]


def save(name, x, peak=0.9, rate="96k"):
    x = x / np.abs(x).max() * peak
    n = int(0.004 * SR)
    x[:n] *= np.linspace(0, 1, n)
    x[-n * 4:] *= np.linspace(1, 0, n * 4)
    path = OUT / f"{name}.mp3"
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-codec:a", "libmp3lame", "-b:a", rate, str(path)], input=x.astype(np.float32).tobytes(), check=True)
    print(f"{name}: {len(x) / SR:.2f} s")


def tap(rng, pitch=1.0, hard=1.0):
    """One stroke of a beak on hollow wood, with something wet behind it."""
    n = int(0.11 * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for f, d, a in ((640, 0.016, 1.0), (1130, 0.010, 0.75), (1870, 0.007, 0.55), (2950, 0.004, 0.40), (310, 0.026, 0.55)):
        out += a * np.sin(2 * np.pi * f * pitch * rng.uniform(0.985, 1.015) * t + rng.uniform(0, 6)) * np.exp(-t / d)
    click = band(rng.normal(0, 1, n), 2200, 9000) * np.exp(-t / 0.0022) * 0.55
    return (out + click) * hard


def drum(rng):
    """A roll that speeds up and dies away, and once or twice an answer to itself."""
    out = np.zeros(int(2.3 * SR))
    at = 0.03
    for k in range(rng.integers(1, 3)):
        count = rng.integers(11, 19) if k == 0 else rng.integers(4, 8)
        gap = rng.uniform(0.066, 0.080)
        pitch = rng.uniform(0.92, 1.12) * (0.9 if k else 1)
        for i in range(count):
            t = i / (count - 1)
            put(out, tap(rng, pitch * (1 - 0.06 * t), (0.55 + 0.45 * np.sin(np.pi * min(1, t * 1.6 + 0.15))) * (1 - 0.55 * t) * (0.6 if k else 1)), at)
            at += gap * (1 - 0.34 * t) * rng.uniform(0.96, 1.04)
        at += rng.uniform(0.22, 0.42)
    return out[: int(min(2.3, at + 0.1) * SR)]


def chirp(rng):
    """The same throat, higher: short clicks that slide up into a chirp, like a bird that has only been described."""
    out = np.zeros(int(1.7 * SR))
    at = 0.02
    for k in range(rng.integers(3, 6)):
        n = int(rng.uniform(0.07, 0.13) * SR)
        t = np.arange(n) / n
        f = np.interp(t, [0, 0.35, 1], [rng.uniform(900, 1300), rng.uniform(2300, 3000), rng.uniform(1500, 1900)])
        phase = 2 * np.pi * np.cumsum(f) / SR
        rasp = 0.5 + 0.5 * np.sign(np.sin(2 * np.pi * np.cumsum(np.full(n, rng.uniform(75, 105))) / SR))
        x = (np.sin(phase) + 0.45 * np.sin(2 * phase + 1)) * (0.35 + 0.65 * rasp) * np.sin(np.pi * t) ** 0.7
        put(out, band(x, 500, 7000) * 0.55, at)
        for i in range(3):
            put(out, tap(rng, 1.5, 0.35), at + n / SR + 0.018 * i)
        at += rng.uniform(0.16, 0.27)
    return out[: int(min(1.7, at + 0.12) * SR)]


def scream(rng, seconds):
    """An elk that has a man's lungs: it climbs, breaks, and ends in the chest."""
    n = int(seconds * SR)
    t = np.arange(n) / n
    f = np.interp(t, [0, 0.10, 0.30, 0.62, 0.80, 1], np.array([190, 420, 980, 1120, 700, 240]) * rng.uniform(0.94, 1.06))
    f = f * (1 + 0.022 * slow(n, 0.025, rng) + 0.018 * np.sin(2 * np.pi * 6.4 * t * seconds))
    out = np.zeros(n)
    for ratio, a in ((1.0, 1.0), (0.5, 0.75), (1.498, 0.42), (2.01, 0.45), (3.02, 0.22), (0.251, 0.6)):
        phase = 2 * np.pi * np.cumsum(f * ratio) / SR + rng.uniform(0, 6)
        out += a * np.tanh(2.6 * np.sin(phase + 0.9 * np.sin(phase * 0.5)))
    rattle = 0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(38 + 16 * slow(n, 0.06, rng)) / SR)
    out *= 0.45 + 0.55 * rattle ** 1.5
    air = band(rng.normal(0, 1, n), 700, 6500) * (0.5 + 0.5 * rattle) * 1.5
    growl = band(rng.normal(0, 1, n), 60, 420) * 2.2 * rattle ** 2
    level = np.interp(t, [0, 0.05, 0.25, 0.7, 0.9, 1], [0, 0.55, 1, 0.95, 0.45, 0])
    x = (band(out, 120, 5200) + air + growl * np.interp(t, [0, 0.5, 1], [0.6, 0.8, 1.6])) * level
    # Trees throw it back.
    tail = np.zeros(int(1.5 * SR))
    for d in rng.uniform(0.05, 1.3, 90):
        tail[int(d * SR)] += rng.normal(0, 1) * np.exp(-d * 2.6)
    wet = np.convolve(np.concatenate([x, np.zeros(len(tail))]), tail)[: n + len(tail)]
    wet = band(wet, 200, 2600)
    x = np.concatenate([x, np.zeros(len(tail))])
    return np.tanh((x / np.abs(x).max() + 0.42 * wet / np.abs(wet).max()) * 1.7)


def glass(rng):
    """A side window: one hard blow, and hundreds of small pieces that fall on everything."""
    n = int(2.4 * SR)
    t = np.arange(n) / SR
    out = band(rng.normal(0, 1, n), 900, 14000) * np.exp(-t / 0.045) * 1.6
    out += band(rng.normal(0, 1, n), 50, 260) * np.exp(-t / 0.07) * 3.0
    for _ in range(420):
        at = rng.exponential(0.22) if rng.random() < 0.7 else rng.uniform(0.1, 1.7)
        if at > 2.1:
            continue
        m = int(rng.uniform(0.02, 0.10) * SR)
        s = np.arange(m) / SR
        f = rng.uniform(2600, 11500)
        piece = (np.sin(2 * np.pi * f * s) + 0.6 * np.sin(2 * np.pi * f * rng.uniform(1.4, 1.9) * s)) * np.exp(-s / rng.uniform(0.004, 0.022))
        put(out, piece * rng.uniform(0.05, 0.38) * np.exp(-at * 1.1), at)
    return np.tanh(out * 0.8)


def bite(rng):
    """Bone, and what is round it."""
    n = int(0.85 * SR)
    out = np.zeros(n)
    for _ in range(26):
        at = abs(rng.normal(0.10, 0.09))
        m = int(rng.uniform(0.006, 0.030) * SR)
        crack = band(rng.normal(0, 1, m + 200), 500, 5200)[:m] * np.exp(-np.arange(m) / (m * 0.3))
        put(out, crack * rng.uniform(0.3, 1.5), at)
    t = np.arange(n) / SR
    wet = band(rng.normal(0, 1, n), 180, 1700) * (0.3 + 0.7 * np.abs(slow(n, 0.018, rng))) * np.interp(t, [0, 0.06, 0.22, 0.85], [0.2, 1, 0.55, 0])
    thud = np.sin(2 * np.pi * (62 + 40 * np.exp(-t / 0.03)) * t) * np.exp(-t / 0.09) * 1.7
    return np.tanh(out + wet * 0.9 + thud)


def tick(rng):
    """A knuckle on the window of a car."""
    n = int(0.16 * SR)
    t = np.arange(n) / SR
    out = sum(a * np.sin(2 * np.pi * f * rng.uniform(0.98, 1.02) * t) * np.exp(-t / d) for f, d, a in ((210, 0.030, 1.0), (480, 0.018, 0.8), (1350, 0.009, 0.5), (3100, 0.005, 0.35)))
    return out + band(rng.normal(0, 1, n), 1500, 8000) * np.exp(-t / 0.002) * 0.4


if __name__ == "__main__":
    for i in range(1, 6):
        save(f"mimic/drum-{i}", drum(np.random.default_rng(100 + i)))
    for i in range(1, 4):
        save(f"mimic/chirp-{i}", chirp(np.random.default_rng(200 + i)), 0.8)
    for i, seconds in enumerate((2.2, 1.8, 2.5), 1):
        save(f"mimic/scream-{i}", scream(np.random.default_rng(300 + i), seconds), 0.95)
    for i in range(1, 4):
        save(f"mimic/bite-{i}", bite(np.random.default_rng(400 + i)))
        save(f"sfx/glass-tick-{i}", tick(np.random.default_rng(500 + i)), 0.8, "64k")
    save("sfx/glass-break", glass(np.random.default_rng(600)), 0.97, "128k")
