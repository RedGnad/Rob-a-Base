"""Evens out a piece of music whose quiet passages would vanish under a game: a slow hand on the
fader, never on the notes. The quiet parts come up by 9 dB at most, the loud ones go down by 3.

    <python with numpy> tools/sounds/level-music.py <in> <out.wav> <end in seconds>

music.ogg was made on 30 Dec 2026 from the author's own MP3 of "Call to Adventure" (ends at 244.5 s),
then: ffmpeg -i <out.wav> -c:a libvorbis -q:a 3 assets/sounds/music.ogg
"""
import subprocess
import sys

import numpy as np

F = 'ffmpeg'
R = 44100
src, out, end = sys.argv[1], sys.argv[2], float(sys.argv[3])

def pcm(*f): return np.frombuffer(subprocess.run([F, '-v', 'error', '-i', src, *f, '-ac', '2', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).reshape(-1, 2).astype(np.float64)
x = pcm()[:int(end * R)]; k = pcm('-af', 'highpass=f=100,highshelf=f=1500:g=4')[:len(x)]
H = R // 10; n = len(x) // H; p = (k[:n * H] ** 2).sum(1).reshape(n, H).mean(1); w = np.hanning(31); w /= w.sum()
L = 10 * np.log10(np.convolve(np.pad(p, 15, 'edge'), w, 'valid') + 1e-9); T = np.percentile(L, 70)
g = np.clip(0.6 * (T - L), -3, 9); g[L < T - 26] = 0
w = np.hanning(41); w /= w.sum(); g = np.convolve(np.pad(g, 20, 'edge'), w, 'valid')
y = x * (10 ** (np.interp(np.arange(len(x)) / H, np.arange(n) + .5, g) / 20))[:, None]
fade = np.minimum(1, (len(y) - np.arange(len(y))) / (0.4 * R)); y *= fade[:, None]
subprocess.run([F, '-y', '-v', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '2', '-i', '-', '-af', 'volume=-3dB,alimiter=limit=0.84:level=false:attack=5:release=120', '-c:a', 'pcm_s16le', out], input=y.astype(np.float32).tobytes())
print('gain from', round(g.min(), 1), 'to', round(g.max(), 1), 'dB | by 15 s:', ' '.join(f'{v:+.0f}' for v in g[::150]))
