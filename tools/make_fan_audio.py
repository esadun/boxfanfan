"""Synthesize seamless-looping box fan audio (low / medium / high).

Everything is built in the frequency domain (or with an integer number of
cycles per loop), so the last sample flows straight into the first one and
the loop has no click or gap.

    python3 tools/make_fan_audio.py
"""
import wave
from pathlib import Path

import numpy as np

SR = 22050          # plenty of bandwidth for fan noise, keeps files small
SECONDS = 60
N = SR * SECONDS
OUT = Path(__file__).resolve().parent.parent / "audio"

SPEEDS = {
    # name: (rotation Hz, spectral peak Hz, brightness, loudness dBFS rms)
    "low":    (12.0, 260, 0.55, -24),
    "medium": (15.5, 380, 0.75, -21),
    "high":   (19.0, 520, 1.00, -18.5),
}
BLADES = 5


def periodic_noise(rng, shape_fn):
    """Noise whose spectrum is shaped by shape_fn(freqs); periodic over N."""
    freqs = np.fft.rfftfreq(N, 1 / SR)
    mag = shape_fn(freqs)
    phase = rng.uniform(0, 2 * np.pi, len(freqs))
    spec = mag * np.exp(1j * phase)
    spec[0] = 0
    x = np.fft.irfft(spec, n=N)
    return x / np.sqrt(np.mean(x ** 2))


def snap(f):
    """Round a frequency so it completes a whole number of cycles per loop."""
    return round(f * SECONDS) / SECONDS


def make(name, rot, peak, bright, loud, seed):
    rng = np.random.default_rng(seed)
    t = np.arange(N) / SR

    # Broadband air noise: a soft hump around `peak`, gentle roll-off above.
    def air(f):
        f = np.maximum(f, 1)
        hump = 1 / (1 + ((np.log2(f / peak)) / (1.1 + 0.4 * bright)) ** 2)
        tilt = (f / peak) ** (-0.35 + 0.25 * bright)
        rumble = 0.6 * np.exp(-f / 90)
        hiss = 0.10 * bright * np.clip(f / 3000, 0, 1) * np.exp(-f / 7000)
        hp = 1 / (1 + (35 / f) ** 4)  # kill sub-sonic mud
        return (hump * tilt + rumble + hiss) * hp

    x = periodic_noise(rng, air)

    # Blade chop: each blade passing the grille nudges the air level.
    r = snap(rot)
    bpf = r * BLADES
    chop = (
        1
        + 0.05 * np.sin(2 * np.pi * bpf * t)
        + 0.025 * np.sin(2 * np.pi * r * t + 1.3)  # slight blade imbalance
    )

    # Slow, lazy swells of turbulence (periods of seconds).
    swell = periodic_noise(rng, lambda f: np.exp(-((f / 0.4) ** 2)) * (f > 0))
    swell = 1 + 0.06 * swell

    x = x * chop * swell

    # Tonal bits: blade-pass thrum + its harmonic, and a faint motor hum.
    tones = (
        0.10 * np.sin(2 * np.pi * bpf * t)
        + 0.04 * np.sin(2 * np.pi * 2 * bpf * t + 0.7)
        + 0.025 * np.sin(2 * np.pi * 120 * t)
        + 0.010 * np.sin(2 * np.pi * 240 * t + 0.3)
    )
    x = x + tones

    # Level + soft limiter.
    target = 10 ** (loud / 20)
    x = x / np.sqrt(np.mean(x ** 2)) * target
    x = np.tanh(x * 1.2) / 1.2
    pcm = np.clip(x * 32767, -32768, 32767).astype("<i2")

    OUT.mkdir(exist_ok=True)
    path = OUT / f"fan-{name}.wav"
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(f"wrote {path} ({path.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    for i, (name, args) in enumerate(SPEEDS.items()):
        make(name, *args, seed=1906 + i)
