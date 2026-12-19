"""Musica di sottofondo "da spa", composta qui (nessun diritto d'autore di terzi).
Accordi lunghi e morbidi (fa maggiore, tonalità luminosa e calma), basso tenue, campanelle pentatoniche rade,
un riverbero ampio e un filtro che toglie gli acuti duri. Restituisce un array stereo (n, 2) in [-1, 1].
Uso diretto: python3 musica.py 40 prova.wav"""
import numpy as np

SR = 44100
N = lambda name: 440.0 * 2 ** ((name - 69) / 12)   # nota MIDI → frequenza

# progressione lenta: Fa maj9, Re m9, Si♭ maj7, Do add9 (in note MIDI)
CHORDS = [[53, 57, 60, 64, 67], [50, 53, 57, 60, 64], [46, 50, 53, 57, 60], [48, 55, 62, 64, 67]]
PENTA = [65, 67, 69, 72, 74, 77, 79, 81]            # fa pentatonico, ottava alta, per le campanelle


def _env(m, att, rel):
    e = np.ones(m)
    a, r = int(att * SR), int(rel * SR)
    a, r = min(a, m // 2), min(r, m // 2)
    e[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    e[m - r:] = np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    return e


def make(dur, seed=7):
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    rng = np.random.default_rng(seed)
    # accordi: ognuno dura 5,2 s e si sovrappone al successivo per 1,8 s
    step, length = 5.2, 7.0
    k = 0
    while k * step < dur:
        ch = CHORDS[k % len(CHORDS)]
        i0 = int(k * step * SR)
        m = min(int(length * SR), n - i0)
        if m <= 0:
            break
        tt = t[:m]
        env = _env(m, 2.2, 2.6)
        seg = np.zeros(m)
        for j, note in enumerate(ch):
            f = N(note)
            for d, ph in ((-0.0019, 0.3), (0.0, 1.1), (0.0023, 2.0)):        # tre voci leggermente scordate: calore
                seg += np.sin(2 * np.pi * f * (1 + d) * tt + ph + j)
            seg += 0.16 * np.sin(2 * np.pi * 2 * f * tt + j)                  # un filo di seconda armonica
        seg *= 0.055 * (1 + 0.07 * np.sin(2 * np.pi * 0.13 * tt + k))        # lento respiro di volume
        bass = 0.11 * np.sin(2 * np.pi * N(ch[0] - 12) * tt)
        out[i0:i0 + m] += (seg + bass) * env
        k += 1
    # campanelle rade (una ogni 1,7–3,4 s), timbro di campana: parziale a 2,76×
    tb = 1.4
    while tb < dur - 3:
        f = N(int(rng.choice(PENTA)))
        i0 = int(tb * SR)
        m = min(int(3.2 * SR), n - i0)
        tt = t[:m]
        bell = (np.sin(2 * np.pi * f * tt) * np.exp(-tt / 1.3) + 0.25 * np.sin(2 * np.pi * 2.76 * f * tt) * np.exp(-tt / 0.45))
        bell *= np.minimum(1, tt / 0.004) * (0.05 + 0.03 * rng.random())
        out[i0:i0 + m] += bell
        tb += 1.7 + 1.7 * rng.random()

    # riverbero ampio: risposta all'impulso sintetica (rumore che si spegne in ~3 s), diversa a sinistra e a destra
    def reverb(x, s):
        r = np.random.default_rng(s)
        L = int(3.0 * SR)
        ir = r.standard_normal(L) * np.exp(-np.arange(L) / SR / 0.85)
        ir = np.convolve(ir, np.ones(24) / 24, mode='same')                   # più scuro, meno sibilante
        ir[0] = 0
        ir /= np.sqrt(np.sum(ir ** 2))
        size = 1 << int(np.ceil(np.log2(len(x) + L)))
        y = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[:len(x)]
        return 0.62 * x + 0.55 * y

    st = np.stack([reverb(out, 11), reverb(out, 23)], axis=1)
    # morbidezza: attenua tutto sopra i 2,5 kHz
    spec = np.fft.rfft(st, axis=0)
    fr = np.fft.rfftfreq(st.shape[0], 1 / SR)
    spec *= (1 / (1 + (fr / 2500.0) ** 2))[:, None]
    st = np.fft.irfft(spec, st.shape[0], axis=0)
    # dissolvenze
    fi, fo = int(2.0 * SR), int(3.0 * SR)
    st[:fi] *= np.linspace(0, 1, fi)[:, None] ** 2
    st[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5
    return st / max(1e-9, np.max(np.abs(st)))


if __name__ == '__main__':
    import sys, wave
    dur = float(sys.argv[1]) if len(sys.argv) > 1 else 40
    st = make(dur)
    w = wave.open(sys.argv[2] if len(sys.argv) > 2 else 'musica.wav', 'wb')
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(st * 0.9, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
