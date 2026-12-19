# Video di presentazione (Reel per Instagram)

Questa cartella produce video verticali (1080×1920, 30 fotogrammi al secondo, H.264 + AAC) girati con
l'app vera. I video **non** stanno nel repository: si rigenerano con un comando.

| Copione | Video | Cosa racconta |
|---|---|---|
| `copione.js` | `out/clearvoicing-reel.mp4` (30 s) | una funzione: la sfida «quale voce si muove?» |
| `copione-generale.js` | `out-generale/clearvoicing-presentazione.mp4` (34 s) | l'app in generale: il bisogno, poi il metodo |

## Rifarlo

Dalla radice del repository:

```
python3 video/scarica_campioni.py      # solo la prima volta: i campioni che l'app non ospita
node video/registra.js                                                   # il Reel della sfida
node video/registra.js video/copione-generale.js video/out-generale      # la presentazione generale
python3 video/leggibilita.py video/out-generale/eventi.json             # ogni scritta si legge in tempo?
```

Il risultato è nella cartella indicata (di solito `video/out/`):

| File | Cosa è |
|---|---|
| `clearvoicing-reel.mp4` | il video |
| `copertina.jpg` | la copertina (il fotogramma scelto nel copione con `copertina`, se no il primo) |
| `eventi.json` | istante di ogni tocco e di ogni suono (serve a controllare la sincronia) |
| `colonna.wav` | l'audio prima della compressione |
| `errore.png` | solo se qualcosa va storto: com'era lo schermo in quel momento |

Servono Node con Playwright e Chromium, `ffmpeg` e Python 3 con `numpy`.

## Come funziona

- `palco.html` è il fondale del Reel: titoli, pillola, finestra con l'app ingrandita, dito, conto alla
  rovescia e finale.
- `grafiche.js` disegna le scene che non sono schermate dell'app: le voci di un accordo come linee
  colorate (prima fuse in una fascia bianca, poi separate), le schede con icone disegnate, la scala dei
  livelli e il logo grande. Il copione può far suonare queste scene con `h.suona()` (pianoforte, con gli
  stessi campioni dell'app).
- `registra.js` apre l'app vera (`WebVersion/`) dentro la finestra e segue il copione. Al posto del motore
  audio mette un motore finto che non suona, ma annota istante, note e strumenti di ogni accordo.
  Fissa anche il caso (seme), così le domande sono sempre le stesse.
- `colonna.py` ricostruisce l'audio con gli **stessi campioni** e lo stesso missaggio dell'app: volumi per
  voce e per strumento, voci sfalsate di 30 ms, riverbero. Poi lo allinea al video con un lampo verde
  registrato prima dell'inizio, che resta fuori dal video finale.
- `musica.py` compone la musica di sottofondo (nessun diritto di terzi). Suona solo dove non ci sono
  accordi da ascoltare: sotto gli accordi coprirebbe proprio le voci da riconoscere. Il copione indica i
  tratti in cui entra ed esce.
- `copione.js` e `copione-generale.js` sono i copioni: scene, testi, tocchi, suoni e tempi. Per cambiare
  un video si cambia il suo copione.

## Il copione della sfida (`copione.js`)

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

## Il copione della presentazione generale (`copione-generale.js`)

Segue lo schema classico della pubblicità: prima il bisogno di chi guarda, poi il prodotto. Chi guarda è
il protagonista; l'app è la guida che gli dà un metodo. Un titolo per scena, senza sottotitoli: i
dettagli stanno nella didascalia del post (`didascalia.txt`).

| Tempo | Titolo | Cosa si vede e si sente |
|---|---|---|
| 0–3 s | «Quante note *senti*?» | tre accordi al pianoforte, disegnati come un'unica fascia bianca |
| 3–5 s | «Sono *quattro*» | la fascia si apre in quattro linee colorate mentre le quattro note entrano dal basso in su |
| 5–9 s | «Senti *la più alta*» | resta accesa solo la voce in alto |
| 9–14 s | «Immagina di sentirle *tutte*» | ogni voce suona da sola, con un punto che la percorre |
| 14–17 s | «Ogni voce, *chiara*» | tutte le voci insieme, accese |
| 17–20 s | «L'orecchio *si allena*» | il logo |
| 20–26 s | «Quale voce *si muove*?» | l'app vera: START, i due accordi, la risposta giusta, le note |
| 26–30 s | «Da *2 a 5* voci» | la scala dei livelli |
| 30–34 s | «Senti *ogni voce*» | logo e «Link in bio» |

L'esempio musicale è un II–V–I in Do a quattro voci (Rem7 → Sol7 → Domaj7): le voci interne si muovono
di mezzo tono, proprio il movimento che di solito sfugge.

## Leggibilità

`leggibilita.py` legge `eventi.json` e controlla ogni scritta: deve restare almeno 1,5 s e almeno il tempo
per leggerla due volte a 3 parole al secondo (titolo e sottotitolo contano insieme). La regola è più
lenta dei sottotitoli dei film perché intanto si guardano le immagini. Misure al 19/12/2026:

| Video | Scritte troppo veloci |
|---|---|
| presentazione generale, prima versione (37 s) | 14 su 17 |
| presentazione generale, versione attuale (34 s) | 0 su 10 |
| Reel della sfida (`copione.js`) | 9 su 12 |

## Regole per Instagram usate qui

- I primi 3 secondi decidono se chi scorre si ferma: il testo grande c'è dal primo fotogramma e il
  suono parte entro il primo secondo.
- Un cambio d'inquadratura ogni 2-3 secondi.
- Le scritte spiegano tutto anche a volume spento.
- Zone sicure: niente di importante nel 14% in alto, sotto i 1250 px circa (lì vanno didascalia e
  pulsanti di Instagram) e oltre 930 px a destra (lì ci sono i pulsanti Mi piace, Commenta, Condividi).

## Licenze, da rispettare se il video si pubblica davvero

I campioni di clarinetto, sassofono, contrabbasso e pianoforte (e quelli che l'app scarica da
`nbrosowsky.github.io/tonejs-instruments`) sono di **Nicholas Brosowsky, licenza CC-BY 3.0**. Pubblicando
il video va aggiunta una riga nella didascalia, per esempio: «Campioni strumentali: tonejs-instruments di
Nicholas Brosowsky (CC-BY 3.0)».

La musica di sottofondo è composta da `musica.py`: non ha diritti di terzi.
