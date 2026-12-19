"""Controlla che ogni scritta del video resti sullo schermo abbastanza per leggerla.

Uso: python3 video/leggibilita.py video/out-generale/eventi.json

Regola (prudente, dalle guide sul testo nei video brevi): ogni scritta resta almeno 1,5 s e almeno il tempo
per leggerla due volte a 3 parole al secondo. Si contano le parole di titolo e sottotitolo insieme, perché
compaiono insieme. Chi guarda intanto segue anche le immagini: per questo la regola è più lenta dei
sottotitoli dei film.
"""
import json
import re
import sys

PAROLE_AL_SECONDO = 3.0
MINIMO = 1.5


def parole(testo):
    return len([w for w in re.split(r'[\s/·→]+', testo.replace('*', '')) if re.search(r'\w', w)])


def main(evf):
    e = json.load(open(evf))
    fine = e['durata']
    righe = []
    for tipo in ('titolo', 'pillola', 'finale'):
        voci = [(t, x) for t, k, x in e.get('testi', []) if k == tipo]
        for i, (t, x) in enumerate(voci):
            if not x:
                continue
            t1 = voci[i + 1][0] if i + 1 < len(voci) else fine
            if tipo == 'titolo':
                # un titolo resta anche durante il finale; finisce al titolo dopo o alla fine del video
                t1 = next((tt for tt, xx in voci[i + 1:]), fine)
            righe.append((t, min(t1, fine), tipo, x))
    righe.sort()
    male = 0
    print(f'{"da":>6} {"per":>5} {"serve":>5}  {"":2} scritta')
    for t0, t1, tipo, x in righe:
        dur, n = t1 - t0, parole(x)
        serve = max(MINIMO, 2 * n / PAROLE_AL_SECONDO)
        ok = dur >= serve - 0.05
        male += not ok
        print(f'{t0:6.1f} {dur:5.1f} {serve:5.1f}  {"ok" if ok else "NO"} [{tipo}] {x.replace("*", "")}  ({n} parole)')
    print(f'\n{len(righe)} scritte, {male} troppo veloci')
    return male


if __name__ == '__main__':
    sys.exit(1 if main(sys.argv[1]) else 0)
