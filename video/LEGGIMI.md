# Video di presentazione (Reel di prova per Instagram)

Questa cartella produce un video verticale di circa 30 secondi (1080×1920, 30 fotogrammi al secondo,
H.264 + AAC) girato con l'app vera. Il video **non** sta nel repository: si rigenera con un comando.

## Rifarlo

Dalla radice del repository:

```
python3 video/scarica_campioni.py      # solo la prima volta: i campioni che l'app non ospita
node video/registra.js                 # oppure: node video/registra.js video/copione.js video/out
```

Il risultato è in `video/out/`:

| File | Cosa è |
|---|---|
| `clearvoicing-reel.mp4` | il video |
| `copertina.jpg` | il primo fotogramma, da usare come copertina |
| `eventi.json` | istante di ogni tocco e di ogni suono (serve a controllare la sincronia) |
| `colonna.wav` | l'audio prima della compressione |
| `errore.png` | solo se qualcosa va storto: com'era lo schermo in quel momento |

Servono Node con Playwright e Chromium, `ffmpeg` e Python 3 con `numpy`.

## Come funziona

- `palco.html` è il fondale del Reel: titoli, pillola, finestra con l'app ingrandita, dito, conto alla
  rovescia e finale.
- `registra.js` apre l'app vera (`WebVersion/`) dentro la finestra e segue il copione. Al posto del motore
  audio mette un motore finto che non suona, ma annota istante, note e strumenti di ogni accordo.
  Fissa anche il caso (seme), così le domande sono sempre le stesse.
- `colonna.py` ricostruisce l'audio con gli **stessi campioni** e lo stesso missaggio dell'app: volumi per
  voce e per strumento, voci sfalsate di 30 ms, riverbero. Poi lo allinea al video con un lampo verde
  registrato prima dell'inizio, che resta fuori dal video finale.
- `musica.py` compone la musica di sottofondo (nessun diritto di terzi). Entra solo nel finale: sotto gli
  accordi coprirebbe proprio le voci da riconoscere.
- `copione.js` è il copione: scene, testi, tocchi e tempi. Per cambiare il video si cambia questo file.

## Il copione attuale

| Tempo | Scena | Perché |
|---|---|---|
| 0–5 s | **Aggancio**: «Quale voce *si muove*?», accordi da 0,6 s, conto alla rovescia 3-2-1 | sfida d'ascolto subito, risposta rimandata: chi guarda resta per saperla |
| 5–10 s | Risposta: «Era la voce di mezzo», poi Replay con le note in vista | si chiude il cerchio e non c'è silenzio |
| 10–13 s | Solo: «Non l'hai sentita? Isolala» | la funzione che aiuta davvero |
| 13–17 s | Percorso: «Si parte da due note» | la progressione 2 → 5 note |
| 17–26 s | Scala dei timbri: Uguali (clarinetti), poi Chitarra | il cuore didattico: il timbro non aiuta più |
| 26–30 s | Finale: logo, tre schede, «Provala: link in bio» | invito all'azione |

Il seme 16 fa uscire come prima domanda Sol minore → Sol maggiore: si muove la voce di mezzo (il
sassofono, Si♭ → Si). Se l'app cambia il modo di scegliere le domande, il seme va ricercato.

## Regole per Instagram usate qui

- I primi 3 secondi decidono se chi scorre si ferma: il testo grande c'è dal primo fotogramma e il
  suono parte entro il primo secondo.
- Un cambio d'inquadratura ogni 2-3 secondi.
- Le scritte spiegano tutto anche a volume spento.
- Zone sicure: niente di importante nel 14% in alto, sotto i 1250 px circa (lì vanno didascalia e
  pulsanti di Instagram) e oltre 930 px a destra (lì ci sono i pulsanti Mi piace, Commenta, Condividi).

## Licenze, da rispettare se il video si pubblica davvero

I campioni di clarinetto, sassofono e contrabbasso (e quelli che l'app scarica da
`nbrosowsky.github.io/tonejs-instruments`) sono di **Nicholas Brosowsky, licenza CC-BY 3.0**. Pubblicando
il video va aggiunta una riga nella didascalia, per esempio: «Campioni strumentali: tonejs-instruments di
Nicholas Brosowsky (CC-BY 3.0)».

La musica del finale è composta da `musica.py`: non ha diritti di terzi.
