"""Colonna sonora del Reel: gli accordi suonati nell'app, ricostruiti con gli stessi campioni e lo stesso
missaggio del motore audio (audio_engine.js), più un tocco leggerissimo per ogni dito e, dal punto indicato,
la musica di sottofondo (musica.py) per il finale.

Uso: python3 colonna.py eventi.json uscita.wav     (eventi.json lo scrive registra.js)

Dal motore audio: volume 0,70 (Medio), equilibrio delle voci, correzioni per strumento e per preset,
attacco ~0 e rilascio 0,1 s del campionatore, voci di un accordo sfalsate di 30 ms dal basso in su,
riverbero di 1,8 s al 20%. Le note si ottengono dal campione più vicino, accelerato o rallentato."""
import json, os, re, subprocess, sys, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import musica

SR = 44100
LOCALI = os.path.join(HERE, '..', 'WebVersion', 'assets', 'samples')   # campioni ospitati dall'app
SCARICATI = os.path.join(HERE, 'campioni')                             # gli altri (vedi LEGGIMI.md)
VOLUME = 0.70
BALANCE = [1.0, 0.80, 0.76, 0.74, 0.76, 0.80, 0.90]
BOOST = {'harp': 1.7, 'piano': 1.35, 'guitar-nylon': 1.4, 'bass-electric': 1.2}
PRESET_BOOST = {'Clear Mix': {'clarinet': 1.6}}
SPREAD = 0.03
RELEASE = 0.10
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}

_cache = {}


def campioni(inst):
    """{midi: array} per uno strumento, decodificati con ffmpeg (mono, 44,1 kHz)."""
    if inst in _cache:
        return _cache[inst]
    for base in (LOCALI, SCARICATI):
        d = os.path.join(base, inst)
        if os.path.isdir(d) and any(f.endswith('.mp3') for f in os.listdir(d)):
            break
    else:
        raise SystemExit(f'mancano i campioni di «{inst}»: vedi video/LEGGIMI.md')
    out = {}
    for f in os.listdir(d):
        m = re.fullmatch(r'([A-G])(s?)(\d)\.mp3', f)
        if not m:
            continue
        midi = 12 * (int(m.group(3)) + 1) + NOTE[m.group(1)] + (1 if m.group(2) else 0)
        raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', os.path.join(d, f), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'],
                             capture_output=True, check=True).stdout
        out[midi] = np.frombuffer(raw, dtype='<f4').astype(np.float64)
    _cache[inst] = out
    return out


def nota(inst, freq, dur):
    """Una nota come la suona il campionatore: campione più vicino, intonato, poi rilascio."""
    smp = campioni(inst)
    target = 69 + 12 * np.log2(freq / 440.0)
    src = min(smp, key=lambda k: abs(k - target))
    rate = 2 ** ((target - src) / 12)
    x = smp[src]
    m = int((dur + RELEASE) * SR)
    pos = np.arange(m) * rate
    pos = pos[pos < len(x) - 1]
    y = np.interp(pos, np.arange(len(x)), x)
    env = np.ones(len(y))
    a = int(0.003 * SR)
    env[:a] = np.linspace(0, 1, a)
    h = int(dur * SR)
    if h < len(y):
        t = np.arange(len(y) - h) / SR
        env[h:] = np.exp(-t / (RELEASE / 4.6))                          # esponenziale: -40 dB in 0,1 s
    return y * env


def riverbero(x, seme):
    """Riverbero sintetico: rumore che decade di 60 dB in 1,8 s, 10 ms di ritardo."""
    r = np.random.default_rng(seme)
    L = int(2.2 * SR)
    t = np.arange(L) / SR
    ir = r.standard_normal(L) * np.exp(-6.9 * t / 1.8)
    ir = np.convolve(ir, np.ones(8) / 8, mode='same')
    ir = np.concatenate([np.zeros(int(0.01 * SR)), ir])
    ir /= np.sqrt(np.sum(ir ** 2))
    size = 1 << int(np.ceil(np.log2(len(x) + len(ir))))
    return np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[:len(x)]


def main(evf, wav):
    data = json.load(open(evf))
    n = int((data['durata'] + 0.6) * SR)
    dry = np.zeros(n)
    for s in data['suoni']:
        for i, nt in enumerate(s['notes']):
            g = nt.get('g', 1)
            if g <= 0:
                continue
            inst = s['channels'][nt['v']]
            gain = VOLUME * BALANCE[nt['v']] * BOOST.get(inst, 1) * PRESET_BOOST.get(s.get('preset'), {}).get(inst, 1) * g
            y = nota(inst, nt['f'], s['dur']) * min(1.0, gain)
            i0 = int((s['t'] + (i * SPREAD if s['k'] == 'chord' else 0)) * SR)
            if i0 >= n:
                continue
            seg = y[:n - i0]
            dry[i0:i0 + len(seg)] += seg
    st = np.stack([0.8 * dry + 0.2 * riverbero(dry, 3), 0.8 * dry + 0.2 * riverbero(dry, 9)], axis=1)
    picco = np.max(np.abs(st))
    if picco > 0:
        st *= 0.80 / picco                                               # accordi: picco a circa -2 dB

    # un tocco leggerissimo per ogni dito (non deve sembrare una nota)
    for t, k in data['tocchi']:
        i0, m = int(t * SR), int(0.025 * SR)
        if 0 <= i0 < n - m:
            x = np.arange(m) / SR
            st[i0:i0 + m] += (0.035 * np.sin(2 * np.pi * 2400 * x) * np.exp(-x / 0.006))[:, None]

    # la musica di sottofondo, solo dove non si ascoltano accordi: lì coprirebbe le voci.
    # musica = {da, livello} (fino alla fine) oppure un elenco di tratti [{da, a, livello}]:
    # un'unica musica che entra (0,8 s) e si ritira (0,5 s) a ogni tratto.
    mu = data.get('musica')
    if mu:
        tratti = mu if isinstance(mu, list) else [mu]
        i0 = int(min(t['da'] for t in tratti) * SR)
        bed = musica.make((n - i0) / SR + 0.1)[:n - i0]
        env = np.zeros(len(bed))
        for t in tratti:
            a = int(t['da'] * SR) - i0
            b = min(len(bed), int(t['a'] * SR) - i0) if t.get('a') else len(bed)
            if b <= a:
                continue
            w = np.full(b - a, t.get('livello', 0.22))
            fi, fo = min(b - a, int(0.8 * SR)), (min(b - a, int(0.5 * SR)) if t.get('a') else 0)
            w[:fi] *= np.linspace(0, 1, fi)
            if fo:
                w[-fo:] *= np.linspace(1, 0, fo)
            env[a:b] = np.maximum(env[a:b], w)
        st[i0:i0 + len(bed)] += bed * env[:, None]

    fo = int(0.5 * SR)                                                   # chiusura morbida
    st[-fo:] *= np.linspace(1, 0, fo)[:, None]
    st *= min(1.0, 0.89 / max(1e-9, np.max(np.abs(st))))
    w = wave.open(wav, 'wb')
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(st, -1, 1) * 32767).astype('<i2').tobytes())
    w.close()
    print('colonna sonora:', len(data['suoni']), 'suoni,', len(data['tocchi']), 'tocchi,', round(n / SR, 1), 's')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
