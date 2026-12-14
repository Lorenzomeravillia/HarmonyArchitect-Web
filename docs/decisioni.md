# Decisioni: app di intonazione (Sirena, Rullo, Canta con Lu)

Ogni decisione ha: cosa si è deciso, perché, cosa è stato scartato, cosa la farebbe rivedere.
Le decisioni dell'app principale ClearVoicing stanno in `WebVersion/AI_MEMORY.md`.

## 2026-12-14 · Sirena: per chi progettiamo prima di tutto

- **Decisione:** lo studente da solo a casa, fra una lezione e l'altra.
- **Motivo:** in lezione l'insegnante compensa quello che l'app non dice; a casa non lo fa nessuno.
- **Scartate:** la lezione con l'insegnante accanto; tutti e due allo stesso modo.
- **La farebbe rivedere:** scoprire che l'uso reale è soprattutto in lezione.

## 2026-12-14 · Sirena: piano delle tappe

- **Decisione:** si procede in quest'ordine.
  1. Bozze da provare: schermata iniziale, fine partita, tratto al buio.
  2. Prove automatiche nel repository (`node apps/tests/run.js`).
  3. Riscontro per nota e "rifai il tratto".
  4. Tratti al buio: la cometa sparisce e il riscontro arriva dopo.
  5. Menu corto, avvio senza calibrazione, segnale "Ascolta / Tocca a te", ingrandimento automatico.
  6. Sessione di oggi e pagina dei progressi.
  7. Canzoniere: brani via link, più brani pronti.
  8. Dati al sicuro e uso senza rete.
- **Motivo:** il tratto al buio è stato alzato di priorità da Lorenzo. Viene subito dopo il riscontro per nota
  perché usa la stessa mappa del tratto: al buio il riscontro si vede solo dopo.
- **Scartate:** tratti al buio come sesta tappa.
- **La farebbe rivedere:** l'esito delle bozze (quale schermata iniziale, quale versione del buio).

## 2026-12-14 · Sirena: bozze della tappa 1

- Pagina privata da provare: https://claude.ai/artifact/NTbmRnW4N8tZ1VrgV6LFvu (su iPhone gli artefatti non si aprono).
- Per l'iPhone la stessa pagina sta sul ramo di prova `bozze-sirena`, all'indirizzo `/bozze` dell'anteprima di Vercel.
  Le anteprime sono protette dall'accesso a Vercel: si aprono con un link di condivisione che dura 23 ore e va rigenerato.
  Il ramo è usa e getta e non va unito a `main`.
- Tre idee di schermata iniziale: **Sessione** (l'app propone 8 minuti in 3 passi), **Percorso** (tappe a stelle
  che si aprono una dopo l'altra), **Palestra** (elenco compatto, un tocco per partire).
- Partita finta con due versioni del buio: sparisce solo la cometa; sparisce anche il percorso.
- Fine partita con una frase su cosa migliorare, mappa della partita oppure barre per nota, e "Rifai il tratto".
- **In attesa:** le risposte di Lorenzo alle domande finali della pagina.

## 2026-12-14 · Prove automatiche nel repository (tappa 2, fatta)

- **Decisione:** le prove stanno in `apps/tests/` e si lanciano con `node apps/tests/run.js` prima di ogni rilascio
  che tocca `apps/`.
- **Motivo:** il banco con le voci sintetiche, che aveva trovato i due errori del rilevatore, viveva solo nello
  spazio di lavoro di una sessione ed è andato perso quando quello spazio è stato sostituito.
- **Cosa coprono:** rilevamento della nota (voci pulite, voce ruvida, salti brevi all'ottava sopra, salti d'ottava
  veri, fondamentale debole come limite noto, rumore e ronzio), lettura di ABC e MIDI, elenco delle versioni,
  sintassi e riferimenti delle pagine; nel browser, le tre app con un microfono finto.
- **Verificato:** rimettendo nel codice ciascuno dei due errori storici, le prove falliscono.
- **Scartate:** tenere le prove fuori dal repository; dipendere da librerie di test.
- **La farebbe rivedere:** prove che superano il minuto, o un ambiente senza Playwright dove serva la parte nel browser.
