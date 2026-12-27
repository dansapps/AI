#!/usr/bin/env python3
"""prepare_heartbeat.py
@version 0.8.0

Makes the two thuds of a heartbeat, in public/audio/sfx/. The game never runs
this; run it only to change the sound. A heart heard from inside is a soft skin
struck once: a low note that drops quickly, with overtones that small speakers
can still play, and a little of the rush of blood behind it.

  python3 tools/prepare_heartbeat.py
"""
import subprocess
from pathlib import Path

import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "public" / "audio" / "sfx"


def thud(seed, seconds, high, low, fall, rush):
    rng = np.random.default_rng(seed)
    t = np.arange(int(seconds * SR)) / SR
    pitch = low + (high - low) * np.exp(-t / 0.028)
    turn = 2 * np.pi * np.cumsum(pitch) / SR
    x = sum(gain * np.sin(turn * n + n) * np.exp(-t / (fall / n ** 0.6)) for n, gain in [(1, 1.0), (2, 0.5), (3, 0.26), (4, 0.1)])
    noise = np.fft.rfft(rng.standard_normal(len(t)))
    f = np.fft.rfftfreq(len(t), 1 / SR)
    noise = np.fft.irfft(noise * (f / 90) / (1 + (f / 90) ** 2) ** 1.6, len(t))
    x += rush * noise / np.abs(noise).max() * np.exp(-t / (fall * 1.4))
    x *= np.minimum(1, t / 0.006)
    fade = int(0.03 * SR)
    x[-fade:] *= np.linspace(1, 0, fade)
    x = np.tanh(x * 1.3)
    return x / np.abs(x).max() * 0.85


def write(name, x):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-map_metadata", "-1",
                    "-codec:a", "libmp3lame", "-b:a", "80k", str(OUT / f"{name}.mp3")], input=x.astype(np.float32).tobytes(), check=True)


for take in (1, 2, 3):
    write(f"heart-lub-{take}", thud(take, 0.34, 112 + take * 3, 47 + take, 0.085, 0.24))
    write(f"heart-dub-{take}", thud(take + 10, 0.26, 138 + take * 3, 62 + take, 0.055, 0.18))
