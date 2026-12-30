"""Shared tools for making effects from real recordings: read, cut at the attack, retune, shape, measure.

Everything is mono, 44.1 kHz, float, with full scale at 1.
"""
import os
import subprocess

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
RECORDINGS = os.path.join(HERE, 'recordings')  # not in the repo: SOURCES.md says where each file comes from
FFMPEG = os.environ.get('FFMPEG', 'ffmpeg')
RATE = 44100

_read = {}


def pcm(path):
    """Any sound file, as samples."""
    if path not in _read:
        out = subprocess.run([FFMPEG, '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                             capture_output=True, check=True).stdout
        _read[path] = np.frombuffer(out, np.float32).astype(np.float64)
    return _read[path].copy()


def take(name, pre=0.004, at=0.05):
    """A recording from just before its attack, with its peak at 1."""
    x = pcm(os.path.join(RECORDINGS, name))
    size = np.abs(x)
    top = int(size.argmax())
    start = max(0, np.where(size[:top + 1] > at * size[top])[0][0] - int(pre * RATE))
    x = x[start:]
    n = int(pre * RATE)
    x[:n] *= np.linspace(0, 1, n)
    return x / np.abs(x).max()


def cut(name, a, b, into=0.002, out=0.02):
    """A stretch of a longer recording, in seconds, with its ends rounded and its peak at 1."""
    x = pcm(os.path.join(RECORDINGS, name))[int(a * RATE):int(b * RATE)]
    i, o = int(into * RATE), int(out * RATE)
    x[:i] *= np.linspace(0, 1, i)
    x[-o:] *= np.linspace(1, 0, o)
    return x / np.abs(x).max()


def pitch(x, ratio):
    """Faster or slower, tone and speed together: what a sampler does between two recorded notes."""
    t = np.arange(0, len(x) - 1, ratio)
    i = t.astype(int)
    f = t - i
    a = np.pad(x, (1, 3))
    p0, p1, p2, p3 = a[i], a[i + 1], a[i + 2], a[i + 3]
    return p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)))


def fall(x, hold_s, tau):
    """Holds, then falls with the given time constant: a tail that leaves instead of being cut."""
    t = np.arange(len(x)) / RATE
    return x * np.where(t < hold_s, 1, np.exp(-(t - hold_s) / tau))


def swell(x, up, hold_s, tau):
    """Comes up, stays, leaves: an energy that switches on."""
    t = np.arange(len(x)) / RATE
    return x * np.where(t < up, np.sin(np.pi / 2 * np.minimum(1, t / up)) ** 2,
                        np.where(t < up + hold_s, 1, np.exp(-(t - up - hold_s) / tau)))


def glide(x, first, last, seconds):
    """Played faster and faster, or slower and slower: the pitch goes from one ratio to the other."""
    u = np.arange(int(seconds * RATE)) / (seconds * RATE)
    at = np.cumsum(first * (last / first) ** u)
    at = at[at < len(x) - 2]
    i = at.astype(int)
    f = at - i
    return x[i] * (1 - f) + x[i + 1] * f


def rise(x, ms):
    n = int(ms / 1000 * RATE)
    y = x.copy()
    y[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2
    return y


def _response(q, name, a):
    """The exact response of one of ffmpeg's own filters (the audio EQ cookbook), so no process is started per sound."""
    w = 2 * np.pi * float(a['f']) / RATE
    c, s = np.cos(w), np.sin(w)
    alpha = s / (2 * float(a.get('w', .707)))
    z = np.exp(-2j * np.pi * q / RATE)
    if name in ('highpass', 'lowpass') and a.get('p') == '1':
        a1 = -np.exp(-w)
        b = ((1 + a1), 0, 0) if name == 'lowpass' else ((1 - a1) / 2, -(1 - a1) / 2, 0)
        d = (1, a1, 0)
    elif name == 'highpass':
        b = ((1 + c) / 2, -(1 + c), (1 + c) / 2)
        d = (1 + alpha, -2 * c, 1 - alpha)
    elif name == 'lowpass':
        b = ((1 - c) / 2, 1 - c, (1 - c) / 2)
        d = (1 + alpha, -2 * c, 1 - alpha)
    elif name == 'highshelf':
        g = 10 ** (float(a['g']) / 40)
        k = 2 * np.sqrt(g) * alpha
        b = (g * ((g + 1) + (g - 1) * c + k), -2 * g * ((g - 1) + (g + 1) * c), g * ((g + 1) + (g - 1) * c - k))
        d = ((g + 1) - (g - 1) * c + k, 2 * ((g - 1) - (g + 1) * c), (g + 1) - (g - 1) * c - k)
    else:
        raise ValueError(name)
    return (b[0] + b[1] * z + b[2] * z * z) / (d[0] + d[1] * z + d[2] * z * z)


def filt(x, *filters):
    """Filters written as ffmpeg writes them: 'lowpass=f=3000:p=1'."""
    n = 1 << int(np.ceil(np.log2(len(x) + 8192)))
    q = np.fft.rfftfreq(n, 1 / RATE)
    h = 1
    for f in filters:
        name, rest = f.split('=', 1)
        h = h * _response(q, name, dict(p.split('=') for p in rest.split(':')))
    return np.fft.irfft(np.fft.rfft(x, n) * h, n)[:len(x)]


def hold(x, peak, ms=4.0):
    """Looks ahead and leans on the few peaks above the ceiling, with no corner in the gain."""
    w = int(ms / 1000 * RATE) | 1
    g = np.minimum(1, peak / np.maximum(np.abs(x), 1e-9))
    g = np.lib.stride_tricks.sliding_window_view(np.pad(g, w // 2, mode='edge'), w).min(1)
    bell = np.hanning(w + 2)[1:-1]
    bell /= bell.sum()
    return x * np.convolve(np.pad(g, w // 2, mode='edge'), bell, 'valid')


def put(buf, x, at, gain=1.0):
    a = int(at * RATE)
    n = min(len(x), len(buf) - a)
    if n > 0:
        buf[a:a + n] += x[:n] * gain


def end(x, ms=12):
    """The last few milliseconds go to silence, so no file ends on a step."""
    n = int(ms / 1000 * RATE)
    y = x.copy()
    y[-n:] *= np.linspace(1, 0, n) ** 2
    return y


def leave(x, seconds):
    """The last part of a ring goes away on a curve."""
    t = np.arange(len(x)) / RATE
    T = len(x) / RATE
    return x * np.where(t < T - seconds, 1, np.cos((t - T + seconds) / seconds * np.pi / 2).clip(0) ** 2)


def loud(x):
    """The loudest 400 ms, in LUFS (ITU-R BS.1770 weighting): what a short cue is heard at."""
    y = filt(np.concatenate([x, np.zeros(int(0.4 * RATE))]), 'highpass=f=38:p=2', 'highshelf=f=1682:g=4:w=0.707:t=q')
    w = int(0.4 * RATE)
    c = np.cumsum(np.concatenate([[0], y ** 2]))
    return -0.691 + 10 * np.log10(((c[w:] - c[:-w]).max()) / w + 1e-12)


def level(x, lufs, peak=0.89):
    """To the loudness asked, the few peaks above the ceiling held back softly rather than cut."""
    y = x * 10 ** ((lufs - loud(x)) / 20)
    for _ in range(4):
        if np.abs(y).max() <= peak * 1.001:
            break
        y = hold(y, peak)
        missing = lufs - loud(y)
        if missing < 0.3:
            break
        y = y * 10 ** (min(missing, 3) / 20)
    return y * min(1, peak / np.abs(y).max())


def centroid(x):
    """Where the weight of the sound sits, in Hz: low is warm, high is bright."""
    n = 16384
    k = int(np.abs(x).argmax())
    y = np.pad(x[max(0, k - 200):k + n], (0, n))[:n]
    power = np.abs(np.fft.rfft(y * np.hanning(n))) ** 2
    return (np.fft.rfftfreq(n, 1 / RATE) * power).sum() / power.sum()
