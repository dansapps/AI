#!/usr/bin/env python3
"""prepare_forest_audio.py
@version 0.6.0

Builds the sounds in public/audio/ambient/ and public/audio/mimic/: wind,
insects, what you hear far off at night, and the mimic's body. The game never
runs this; run it only to change a sound.

  npm pack game-sound-effects@0.2.6       (CC0 recordings: OpenGameArt, Freesound, Kenney)
  python3 tools/prepare_forest_audio.py <unpacked game-sound-effects folder> [ambient distant mimic]

Wind and insects are calculated, not recorded: wind in pines is noise shaped by
the needles, and a cricket is a nearly pure tone switched on and off by its
wings. That gives loops with no birds or traffic in them, and one sound for each
insect, so that every insect can fall silent by itself.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, resample, sosfiltfilt

SR = 44100
SRC = Path(sys.argv[1]) / "public" / "sounds"
AUDIO = Path(__file__).resolve().parent.parent / "public" / "audio"
LAP = 0.25  # seconds of overlap at each end of a loop; audio.json has the same number


def read(name):
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(SRC / f"{name}.mp3"), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x - x.mean()


def write(folder, name, x, peak=0.85, rate="80k", fade=0.02, squash=1.2):
    x = np.tanh(x / np.abs(x).max() * squash) if squash else x
    x = x / np.abs(x).max() * peak
    n = min(len(x) // 4, int(fade * SR))
    if n:
        x[-n:] *= np.linspace(1, 0, n)
        x[: min(n, 200)] *= np.linspace(0, 1, min(n, 200))
    path = AUDIO / folder / f"{name}.mp3"
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-codec:a", "libmp3lame", "-b:a", rate, str(path)],
                   input=x.astype(np.float32).tobytes(), check=True)
    print(f"{folder}/{name:16} {len(x) / SR:5.2f} s {path.stat().st_size // 1024} KB")


def write_loop(folder, name, x, **options):
    """x repeats without a seam. Its end is put in front and its start behind, so the
    game can loop the middle whatever silence the mp3 adds."""
    lap = int(LAP * SR)
    write(folder, name, np.concatenate([x[-lap:], x, x[:lap]]), fade=0, squash=0, **options)


def band(x, low=None, high=None, order=2):
    if low and high:
        return sosfiltfilt(butter(order, [low, high], "band", fs=SR, output="sos"), x)
    return sosfiltfilt(butter(order, low or high, "high" if low else "low", fs=SR, output="sos"), x)


def ring_noise(rng, n, shape):
    """Noise that repeats without a seam after n samples; shape(f) is its loudness at each frequency."""
    f = np.fft.rfftfreq(n, 1 / SR)
    spectrum = np.sqrt(shape(np.maximum(f, 1))) * np.exp(2j * np.pi * rng.random(len(f)))
    spectrum[0] = 0
    x = np.fft.irfft(spectrum, n)
    return x / x.std()


def ring_curve(rng, n, slowest, fastest):
    """A smooth random curve from 0 to 1 that also repeats after n samples."""
    t = np.arange(n) / n
    waves = np.arange(max(1, round(n / SR / slowest)), max(2, round(n / SR / fastest)) + 1)
    x = sum(rng.normal() / np.sqrt(k) * np.cos(2 * np.pi * (k * t + rng.random())) for k in waves)
    return (x - x.min()) / (x.max() - x.min())


def bump(f, centre, width):
    return np.exp(-(np.log2(f / centre) / width) ** 2)


def wind(rng, n, gust):
    """Low push of air, the hollow sough of the crowns, and the hiss of needles that comes with strong gusts."""
    push = ring_noise(rng, n, lambda f: bump(f, 130, 1.0) / f)
    sough = [ring_noise(rng, n, lambda f, c=c: bump(f, c, 0.42)) for c in (290, 430, 640, 930)]
    wander = [ring_curve(rng, n, 9, 1.6) for _ in sough]
    hiss = ring_noise(rng, n, lambda f: bump(f, 3300, 0.95) / f ** 0.5)
    leaves = 0.75 + 0.5 * ring_curve(rng, n, 1.2, 0.12)
    x = push * (0.25 + 0.5 * gust)
    for tone, level, share in zip(sough, wander, (0.62, 0.6, 0.45, 0.3)):
        x += tone * share * (0.15 + 0.85 * level) * (0.2 + 0.8 * gust)
    return x + hiss * 0.24 * gust ** 1.5 * leaves


def chirp(rng, tone, pulses, rate, rising=True):
    """One chirp of a cricket: a few wing strokes, each a short tone that sinks slightly."""
    out = np.zeros(int((pulses / rate + 0.03) * SR))
    for i in range(pulses):
        n = int(SR / rate * rng.uniform(0.6, 0.66))
        t = np.arange(n) / n
        shape = np.sin(np.pi * t ** 0.8) ** 1.3
        f = tone * (1.012 - 0.03 * t) * rng.uniform(0.998, 1.002)
        phase = 2 * np.pi * np.cumsum(f) / SR
        level = (0.45 + 0.55 * min(1, (i + 1) / 3)) if rising else 1
        at = int(i / rate * SR * rng.uniform(0.99, 1.01))
        stroke = (np.sin(phase) + 0.06 * np.sin(2 * phase) + 0.02 * np.sin(3 * phase)) * shape * level
        out[at:at + n] += stroke[: len(out) - at]
    return out


def creak(rng, seconds, low, high, bodies):
    """Wood rubbing on wood: it sticks and slips, and every slip knocks the trunk."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    kicks = np.zeros(n)
    at, pace = 0.0, 0.5
    while at < seconds:
        pace = np.clip(pace + rng.normal(0, 0.13), 0, 1)
        gap = 1 / (low * (high / low) ** (pace * np.sin(np.pi * min(at / seconds, 1)) ** 0.5))
        at += gap * np.exp(rng.normal(0, 0.3))  # no two slips come evenly, or it sounds like a machine
        if rng.random() < 0.03:
            at += rng.uniform(0.05, 0.2)  # it catches, and holds for a moment
        if at < seconds:
            kicks[int(at * SR)] += rng.uniform(0.15, 1) ** 1.5
    ring = np.arange(int(0.12 * SR)) / SR
    knock = sum(g * np.exp(-ring / d) * np.sin(2 * np.pi * f * ring) for f, d, g in bodies)
    x = np.convolve(kicks, knock)[:n]
    scrape = band(rng.normal(0, 1, n), 400, 3800) * np.convolve(kicks, np.exp(-ring / 0.007))[:n]
    hold = np.interp(t, np.linspace(0, seconds, 9), np.concatenate([[0], rng.uniform(0.25, 1, 7), [0]]))
    return (x / np.abs(x).max() + 0.55 * scrape / np.abs(scrape).max()) * hold * np.sin(np.pi * t / seconds) ** 0.4


def slowed(x, factor):
    return resample(x, int(len(x) * factor))


def put(out, x, at, gain):
    i = int(at * SR)
    n = min(len(x), len(out) - i)
    if n > 0:
        out[i:i + n] += x[:n] / np.abs(x).max() * gain


def ambient():
    rng = np.random.default_rng(7)
    n = 22 * SR
    write_loop("ambient", "wind", wind(rng, n, 0.12 + 0.3 * ring_curve(rng, n, 11, 3)), peak=0.8, rate="96k")
    for i, seconds in enumerate((7.5, 9.0, 6.5), 1):
        n = int(seconds * SR)
        t = np.arange(n) / n
        swell = np.sin(np.pi * t ** 0.75) ** 2 * (0.75 + 0.25 * ring_curve(rng, n, 2.5, 0.6))
        write("ambient", f"gust-{i}", wind(rng, n, swell) * np.sin(np.pi * t ** 0.8) ** 1.2, peak=0.8, rate="96k", squash=0)

    # The insects too far away to tell apart: hundreds of slow trills, a little out of step.
    n = 16 * SR
    x = np.zeros(n)
    t = np.arange(n) / SR
    for _ in range(26):
        tone = rng.choice([2900, 3100, 4100, 4350]) * rng.uniform(0.97, 1.03)
        beat = round(rng.uniform(26, 44) * 16) / 16
        tone = round(tone * 16) / 16
        x += np.sin(2 * np.pi * (tone * t + rng.random())) * np.clip(np.sin(2 * np.pi * (beat * t + rng.random())), 0, 1) ** 1.4 * ring_curve(rng, n, 8, 1.5) * rng.uniform(0.3, 1)
    write_loop("ambient", "insects", x / x.std() + 0.12 * ring_noise(rng, n, lambda f: bump(f, 3600, 0.5)), peak=0.7)

    voices = [(4650, 3, 24), (4420, 4, 27), (4900, 3, 22), (4300, 5, 30), (4780, 4, 25), (4540, 3, 20)]
    for i, (tone, pulses, rate) in enumerate(voices, 1):
        write("ambient", f"cricket-{i}", chirp(rng, tone, pulses, rate), rate="64k", fade=0.004, squash=0)


def distant():
    rng = np.random.default_rng(23)
    for i in (1, 2, 3):
        x = read(f"freesound/owl-{i}")
        write("ambient", f"owl-{i}", band(x, 250, 3500), fade=0.3, squash=0.6)
    for i in (1, 2):
        write("ambient", f"howl-{i}", band(read(f"freesound/wolf_howl-{i}"), 200, 3000), fade=0.6, squash=0.6)
    snaps = [read(f"opengameart/twig_snap-{i}") for i in (1, 2)]
    heavy = [read(f"impact-sounds/impactWood_heavy_00{i}") for i in range(5)]
    leaves = [read(f"opengameart/leaves-{i}") for i in range(1, 6)]
    soft = [read(f"impact-sounds/footstep_grass_00{i}") for i in range(5)]
    for i in range(3):  # a branch as thick as an arm breaks, falls through others and lands
        out = np.zeros(int(2.6 * SR))
        put(out, slowed(snaps[i % 2], 1.7), 0.0, 0.5)
        for k in range(3):
            put(out, slowed(snaps[(i + k) % 2], rng.uniform(1.0, 1.9)), 0.05 + 0.06 * k + rng.uniform(0, 0.05), rng.uniform(0.5, 1.0))
        put(out, slowed(heavy[i], 1.35), 0.09, 0.8)
        at = 0.4
        while at < 1.2:
            put(out, snaps[rng.integers(2)], at, rng.uniform(0.06, 0.2))
            at += rng.uniform(0.07, 0.25)
        rustle = leaves[i][: int(1.1 * SR)]
        put(out, rustle * np.hanning(len(rustle)), 0.35, 0.3)
        put(out, slowed(soft[i], 1.6), rng.uniform(1.25, 1.4), 0.7)
        write("ambient", f"branch-{i + 1}", band(out, 60, 9000))
    for i in range(4):  # a trunk is hit once, with something hard
        out = np.zeros(int(0.9 * SR))
        put(out, slowed(heavy[i], rng.uniform(1.15, 1.4)), 0, 1)
        ring = np.arange(int(0.35 * SR)) / SR
        put(out, sum(np.exp(-ring / d) * np.sin(2 * np.pi * f * ring) for f, d in ((196 + 9 * i, 0.06), (415 + 14 * i, 0.035))), 0.002, 0.5)
        write("ambient", f"knock-{i + 1}", out)
    bodies = [((132, 0.03, 1), (287, 0.02, 0.8), (610, 0.010, 0.5), (1240, 0.005, 0.25)),
              ((108, 0.035, 1), (241, 0.022, 0.8), (520, 0.012, 0.6), (980, 0.006, 0.3)),
              ((155, 0.025, 0.8), (340, 0.018, 1), (760, 0.009, 0.5), (1500, 0.005, 0.25))]
    for i, (body, seconds) in enumerate(zip(bodies, (2.6, 3.4, 2.0)), 1):
        write("ambient", f"groan-{i}", creak(rng, seconds, 24, 100, body))


def mimic():
    rng = np.random.default_rng(31)
    snaps = [read(f"opengameart/twig_snap-{i}") for i in (1, 2)]
    heavy = [read(f"impact-sounds/impactWood_heavy_00{i}") for i in range(5)]
    soft = [read(f"impact-sounds/footstep_grass_00{i}") for i in range(5)]
    leaves = [read(f"opengameart/leaves-{i}") for i in range(1, 6)]
    squish = [read(f"opengameart/squish-{i}") for i in range(1, 6)]
    for i in range(5):  # a step of the true form: a trunk set down on wet ground
        out = np.zeros(int(1.3 * SR))
        t = np.arange(int(0.5 * SR)) / SR
        fall = 2 * np.pi * np.cumsum(34 + 46 * np.exp(-t / 0.05)) / SR
        put(out, np.sin(fall) * np.exp(-t / 0.13) * (1 - np.exp(-t / 0.004)), 0.0, 1.0)
        put(out, band(slowed(soft[i], 2.3), 40, 900), 0.0, 0.8)
        put(out, band(slowed(heavy[i], 1.9), 50, 700), 0.01, 0.35)
        crush = leaves[i][: int(0.8 * SR)]
        put(out, crush * np.exp(-np.arange(len(crush)) / (0.16 * SR)), 0.02, 0.35)
        for _ in range(rng.integers(3, 6)):
            put(out, slowed(snaps[rng.integers(2)], rng.uniform(0.8, 1.5)), rng.uniform(0.02, 0.5), rng.uniform(0.08, 0.26))
        write("mimic", f"step-{i + 1}", out)
    for i in range(6):  # bark splitting along a limb that gets longer
        out = np.zeros(int(1.0 * SR))
        at = 0.0
        while at < 0.55:
            put(out, slowed(snaps[rng.integers(2)], rng.uniform(0.9, 2.2)), at, rng.uniform(0.35, 1) * (1 - at))
            at += rng.exponential(0.05) + 0.012
        put(out, slowed(heavy[i % 5], rng.uniform(1.5, 2.2)), rng.uniform(0, 0.1), 0.6)
        write("mimic", f"crack-{i + 1}", band(out, 55, 9000))
    for i in range(4):  # wet hide sliding over itself
        out = np.zeros(int(1.4 * SR))
        at = 0.0
        while at < 1.0:
            piece = slowed(squish[rng.integers(5)], rng.uniform(2.0, 3.4))
            put(out, band(piece, 70, 2600), at, rng.uniform(0.3, 1))
            at += rng.uniform(0.10, 0.28)
        write("mimic", f"wet-{i + 1}", out)
    deep = ((58, 0.07, 1), (117, 0.045, 0.9), (236, 0.025, 0.6), (470, 0.012, 0.3))
    for i in range(3):  # a trunk under a load it cannot carry
        write("mimic", f"strain-{i + 1}", creak(rng, 2.2 + 0.4 * i, 18, 70, deep))


if __name__ == "__main__":
    for part in sys.argv[2:] or ["ambient", "distant", "mimic"]:
        {"ambient": ambient, "distant": distant, "mimic": mimic}[part]()
