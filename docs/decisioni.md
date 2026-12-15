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

## 2026-12-15 · Sirena 3.0: le bozze diventano l'app vera

- **Decisione:** dopo aver provato le bozze su iPhone, Lorenzo ha chiesto di completare l'app e pubblicarla su `main`
  («nel complesso mi piace così com'è»). Le tre schermate iniziali delle bozze non sono più alternative: sono le tre
  sezioni di un solo menu, **Sessione**, **Percorso**, **Palestra**. La scheda «Domande» delle bozze sparisce.
- **Motivo:** tutte e tre servono a momenti diversi (che cosa faccio oggi; dove sono arrivato; voglio un esercizio
  preciso) e tenerle insieme evita di mantenere due versioni.
- **Che cosa è entrato** (tappe 3, 4, 5 e 6 del piano): riscontro nota per nota e «Rifai il tratto»; tratti al buio
  con la mappa subito dopo; menu in tre sezioni, avvio senza calibrazione quando la casa è nota, etichetta
  «Ascolta / Tocca a te»; sessione di oggi e pagina dei progressi con il testo per l'insegnante.
- **Che cosa è rimasto fuori:** ingrandimento automatico della vista; brani via link e altri brani pronti (tappa 7);
  dati al sicuro e uso senza rete (tappa 8).
- **Superati:** il ramo di prova `bozze-sirena` e la pagina privata delle bozze. Il ramo si può cancellare.
- **La farebbe rivedere:** se a casa gli studenti aprono sempre e solo la Palestra, la Sessione va ripensata o tolta.

## 2026-12-15 · Sirena: al buio si vede dove sei, non come stai andando

- **Decisione:** nei tratti al buio la cometa e la scia spariscono, ma restano una linea «adesso» e, in basso, una
  striscia con una casella per nota e un cursore che avanza. Il cursore è dorato quando la voce viene sentita e la
  scritta dice «nota 2 di 3 · ti sento» oppure «non ti sento».
- **Motivo:** richiesta di Lorenzo dopo la prova delle bozze: al buio non si capiva a che punto del tratto si era.
  La striscia dice il tempo, non l'altezza: l'intonazione resta da trovare a orecchio, che è lo scopo del buio.
- **Scartate:** mostrare al buio la cometa sbiadita (toglie senso all'esercizio); nessuna indicazione (ci si perde).
- **La farebbe rivedere:** studenti che guardano solo la striscia e smettono di ascoltare.

## 2026-12-15 · Sirena: come si misura una nota

- **Decisione:** per ogni nota del tratto il valore è la **mediana** delle letture «a regime»: da 0,3 secondi dopo
  l'inizio della nota a 0,06 secondi prima della fine, con almeno 5 letture; sotto le 5 la nota resta senza misura
  («Non ho sentito: mi»). Nessun riporto d'ottava verso la nota attesa: si misura quello che la cometa mostra.
- **Motivo:** nelle bozze i numeri erano finti e uguali a ogni prova («calante di 34 cents» qualunque cosa si
  cantasse): sembrava un errore di misura. Ora la misura è vera ed è controllata dalle prove: una voce sintetica
  cantata a −34, −8 e +27 cents viene riportata a quei valori entro 5 cents; con voci gravi, acute, ruvide e con
  eco lo scarto dalla nota davvero cantata resta entro 10 cents. Nel browser, con un microfono finto 34 cents
  sotto, la scheda dice «calante di 3x cents»; con una voce intonata dice «dentro la tolleranza».
- **Scartate:** la media (un attacco dal basso la sposta); misurare tutta la nota compreso l'attacco (premia chi
  arriva subito, ma qui interessa dove ci si ferma); riportare la voce all'ottava della nota attesa (nasconderebbe
  un errore d'ottava vero).
- **Limite noto:** con un vibrato molto ampio la mediana sta al centro del vibrato, ma la percentuale «nella scia»
  scende, perché le punte escono dalla tolleranza.
- **La farebbe rivedere:** misure che su un iPhone vero non tornano con quello che sente l'insegnante.

## 2026-12-15 · Sirena: percorso, sessione, casa

- **Decisione, percorso:** dieci tappe; una tappa apre la successiva con il 60% nella scia. Una tappa chiusa si può
  aprire lo stesso («Aprila lo stesso»): nessuno resta bloccato.
- **Decisione, sessione:** tre passi, pochi minuti. Riscaldamento (Onde e Sirena a giorni alterni, in Allenati),
  Precisione (tratti: sulla nota più debole delle ultime partite, se c'è; altrimenti tre disegni del livello),
  Brano (l'ultimo cantato, o Bella ciao).
- **Decisione, casa:** la nota di casa si canta la prima volta e resta; si cambia da «Casa: Sol3 · cambia» nella
  Sessione o dalle impostazioni. Prima la calibrazione partiva a ogni esercizio.
- **Decisione, fine tratto:** il pulsante principale è «Rifai il tratto N» solo se quel tratto è sotto il 60%;
  altrimenti è l'avanti (prossimo passo o prossima tappa).
- **Motivo:** meno tocchi per cominciare (dal menu a cantare: un tocco), e una proposta pronta per chi non sa che
  cosa fare oggi.
- **Scartate:** soglia più alta (80%) per le tappe: scoraggia chi comincia; tappe chiuse a chiave davvero.
- **La farebbe rivedere:** tappe superate troppo in fretta da chi non è pronto, o al contrario studenti fermi a lungo.
