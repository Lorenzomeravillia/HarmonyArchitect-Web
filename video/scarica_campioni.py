"""Scarica in video/campioni/ i campioni che l'app non ospita (li prende da tonejs-instruments su GitHub).

Uso, dalla radice del repository:
    python3 video/scarica_campioni.py                 # quelli dei due video: clarinet, saxophone, contrabass, piano
    python3 video/scarica_campioni.py bassoon cello   # altri strumenti, se un copione li usa

Per clarinetto, sassofono e contrabbasso l'elenco dei file è qui sotto. Per gli altri lo script prova tutte le note
da C1 a B7 e tiene quelle che esistono (circa 80 richieste per strumento).

I campioni sono di Nicholas Brosowsky, licenza CC-BY 3.0: chi pubblica il video deve citarli
(vedi video/LEGGIMI.md). La cartella campioni/ non va nel repository.
"""
import os
import sys
import urllib.error
import urllib.request

BASE = 'https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/master/samples'
HERE = os.path.dirname(os.path.abspath(__file__))
DEST = os.path.join(HERE, 'campioni')
NOTI = {
    'clarinet': 'As3 As4 As5 D3 D4 D5 D6 F3 F4 F5 Fs6',
    'saxophone': 'A4 A5 As3 As4 B3 B4 C4 C5 Cs3 Cs4 Cs5 D3 D4 D5 Ds3 Ds4 Ds5 E3 E4 E5 F3 F4 F5 Fs3 Fs4 Fs5 '
                 'G3 G4 G5 Gs3 Gs4 Gs5',
    'contrabass': 'A2 As1 B3 C2 Cs3 D2 E2 E3 Fs1 Fs2 G1 Gs2 Gs3',
}
TUTTE = [n + str(o) for o in range(1, 8) for n in 'C Cs D Ds E F Fs G Gs A As B'.split()]


def scarica(inst):
    cartella = os.path.join(DEST, inst)
    os.makedirs(cartella, exist_ok=True)
    note = NOTI[inst].split() if inst in NOTI else TUTTE
    presi = 0
    for n in note:
        dove = os.path.join(cartella, n + '.mp3')
        if os.path.exists(dove):
            presi += 1
            continue
        try:
            with urllib.request.urlopen(f'{BASE}/{inst}/{n}.mp3') as r:
                dati = r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404 and inst not in NOTI:
                continue                                   # nota che questo strumento non ha
            raise
        with open(dove, 'wb') as f:
            f.write(dati)
        presi += 1
    print(f'{inst}: {presi} campioni in {cartella}')


if __name__ == '__main__':
    for inst in (sys.argv[1:] or list(NOTI) + ['piano']):
        scarica(inst)
