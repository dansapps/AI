#!/usr/bin/env python3
"""prepare_voices.py
@version 0.11.0

Speaks every line of the game: the hiker and the player in talk.json and voices.json,
the player's thoughts in thoughts.json, and Walt on the radio in story.json. It writes
the recordings, and into those files how long each is and how the mouth moves with it.
The game never runs this; run it only to change a line.

  pip install voxcpm pyworld scipy numpy soundfile
  the model: huggingface.co/openbmb/VoxCPM2 (5 GB, Apache 2.0)
  python3 tools/prepare_voices.py speak <model folder> <folder for raw takes> [line ...]
  python3 tools/prepare_voices.py finish <folder for raw takes> [line ...]

The three voices belong to nobody: each was made up by the model from a description,
and tools/voices/ holds a sample of each, so a new line sounds like the same person.
`speak` needs a graphics card with 7 GB free. `finish` does everything after that: how
the hiker's voice goes as he comes apart, and what is left of it in the monster.
"""
import json
import re
import subprocess
import sys
import zlib
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfiltfilt

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "src" / "config"
OUT = ROOT / "public" / "audio" / "voices"
SR = 24000
SAMPLES = {
    "eli": "Hey there. Sorry, I didn't mean to startle you. I've been out on the creek trail all day, and I guess I got a little turned around. It's a nice night, though, isn't it?",
    "you": "Okay. Okay, think. The truck is right out front. I just have to get to it, turn the key, and drive. That's all. Nobody else is supposed to be out here.",
    "walt": "Evening. This is Walt, down at the ranger station. Road's going to ice over tonight, so you stay put, keep warm, and call me if you need anything.",
}
MOUTH = 15  # shapes of the mouth in a second

talk, voices, thoughts, story = (json.loads((CONFIG / f"{n}.json").read_text()) for n in ("talk", "voices", "thoughts", "story"))
LINES = {**talk["lines"], **voices["lines"], **{f"think-{k}": {"who": "you", **v} for k, v in thoughts["lines"].items()},
         **{k: {"who": "you" if v.get("who") == "You" else "walt", **{"text": v["text"]}} for k, v in story["captions"].items()}}

# How a line is said. The first that fits counts.
WARM, WORSE, LAST = "warm", "worse", "last"
STAGE = {**{k: WARM for k in ("there-you-are", "so-warm", "dripping", "my-face", "hold-together", "youre-staring", "dont-go-yet", "my-picture", "eli-was-kind", "not-like-me", "only-want-company", "let-me-in", "i-can-wait", "look-like-somebody", "light-makes-it-run", "not-kind", "wont-help")},
         **{k: WORSE for k in ("where-are-you", "come-look", "its-running-off")},
         **{k: LAST for k in ("dont-look", "wont-stay-on", "hungry", "he-was-kind-too", "let-you-go", "should-run")}}
SAID = {
    "hello": "calling out into the dark forest from far away, uncertain, friendly",
    "anybody-there": "calling out loudly from far away, hopeful", "over-here": "shouting from far away, cheerful", "found-something": "shouting from far away, excited",
    "wait-up": "shouting after someone, friendly", "where-are-you": "calling out from far away, slow and hollow", "come-look": "calling out from far away, slow and strange",
    "its-running-off": "calling out, confused and frightened", "hello-wrong": "calling out slowly, hollow", "way-back-wrong": "calling out slowly, hollow", "wait-wrong": "screaming",
    "oh": "disappointed, quiet, flat", "not-kind": "cold, quiet, flat, slow", "wont-help": "cold, quiet, flat, slow", "please-way": "pleading, polite",
    "hey-sorry": "friendly, apologetic, slightly out of breath", "turned-around": "friendly, a little embarrassed", "thank-you": "warm, sincere", "hey-its-you": "pleasantly surprised, cheerful",
    "scram": "angry, firm, scared", "go-away": "angry, scared", "stay-away": "terrified, firm", "stay-back": "scared, firm", "what-are-you": "horrified, whispering", "your-face": "horrified, quiet",
    "are-you-okay": "worried", "let-me-help": "gentle, scared", "who-are-you": "wary", "are-you-lost": "wary, a little concerned",
    "hungry": "whispering, slow, hollow", "should-run": "whispering, slow, hollow", "dont-look": "ashamed, breaking voice, quiet", "wont-stay-on": "crying quietly",
    "think-get-out": "scared, urgent whisper", "think-no-no": "panicking, desperate", "think-run": "terrified, shouting", "think-not-a-person": "horrified whisper", "think-drive": "urgent, relieved",
    "you-radio-1": "nervous, speaking into a two-way radio", "walt-radio-4": "alarmed, serious, low",
}
USUAL = {"eli": "warm, friendly, relaxed", WARM: "dreamy, distracted, quiet, a little hoarse", WORSE: "hollow, broken, slow", LAST: "hollow, broken, slow, quiet", "you": "wary, quiet, tense", "think": "muttering under his breath, tense", "walt": "calm, gravelly, over a two-way radio"}


def style(name):
    line = LINES[name]
    if name in SAID:
        return SAID[name]
    if name in ("think-wood-box", "think-yard-block", "think-carry-in", "think-light-fire", "think-sleepy"):
        return "muttering to himself, relaxed, tired"
    return USUAL["think" if name.startswith("think-") else STAGE.get(name, line["who"])]


# ---------------------------------------------------------------- speaking
def speak(model, raw, names):
    import torch
    from voxcpm import VoxCPM
    import tqdm
    m = VoxCPM.from_pretrained(str(model), load_denoiser=False, optimize=False)
    rate = m.tts_model.sample_rate
    for name in names:
        line = LINES[name]
        text = line["text"].replace("…", "...").replace("’", "'")
        wanted = 0.45 + len(text) / 14.5 + 0.22 * len(re.findall(r"[.?!,]", text))
        best = None
        for take in range(4):  # a reading that is far too long or too short has gone wrong
            torch.manual_seed(zlib.crc32(name.encode()) % 9973 + take)
            x = m.generate(text=f"({style(name)}){text}", reference_wav_path=str(ROOT / "tools" / "voices" / f"{line['who']}.flac"), cfg_value=2.0, inference_timesteps=10)
            x = trim(np.asarray(x, np.float64), rate)
            off = abs(np.log(max(len(x) / rate, 0.05) / wanted))
            if best is None or off < best[0]:
                best = off, x
            if off < 0.42:
                break
        sf.write(raw / f"{name}.wav", best[1], rate)
        print(f"{name}: {len(best[1]) / rate:.2f} s, wanted {wanted:.2f}, {take + 1} takes{'  <-- LISTEN' if best[0] > 0.5 else ''}", flush=True)


def trim(x, rate):
    size = rate // 100
    level = np.sqrt(np.convolve(x ** 2, np.ones(size) / size, "same"))
    loud = np.flatnonzero(level > 0.025 * level.max())
    return x[max(0, loud[0] - rate // 40): loud[-1] + rate // 10]


# ---------------------------------------------------------------- what becomes of a voice
def band(x, low=None, high=None, order=2):
    if low:
        x = sosfiltfilt(butter(order, low, "high", fs=SR, output="sos"), x)
    return sosfiltfilt(butter(order, high, "low", fs=SR, output="sos"), x) if high else x


def reshape(x, pitch=1.0, size=1.0, longer=1.0, breath=0.0, shake=0.0, seed=1):
    """The same words from another throat: pitch, the size of the mouth, and how steady it is."""
    import pyworld as pw
    f0, t = pw.harvest(x, SR, f0_floor=55, f0_ceil=420)
    f0 = pw.stonemask(x, f0, t, SR)
    tone, air = pw.cheaptrick(x, f0, t, SR), pw.d4c(x, f0, t, SR)
    n = len(f0)
    m = int(n * longer)
    k = np.clip((np.arange(m) / longer).astype(int), 0, n - 1)
    rng = np.random.default_rng(seed)
    knots = np.arange(0, m + 16, 16)
    wobble = np.interp(np.arange(m), knots, rng.normal(0, 1, len(knots)))
    f = np.linspace(0, SR / 2, tone.shape[1])
    tone = np.exp(np.stack([np.interp(np.clip(f / size, 0, SR / 2), f, row) for row in np.log(tone[k])]))
    air = np.clip(air[k] + breath, 0, 1)
    return pw.synthesize(f0[k] * pitch * (1 + shake * wobble), tone.copy(order="C"), air.copy(order="C"), SR)


def under(x, depth, pitch=0.5, size=0.82, late=0.02, **kw):
    """A second voice under the first, late by a hair and deeper."""
    low = reshape(x, pitch, size, **kw)
    late = int(late * SR)
    out = np.concatenate([x, np.zeros(late)])
    part = low[: len(x)] * np.sqrt((x ** 2).mean() / ((low ** 2).mean() + 1e-9))
    out[late: late + len(part)] += depth * part
    return out


def growl(x, rate=31.0, depth=0.6, seed=4):
    """Loose skin that rattles with the voice."""
    rng = np.random.default_rng(seed)
    knots = np.arange(0, len(x) + 1200, 1200)
    speed = rate * (1 + 0.25 * np.interp(np.arange(len(x)), knots, rng.normal(0, 1, len(knots))))
    wave = 0.5 + 0.5 * np.sin(np.cumsum(2 * np.pi * speed / SR))
    return x * (1 - depth + depth * wave ** 2)


def over_radio(x, seed=3):
    """A small speaker, a narrow channel and static that breathes with the voice."""
    rng = np.random.default_rng(seed)
    x = band(x, 330, 2900, 3)
    x = np.tanh(x / np.abs(x).max() * 3.2)
    hiss = band(rng.normal(0, 1, len(x)), 500, 3600)
    knots = np.arange(0, len(x) + 2400, 2400)
    out = x + 0.035 * hiss * np.interp(np.arange(len(x)), knots, rng.uniform(0.5, 1, len(knots)))

    def burst(seconds, level):
        n = int(seconds * SR)
        s = band(rng.normal(0, 1, n), 500, 3400) * level
        s[:40] += rng.normal(0, 0.6, 40) * np.exp(-np.arange(40) / 10)
        return s * np.clip((n - np.arange(n)) / 200, 0, 1)
    return np.concatenate([burst(0.16, 0.22), out, burst(0.24, 0.3)])


def finished(name, x):
    line, stage = LINES[name], STAGE.get(name)
    if line["who"] == "walt":
        return over_radio(x)
    if name.endswith("-wrong"):
        x = growl(under(reshape(x, 0.62, 0.80, 1.28, 0.15, 0.05), 0.9, 0.5, 0.86, 0.045, shake=0.06), 27, 0.65)
        return np.tanh(x / np.abs(x).max() * 2.4)
    if stage == LAST:
        return growl(under(reshape(x, 0.86, 0.94, 1.08, 0.12, 0.035), 0.55, 0.5, 0.8, 0.03), 24, 0.35)
    if stage == WORSE:
        return under(reshape(x, 0.92, 0.96, 1.05, 0.08, 0.03), 0.4)
    if stage == WARM:
        return under(x, 0.16)
    if name.startswith("think-"):
        return band(x, 90, 7500)
    return band(x, 70)


def mouth(x):
    """How far the mouth is open, fifteen times a second, as digits from 0 to 9."""
    step = SR // MOUTH
    level = np.array([np.sqrt((x[i:i + step] ** 2).mean()) for i in range(0, len(x), step)])
    level = np.clip(level / (np.percentile(level, 92) + 1e-9), 0, 1) ** 0.75
    return "".join(str(int(round(v * 9))) for v in level)


def save(name, x):
    x = np.asarray(x, np.float64)
    fade = int(0.012 * SR)
    x[:fade // 3] *= np.linspace(0, 1, fade // 3)
    x[-fade:] *= np.linspace(1, 0, fade)
    # Even loudness first, so no line is much louder than its neighbours.
    loud = np.sqrt((x[np.abs(x) > 0.05 * np.abs(x).max()] ** 2).mean())
    x = x / loud * 0.17
    x = np.tanh(x * 1.15) / 1.15 if np.abs(x).max() < 1.6 else np.tanh(x)
    x = resample_poly(np.clip(x, -0.97, 0.97), 147, 80)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", "44100", "-ac", "1", "-i", "-", "-codec:a", "libmp3lame", "-b:a", "80k", str(OUT / f"{name}.mp3")],
                   input=x.astype(np.float32).tobytes(), check=True)
    return round(len(x) / 44100, 2)


def finish(raw, names):
    done = {}
    for name in names:
        x, rate = sf.read(raw / f"{name}.wav")
        x = resample_poly(x, 1, rate // SR) if rate != SR else x
        x = finished(name, x / np.abs(x).max())
        done[name] = {"seconds": save(name, x)}
        if LINES[name]["who"] == "eli":
            done[name]["mouth"] = mouth(x)
    # Written into the files line by line, so nothing else in them changes.
    for file in ("talk", "voices", "thoughts", "story"):
        path = CONFIG / f"{file}.json"
        out = []
        for row in path.read_text().split("\n"):
            hit = re.match(r'^(\s*)"([\w-]+)": (\{.*"text".*\})(,?)\s*$', row)
            name = hit and (f"think-{hit[2]}" if file == "thoughts" else hit[2])
            if hit and name in done:
                entry = {**json.loads(hit[3]), **done[name]}
                row = f'{hit[1]}"{hit[2]}": {{ {", ".join(f"{json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in entry.items())} }}{hit[4]}'
            out.append(row)
        path.write_text("\n".join(out))
    print(len(done), "lines,", round(sum(v["seconds"] for v in done.values())), "seconds")


if __name__ == "__main__":
    if sys.argv[1] == "speak":
        raw = Path(sys.argv[3]); raw.mkdir(parents=True, exist_ok=True)
        speak(Path(sys.argv[2]), raw, sys.argv[4:] or list(LINES))
    else:
        finish(Path(sys.argv[2]), sys.argv[3:] or list(LINES))
