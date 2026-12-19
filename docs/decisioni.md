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

## 2026-12-17 · Canta con Lu per ragazzi di 11 anni: la prova della settimana

- **Decisione, uso:** l'app per i ragazzi di 11-12 anni si usa **in lezione, con Lorenzo accanto**.
- **Motivo:** per i bambini piccoli non c'è mercato di lezioni; per gli undicenni sì, e in lezione l'insegnante
  spiega quello che l'app non dice.
- **Scartate:** il ragazzo da solo a casa; i due casi allo stesso modo.
- **La farebbe rivedere:** ragazzi o genitori che chiedono di usarla a casa fra una lezione e l'altra.

- **Decisione, compito dell'app:** una **prova breve, sempre uguale**, a ogni lezione: 8 frasi di 3 note
  (24 note), circa un minuto e un quarto, con un numero da 0 a 100 che si confronta settimana dopo settimana.
  Si parte dal codice di Sirena (misura, casa) e dal codice audio comune.
- **Motivo:** a 11 anni conta vedere i propri progressi con un numero; all'insegnante serve una misura
  ripetibile, non un gioco nuovo ogni volta.
- **Scartate:** il gioco a tappe di Canta con Lu ritoccato per i più grandi; esercizi diversi a ogni lezione.
- **La farebbe rivedere:** ragazzi che si annoiano a rifare la stessa prova, o numeri che non seguono quello che
  sente l'insegnante.

- **Decisione, Prova 1 ferma:** dopo la prova di Lorenzo sull'iPhone le 8 frasi si congelano come «Prova 1».
  Gli esercizi nuovi vanno altrove; se un giorno la prova cambia, diventa «Prova 2» e i numeri non si mescolano.
- **Motivo:** se la prova cambia, il numero della settimana non è più confrontabile con quello di prima.
- **Scartate:** ritoccare le frasi strada facendo.
- **La farebbe rivedere:** una frase che si rivela sbagliata o ingiusta nelle prime lezioni (si cambia subito,
  prima che ci siano storici da proteggere).

- **Decisione, al buio e con la guida:** il numero viene **solo dalla prova al buio** (la voce non si vede mentre
  si canta). La versione **con la guida** (la voce si vede e si corregge) è un esercizio che si fa dopo, sulle
  due frasi andate peggio, e **non conta** nel punteggio né resta nello storico.
- **Motivo:** con la guida i punteggi salgono di molto (nelle prove simulate da circa 74 a oltre 90), quindi
  misurerebbero quanto si sa correggere guardando, non quanto si è intonati.
- **Scartate:** scegliere la versione a ogni prova; contare anche l'esercizio con la guida.
- **La farebbe rivedere:** ragazzi che senza un numero ignorano l'esercizio con la guida.

- **Decisione, confronto:** il numero di oggi si confronta con la **media delle ultime 3 prove**, non con l'ultima;
  dalla quarta prova compare anche l'andamento (media delle ultime 3 contro le precedenti: in salita, stabile o in
  discesa, con una soglia di 5 punti).
- **Motivo:** nelle prove simulate lo stesso ragazzo varia di circa 4-5 punti da una volta all'altra per puro caso;
  un confronto con la sola prova precedente farebbe sembrare un peggioramento quello che è rumore.
- **Scartate:** il confronto con l'ultima prova; il record come unico riferimento.
- **La farebbe rivedere:** misure vere su iPhone con oscillazioni molto diverse da 5 punti.

- **Regole del punteggio (bozza):** una nota vale 100 entro 15 cents dalla nota giusta e scende in linea retta
  fino a 0 a 100 cents; una nota non sentita vale 0. La voce si riporta all'ottava della nota attesa (voci che
  cambiano). Il totale è la media delle 24 note; una nota è «presa» entro 50 cents. La misura di ogni nota è
  quella di Sirena: mediana delle letture a regime. La nota di casa si trova come in Canta con Lu e Sirena; il
  «do» della prova sta 3 semitoni sotto la casa.

## 2026-12-17 · Ramo di prova `bozza-prova-lezione`

- La bozza sta all'indirizzo `/prova` dell'anteprima di Vercel del ramo `bozza-prova-lezione`, per provarla su
  iPhone con il microfono vero. Usa `apps/shared/voce.js`. Pagina privata della stessa bozza (senza microfono):
  https://claude.ai/artifact/RCvt83vE2t1aS5nmaihWv1
- Il ramo è usa e getta e non va unito a `main`.
- **In attesa:** la prova di Lorenzo su iPhone e le risposte alle domande della pagina.

## 2026-12-17 · Prova della settimana: risposte di Lorenzo alla bozza 2

- **Confermato:** l'esercizio con la guida si fa **sempre** dopo la prova (ora è il pulsante principale del
  risultato); la durata, un minuto e mezzo circa, è giusta; il punteggio da 0 a 100 funziona; in lezione si usa
  l'**iPhone**; ai genitori il risultato si **dice a voce**, quindi non serve un resoconto da mandare.

- **Decisione, note di esempio:** **suonate come un pianoforte**, al posto della voce che canta «la».
  Il pianoforte è sintetico, senza registrazioni. Gli armonici sono esatti, non stirati come nelle corde vere,
  perché un riferimento che cala o cresce falserebbe la prova. Il volume è pari a quello della voce di prima.
- **Motivo:** è il suono che Lorenzo usa in lezione.
- **Da sapere:** il suono fa parte della prova congelata. Se si cambia dopo, i numeri prima e dopo non si
  confrontano più.
- **Scartate:** la voce su «la»; la voce con do re mi.
- **La farebbe rivedere:** un suono che sull'altoparlante dell'iPhone non convince, o ragazzi che intonano molto
  peggio sul pianoforte che sulla voce.

- **Decisione, nota di casa:** si canta **una nota comoda all'inizio di ogni prova** (2-3 secondi), e la prova si
  mette attorno a quella. La casa di ogni prova resta nello storico: se scende di 2,5 semitoni o più rispetto alla
  media delle ultime prove, il dettaglio per l'insegnante lo segnala come possibile muta della voce.
- **Motivo:** nella bozza 2 la prova partiva da una casa salvata e per Lorenzo le note alte erano difficili da
  raggiungere; fra gli 11 e i 14 anni la voce cambia anche da un mese all'altro. La difficoltà resta la stessa,
  perché le frasi sono fatte di intervalli attorno alla casa.
- **Scartate:** la casa salvata con un pulsante «rimisura»; la casa scelta a mano dall'insegnante.
- **La farebbe rivedere:** ragazzi che scelgono ogni volta una nota diversa e scomoda, o la nota comoda che
  rallenta la lezione.

- **Decisione, due livelli:** ogni livello è una prova fissa di 8 frasi di 3 note, con il suo storico.
  - Il **livello 1** usa solo passi e terze, senza quarte né quinte: Passi in su, Passi in giù, Il mezzo tono,
    Scendi da sol, Sol e mi, Salti in su, Salti in giù, La terza sotto.
  - Il **livello 2** è la prova della bozza 2.
  - Le frasi in comune sono 5 su 8.
  - Si parte dal livello 1. Quando la media delle ultime 3 prove del livello 1 arriva a 80, l'app **propone** il
    livello 2 e **decide l'insegnante**. Il livello si cambia anche a mano dalla pagina dell'allievo.
- **Motivo:** per Lorenzo la prova va bene per un livello medio, ma per un principiante quarta e quinta sono
  difficili. Con una prova sola, i principianti avrebbero numeri bassi e scoraggianti, oppure quelli bravi
  arriverebbero subito al massimo.
- **Scartate:**
  - una prova unica più facile per tutti;
  - una prova unica difficile;
  - il passaggio di livello automatico;
  - mescolare i numeri dei due livelli nello stesso grafico.
- **La farebbe rivedere:** un livello 1 ancora troppo difficile per chi comincia, o la soglia di 80 raggiunta
  troppo presto o mai.
- **Precisazione alla decisione «Prova 1 ferma»:** dopo la prova di Lorenzo si congelano **tutti e due i
  livelli**, con il suono di pianoforte.

- **In attesa:** la prova di Lorenzo sulla bozza 3 (pianoforte sull'iPhone, livello 1, nota comoda a ogni prova) e
  la scelta di dove tenere lo storico degli allievi.

## 2026-12-17 · Prova della settimana: risposte di Lorenzo alla bozza 3

- **Confermato:** il suono di pianoforte; la nota comoda all'inizio di ogni prova; il livello 2 proposto dall'app
  da 80 di media e deciso dall'insegnante.

- **Decisione, livello 1 più facile:** **nessuna frase va oltre la terza**, né con un salto né in tutto.
  - Tolte «Salti in su» e «Salti in giù»: ogni salto è una terza, ma do-mi-sol copre una quinta.
  - Tolte anche «Scendi da sol» e «Sol e mi», che portavano la voce più in alto.
  - Nuove: «Su e giù» (do re do), «Giù e su» (mi re mi), «Terza in su» (do mi re) e «Terza in giù» (mi do re).
  - Restano: Passi in su, Passi in giù, Il mezzo tono, La terza sotto.
  - Il livello 1 sta tutto fra 4 semitoni sotto e 4 sopra la nota comoda; il livello 2 resta fra 6 sotto e 6 sopra.
- **Motivo:** per Lorenzo il livello 1 era «ancora troppo difficile» e andavano tolti gli «intervalli sopra la
  terza». Nessun singolo intervallo superava la terza: andare oltre la terza era l'ampiezza di do-mi-sol. Con la
  stessa voce finta, il nuovo livello 1 dà circa 10 punti più del livello 2 (prima circa 5).
- **Scartate:** togliere anche le terze (solo passi), che resta possibile se Lorenzo intendeva questo; un terzo
  livello di mezzo, chiesto a Lorenzo nelle domande della bozza 4.
- **La farebbe rivedere:** principianti veri ancora in difficoltà sulle terze, o un salto troppo grande fra
  livello 1 e livello 2.

- **Decisione, storico degli allievi:** resta **sull'iPhone**, nella memoria della pagina. La **copia di sicurezza**
  è un file salvato in File, su iCloud Drive: «Salva copia» apre il foglio di condivisione e si sceglie
  «Salva in File».
  - Si ripristina scegliendo il file, con «Annulla» per 6 secondi.
  - Un file rovinato non tocca i dati.
  - Da una copia si tiene solo ciò che ha senso, e i nomi restano testo.
  - L'elenco ricorda la copia quando l'ultima ha più di 7 giorni.
- **Motivo:** scelta di Lorenzo. Nessun account e nessun server, e i dati dei ragazzi, che sono minori, non
  escono dai dispositivi di Lorenzo, a parte il suo iCloud.
- **Scartate:**
  - solo iPhone senza copia: un telefono perso o la memoria cancellata da Safari fanno perdere tutto;
  - una copia automatica in rete: serve un server, e i dati dei minori andrebbero fuori.
- **Limite noto:** Safari può cancellare la memoria di un sito che non si apre per 7 giorni di uso del telefono.
  Le app aggiunte alla schermata Home ne sono escluse. Per l'uso vero l'app va aggiunta alla schermata Home,
  all'indirizzo pubblico: sulle anteprime protette non si può.
- **La farebbe rivedere:** copie dimenticate per settimane; più insegnanti o più dispositivi.

- **Anteprime:** ogni indirizzo di anteprima ha la sua memoria. I dati di una bozza si portano alla successiva con
  la copia di sicurezza.
- **Provato da Lorenzo sull'iPhone (17 dicembre):** «Salva copia» e «Ripristina» funzionano.
  Il bordo dell'avviso nascosto restava visibile in fondo all'app: corretto. «Salva copia» si trovava male, in
  fondo all'elenco: ora c'è anche in cima quando manca una copia da più di 7 giorni.

## 2026-12-18 · Prova della settimana: risposte alla bozza 4, prova congelata

- **Decisione:** il **livello 1 della bozza 4 va bene** per i principianti. **Nessun livello di mezzo.**
  Il **promemoria della copia** arriva **ogni settimana**: dopo 7 giorni dall'ultima copia.
- **Decisione, prova congelata:** da qui le due prove non cambiano più.
  - **Livello 1:** Passi in su, Passi in giù, Su e giù, Giù e su, Il mezzo tono, Terza in su, Terza in giù,
    La terza sotto. Il "do" sta 1 semitono sotto la nota comoda.
  - **Livello 2:** Passi in su, Passi in giù, Salti in su, Salti in giù, La quarta, Fino al la, La terza sotto,
    La quinta. Il "do" sta 3 semitoni sotto la nota comoda.
  - Esempi al pianoforte: 0,72 secondi per nota, 0,12 di pausa. Si canta 1,2 secondi per nota.
  - Punteggio come nella decisione del 17 dicembre.
- **Motivo:** i numeri di settimana in settimana si confrontano solo se la prova resta identica.
- **La farebbe rivedere:** un errore scoperto nelle prime lezioni. Si corregge subito e lo storico di quei
  giorni si mette da parte.

## 2026-12-18 · Prova della settimana: piano del cantiere (confermato)

- **Default proposti:**
  - il nome resta «Prova della settimana»;
  - l'indirizzo è clearvoicing.vercel.app/prova;
  - Canta con Lu (/bimbi) non si tocca.
- **Tappe:**
  1. **Ramo nuovo da `main`** con l'app in `apps/prova` e queste decisioni. Dalla bozza si tolgono:
     - gli allievi finti;
     - la voce finta;
     - i compiti e le domande;
     - «Ricomincia dai dati di prova».

     Si parte con l'elenco vuoto. *Finita quando* una prova completa con il microfono finto si salva e resta
     dopo aver ricaricato la pagina.
  2. **Quello che serve in lezione e manca:**
     - eliminare un allievo, con «Annulla»;
     - correggere il nome;
     - «Non contare questa prova» sul risultato, con «Annulla», per una prova andata storta (rumore,
       interruzione).

     *Finita quando* le tre azioni sono provate con tocchi veri.
  3. **Schermata Home:** icona, apertura a tutto schermo, margini dell'iPhone, richiesta di memoria
     persistente. *Finita quando* su iPhone «Aggiungi a Home» apre l'app a tutto schermo con i dati.
  4. **Prove automatiche nel repository** (`node apps/tests/run.js`): prova completa, livelli, nota comoda,
     copia e ripristino, file rovinati, nomi. Più l'elenco delle versioni e il README.
     *Finita quando* tutte le prove passano.
  5. **Pubblicazione** su `main`, quindi all'indirizzo pubblico: **solo con l'ok esplicito di Lorenzo**. Poi
     Lorenzo la aggiunge alla schermata Home e fa la prima prova vera. *Finita quando* la prima prova vera
     è salvata.
  6. **Dopo 3-4 lezioni vere:** controllo dei numeri.
- **Conferma di Lorenzo:** "procedi come hai scritto", con i nomi proposti (Prova della settimana, /prova, Canta
  con Lu non si tocca) e una correzione alla tappa 3, qui sotto.
- **Più probabili da rivedere, da guardare per prime nelle lezioni vere:**
  - la soglia di 80 per il livello 2;
  - l'oscillazione di circa 5 punti fra una prova e l'altra, stimata con la voce finta;
  - il livello 1 con i principianti veri.

## 2026-12-18 · Prova della settimana: l'icona della schermata Home apre Safari, non l'app a tutto schermo

- **Decisione:** l'icona sulla schermata Home apre la Prova della settimana in Safari, con la barra degli indirizzi
  visibile. La pagina non chiede la modalità a tutto schermo: niente `apple-mobile-web-app-capable`, e il manifest ha
  `display: browser`.
- **Motivo:** Lorenzo lo vede spesso nelle app: aperte a tutto schermo dalla schermata Home, l'iPhone blocca l'audio.
  Le segnalazioni pubbliche a WebKit lo confermano: microfono che funziona in Safari e non dall'icona (bug 185448,
  l'ultima nel 2024).
- **Conseguenze:**
  - Su iOS 26 «Aggiungi a Home» ha l'interruttore «Apri come app web», acceso di serie: va spento quando si aggiunge
    l'icona. Se resta acceso, l'app lo riconosce e in fondo all'elenco dice come rimediare.
  - Aperta in Safari, la memoria non ha l'eccezione delle app a tutto schermo. Safari può cancellarla dopo 7 giorni di
    uso del telefono senza aprire il sito. Con una lezione a settimana di solito non succede; nelle vacanze sì.
  - Per questo il promemoria della copia arriva ogni settimana. Se l'elenco si svuota, la pagina vuota dice di
    ripristinare l'ultima copia.
- **Scartate:** la modalità a tutto schermo, per il microfono; nessuna icona, perché aprire l'indirizzo a mano a ogni
  lezione è più lento.
- **La farebbe rivedere:** due cose.
  - Il microfono funziona in modo affidabile anche a tutto schermo, provato da Lorenzo sul suo iPhone.
  - Oppure i dati spariscono spesso: allora conviene salvare gli allievi su un server, che però costa account e
    privacy.

## 2026-12-18 · Prova della settimana: costruzione (tappe 1-4)

- **Fatto:** sul ramo `prova-della-settimana`, partito da `main`.
  - L'app sta in `apps/prova`, con la logica in `apps/prova/prova.js`, le icone e il manifest.
  - Rispetto alla bozza 4 sono stati tolti gli allievi finti, la voce finta, i compiti, le domande e «Ricomincia dai
    dati di prova». Si parte con l'elenco vuoto.
  - Aggiunti, sempre con «Annulla»: la correzione del nome, l'eliminazione dell'allievo e «Non contare questa prova».
  - Le prove automatiche passano: 97 su 97.
- **Scostamenti dalla bozza:**
  - I dati si salvano con nomi nuovi (`prova.dati.v1`, `prova.copia.v1`), nello stile delle altre app.
  - Una copia fatta con una bozza si può ripristinare, ma le prove cantate dalla voce finta vengono scartate.
- **Pubblicata:** il 18 dicembre su `main`, con l'ok esplicito di Lorenzo ("Pubblica"). L'indirizzo è
  https://clearvoicing.vercel.app/prova.
- **Ancora da fare:**
  - la prima prova vera in lezione, con l'icona aggiunta dall'indirizzo pubblico;
  - dopo 3-4 lezioni, il controllo dei numeri veri (tappa 6).

## 2026-12-18 · Canta con Lu: resta un gioco da browser

- **Decisione:** Canta con Lu resta una pagina web che si apre in Safari. La grafica si migliora con mezzi che girano
  nel browser: il disegno su tela di oggi, oppure la libreria Three.js per il 3D.
- **Motivo:** Lorenzo lo ha chiesto in modo esplicito ("Deve restare sul browser"). In lezione si apre con un
  indirizzo, senza installare nulla, e il microfono è già provato su iPhone.
- **Scartate:** Unity e Godot, che producono giochi da installare o pagine pesanti da caricare; la pubblicazione
  sull'App Store.
- **La farebbe rivedere:** la volontà di vendere il gioco negli store, oppure un limite del microfono in Safari che
  non si riesce ad aggirare.

## 2026-12-18 · Canta con Lu: bozza «Tre vesti» per scegliere la grafica

- **Fatto:** sul ramo `bozza-vesti-lu`, partito da `main`. La bozza sta in `apps/bozza-vesti` e si apre
  all'indirizzo `/vesti` dell'anteprima di Vercel. È una bozza usa e getta: non è collegata da nessuna pagina e non
  va pubblicata su `main`.
  - Mostra lo stesso volo di Lu in tre vesti, più quella di oggi per confronto: «Carta» (teatrino di carta
    ritagliata), «Mondo 3D» (paesaggio in tre dimensioni con Three.js), «Giocattoli» (figure lucide).
  - Lu si guida con il dito. Il microfono non c'è: qui si giudica solo l'aspetto.
  - Lu è modellata con Blender, comandato da uno script (`apps/bozza-vesti/strumenti/lu_gioco.py`). Lo script
    produce le pose per la veste Giocattoli e il modello per la veste 3D.
  - Materiale di terzi, con le licenze accanto ai file: Three.js 0.170 (MIT) e Microsoft Fluent Emoji (MIT).
- **Verificato:** 72 prove con tocchi veri su iPhone SE e iPhone 13 simulati, tutte passate; le 97 prove del
  progetto passano ancora.
- **Non verificato:** la fluidità della veste 3D su un iPhone vero. Qui non c'è scheda grafica, quindi il numero
  misurato non vale.
- **Corretto dopo la prima prova di Lorenzo sull'iPhone (18 dicembre):** il Mondo 3D non si caricava.
  - Causa più probabile: la pagina chiedeva il file del 3D con un indirizzo relativo (`./mondo3d.js`). Safari, dentro
    uno script scritto nella pagina, non tiene conto di `<base>`: aperta da `/vesti`, cercava `/mondo3d.js`, che non
    esiste. Chrome sul computer ne tiene conto, per questo le prove passavano.
  - Rimedio: l'indirizzo ora è completo, costruito da `document.baseURI`. Se il caricamento fallisce, la pagina
    mostra il motivo in piccolo, perché sul telefono non si possono leggere gli errori.
  - Da ricordare per il gioco vero: con `<base>` e un indirizzo corto, niente `import()` relativi.
  - Qui non c'è Safari: la conferma arriva solo dalla prova di Lorenzo.
- **Ancora da decidere:** quale veste portare nel gioco vero. Finché Lorenzo non sceglie, `apps/bimbi` non si tocca.

## 2026-12-18 · Canta con Lu: la veste scelta è il Mondo 3D

- **Decisione:** la grafica nuova di Canta con Lu è il Mondo 3D (Three.js). Lorenzo l'ha provato sul suo iPhone e
  scorre bene.
- **Motivo:** è la veste che più somiglia a un videogioco, e il pubblico cercato ha 11 anni e più.
- **Scartate:** «Carta» e «Giocattoli». I loro file sono stati tolti dalla bozza; restano nella storia del ramo.
- **Altre risposte di Lorenzo:**
  - Lu si può ridisegnare meglio. Lorenzo prova a generare un'immagine con Gemini; i prompt gli sono stati dati in chat.
  - Si comincia da una sola tappa del gioco, per prova.
- **La farebbe rivedere:** il 3D che va a scatti sui telefoni degli allievi, più vecchi di quello di Lorenzo.

## 2026-12-18 · Canta con Lu in 3D: bozza 2

- **Fatto:** sullo stesso ramo `bozza-vesti-lu` e allo stesso indirizzo `/vesti`. Risponde alle osservazioni di
  Lorenzo sulla bozza 1.
  - **La giravolta a ogni stella distraeva.** Ora a ogni stella Lu fa solo un piccolo balzo. Ogni cinque stelle c'è
    una festa, con una mossa diversa a turno: giravolta, capriola, balletto.
  - **La stella presa spariva in modo strano.** Si gonfiava e poi spariva di colpo, dentro il corpo di Lu. Ora sta un
    filo davanti a Lu, si chiude su se stessa in un quarto di secondo, con un anello e qualche scintilla, e una
    stellina vola nel contatore.
  - **La scia sembrava gas di scarico.** Erano sbuffi chiari sommati al cielo chiaro. Ora si sceglie fra scintille
    dorate, un nastro di luce, o nessuna scia.
  - **Scena più ricca.** Tre cieli (giorno, tramonto, notte) con passaggio graduale, acqua che luccica, alberi ed
    erba mossi dal vento, casette con le finestre accese, luna, stelle e lucciole di notte.
- **Non cambiato:** Lu è ancora il modello della bozza 1. Si ridisegna quando Lorenzo ha un'immagine che gli piace.
- **Verificato:** 88 prove con tocchi veri su iPhone SE e iPhone 13 simulati, tutte passate; le 97 prove del
  progetto passano ancora. Presa della stella, festa e nastro sono stati guardati fotogramma per fotogramma.
- **Non verificato:** la fluidità sull'iPhone vero, soprattutto di notte, dove ci sono più cose accese.
- **Ancora da decidere:** quale cielo e quale scia per la prima tappa, ogni quante stelle la festa, e come portare
  la Lu ridisegnata in 3D.

## 2026-12-18 · Canta con Lu in 3D: bozza 3 (cieli dipinti e Lu ridisegnata)

- **Fatto:** sullo stesso ramo `bozza-vesti-lu` e allo stesso indirizzo `/vesti`. Usa le cinque immagini che Lorenzo
  ha fatto con Gemini: tre cieli (giorno, tramonto, notte) e due fogli con la nuova Lu.
  - **I cieli.** Le tre immagini stanno in fondo alla scena, dietro a tutto, e scorrono piano mentre Lu vola. Le
    montagne sono quelle dipinte: le colline 3D in fondo sono state abbassate, e la foschia del mondo 3D ha il colore
    della parte bassa di ogni immagine, così le due cose si fondono. Se un'immagine non arriva resta un cielo sfumato.
  - **Le due Lu.** Ricostruite in Blender a forme semplici guardando i due fogli (`strumenti/lu_nuova.py`): la
    «vivace» (rosa acceso, occhi grandi, becco aperto, ali bianche) e la «tenera» (rosa chiaro, becco chiuso, ali con
    le punte chiare). Nella scena un pulsante passa da una all'altra e alla Lu di prima.
  - **Il becco.** Nelle Lu nuove la parte sotto ha un perno: si apre un attimo quando Lu prende una stella. Nel gioco
    vero si aprirà quando l'allievo canta.
- **Motivo della ricostruzione a forme semplici:** è il modo più rapido per vedere le due proposte volare e
  sceglierne una. Non è una copia fedele del disegno.
- **Alternativa scartata, per ora:** un servizio che trasforma un'immagine in un modello 3D. Dà una copia più
  fedele, ma ha un costo e serve prima sapere quale delle due Lu resta.
- **Verificato:** 114 prove con tocchi veri su iPhone SE e iPhone 13 simulati, tutte passate (cambio di Lu, cambio
  di cielo, pulsanti che non si coprono, e i casi in cui un cielo o una Lu non si caricano); le 97 prove del
  progetto passano ancora. Le tre Lu sono state guardate da vicino su tutti e tre i cieli.
- **Non verificato:** la fluidità sull'iPhone vero; il comportamento su Safari (qui c'è solo Chromium).
- **Da sapere:** tramonto e notte sono arrivate larghe 512 punti e sono state ingrandite: sul telefono sono un po'
  sfocate. Servono i file a grandezza piena.
- **Ancora da decidere:** quale Lu, quale cielo per la prima tappa, quale scia, ogni quante stelle la festa.
- **La farebbe rivedere:** la Lu a forme semplici giudicata troppo lontana dal disegno. In quel caso si passa a un
  modello fatto da un servizio immagine-3D o da un modellatore.

## 2026-12-18 · Canta con Lu in 3D: bozza 4 (lo sguardo di Lu)

- **Osservazione di Lorenzo sulla bozza 3:** nei suoi disegni Lu ha un lieve strabismo di Venere; nelle due Lu
  ricostruite le pupille erano al centro, con il bianco visibile tutto intorno all'iride, e l'effetto era uno
  stupore un po' fastidioso.
- **Decisione:** gli occhi delle due Lu nuove sono stati rifatti (`strumenti/lu_nuova.py`), stesso ramo
  `bozza-vesti-lu`, stesso indirizzo `/vesti`.
  - **Lo sguardo.** L'iride è più grande e girata di 15 gradi verso il becco (un po' anche verso il basso nella
    vivace): il bianco si vede solo dal lato esterno. I due punti di luce stanno dallo stesso lato nei due occhi.
  - **Gli occhi.** Contorno scuro sottile, palpebra sopra, pelle più chiara attorno. La palpebra ha un suo perno:
    ogni 2-5 secondi Lu batte le ciglia.
  - **Il viso.** Testa più larga in basso, becco più grande, più basso e inclinato in giù, sopracciglia più marcate.
  - **Da vicino.** Quando si cambia Lu, quella nuova viene vicino per circa tre secondi e si gira verso chi guarda;
    intanto il mondo aspetta, così nessuna stella passa senza di lei. Serve a giudicare lo sguardo sul telefono,
    dove Lu in volo è piccola.
- **Motivo:** lo sguardo è ciò che dà il carattere al personaggio; con il bianco tutto intorno un occhio si legge
  come spaventato, a qualunque misura.
- **Alternative scartate:** spostare soltanto le pupille dei modelli di prima (restava il bianco tutto intorno);
  mostrare il primo piano con un'immagine ferma nella pagina (non fa vedere il battito di ciglia né Lu nel suo mondo).
- **Verificato:** i visi confrontati alla stessa scala con i ritagli dei due fogli; 134 prove con tocchi veri su
  iPhone SE e iPhone 13 simulati, tutte passate (comprese: Lu viene vicino, il mondo aspetta, batte le ciglia,
  torna al suo posto, cambio di Lu mentre una è vicina, niente primo piano con «Riduci movimento»); le 97 prove
  del progetto passano ancora.
- **Non verificato:** la fluidità sull'iPhone vero; Safari (qui c'è solo Chromium).
- **Ancora da decidere:** se il primo piano al cambio resta nel gioco vero come presentazione del personaggio;
  quale Lu, quale cielo per la prima tappa, quale scia, ogni quante stelle la festa.
- **La farebbe rivedere:** se lo sguardo non convince ancora, il passo successivo non è un altro ritocco a mano ma
  un modello fatto da un servizio immagine-3D o da un modellatore, partendo dal foglio scelto.

## 2026-12-18 · Canta con Lu in 3D: bozza 5 (occhi «a tetto»)

- **Osservazione di Lorenzo sulla bozza 4:** nei suoi disegni le iridi destra e sinistra convergono idealmente verso
  l'alto; nelle Lu ricostruite erano più o meno parallele.
- **Misura sui fogli:** ogni occhio è un ovale inclinato di circa 10 gradi con la cima verso il centro del viso;
  l'iride è anch'essa ovale (più alta che larga di circa un terzo), inclinata allo stesso modo, spostata di un terzo
  del raggio dell'occhio verso il becco e di un decimo verso il basso, fin quasi a toccare il bordo interno.
- **Decisione:** nei due modelli (`strumenti/lu_nuova.py`) gli occhi sono inclinati di 13-14 gradi, le iridi sono
  ovali e più spostate verso il becco e in basso, le sopracciglia salgono verso il centro (prima scendevano: aria
  severa), la riga scura è più spessa in alto e di fuori, la palpebra a riposo quasi non si vede, il punto di luce
  grande è in alto a destra come nei fogli.
- **Motivo:** l'inclinazione è stata presa un po' più larga della misura (13-14 gradi invece di 10) perché nel gioco
  Lu è piccola e vista di tre quarti: con 10 gradi la differenza dai modelli dritti non si leggeva.
- **Alternativa scartata:** inclinare solo le iridi lasciando dritti gli occhi. Nei fogli sono inclinati tutti e due,
  e l'iride inclinata dentro un occhio dritto sembra uno sbaglio.
- **Verificato:** occhi dei modelli affiancati ai ritagli dei fogli; primo piano e battito di ciglia guardati nel
  gioco fotogramma per fotogramma (il battito rallentato apposta, per vedere che la palpebra chiuda bene); 134 prove
  con tocchi veri su iPhone SE e iPhone 13 simulati, tutte passate; le 97 prove del progetto passano ancora.
- **Non verificato:** l'iPhone vero e Safari.
- **La farebbe rivedere:** come per la bozza 4. Se lo sguardo non convince ancora, si passa a un modello fatto da un
  servizio immagine-3D o da un modellatore, partendo dal foglio scelto.

## 2026-12-19 · Canta con Lu in 3D: bozza 6 (becco a piramide cava, occhi davvero «a tetto»)

- **Osservazione di Lorenzo sulla bozza 5:** il becco sembrava due coni di plastica pieni piantati nella faccia,
  con un vuoto fra la parte sopra e quella sotto; nei suoi fogli è una piramide cava, aperta dentro, e le estremità
  delle due metà si toccano agli angoli della bocca. Inoltre le iridi convergevano verso il basso, non verso l'alto.
- **Correzione di un mio errore:** nella bozza 5 avevo scritto «occhi a tetto», ma nel modello l'inclinazione era
  stata girata dalla parte opposta (a V) dopo un controllo a occhio sbagliato. Adesso è misurata due volte: sui
  fogli (vivace: occhi +8 / -12 gradi, iridi +11 / -14) e sul modello, proiettato di fronte (vivace: occhi +4 / -4,
  iridi +14 / -14; tenera: iridi +18 / -18). Le sopracciglia sono state separate dagli occhi e non sono cambiate:
  salgono verso il centro, come nei fogli.
- **Decisione sul becco:** ogni metà è un guscio cavo con la sezione a rombo arrotondato, spesso, con il bordo
  tondo; la metà sotto gira su un perno che passa per i due angoli della bocca, così gli angoli restano uniti a
  becco aperto o chiuso. La base segue la curva della faccia. Dentro: gola scura e, nella vivace (becco aperto),
  la lingua. Sopra, due narici. Nella vivace la metà sotto è a U, come nel foglio; nella tenera il becco è chiuso.
- **Misure del becco rispetto alla distanza fra gli occhi (modello / foglio):** vivace larghezza 0,65 / 0,64,
  sopra gli angoli 0,24 / 0,26, sotto 0,33 / 0,37; tenera 0,62 / 0,62, 0,24 / 0,26, 0,21 / 0,21.
- **Alternativa scartata:** tenere i coni pieni e solo dipingere una bocca scura fra i due. Di tre quarti si
  vedeva comunque il vuoto all'attacco e mancava l'interno aperto che c'è nei disegni.
- **Verificato:** fogli affiancati ai modelli di fronte, di tre quarti e di lato; primo piano e battito di ciglia
  nel gioco; 134 prove con tocchi veri su iPhone SE e iPhone 13 simulati, tutte passate; le 97 prove del progetto
  passano ancora.
- **Non verificato:** l'iPhone vero e Safari.
- **Da sapere:** visto di lato il becco resta un po' più piccolo che nel foglio (la testa tonda ne copre la base);
  nel gioco Lu si vede di tre quarti, dove le misure tornano.
- **La farebbe rivedere:** se il becco convince ma il resto no, il passo successivo resta un modello fatto da un
  servizio immagine-3D o da un modellatore, partendo dal foglio scelto.

## 2026-12-19 · Canta con Lu in 3D: bozza 7 (Lu vivace col sorriso, scia a scintille, cieli nitidi)

- **Scelte di Lorenzo sulla bozza 6:** il becco va meglio. Si tiene la Lu vivace (la tenera «sembra triste»); la
  scia resta a scintille. Il sorriso va aumentato un po': la bocca aperta e orizzontale dava un'aria «un po'
  ebete». Il cielo di notte si vedeva a quadretti.
- **Decisione sul sorriso:** vicino agli angoli della bocca il bordo delle due metà del becco sale (fino a 0,14,
  circa due terzi dell'altezza del becco sopra); il dorso resta fermo, così il becco di sopra conserva l'arco.
  La metà di sotto si stringe prima, a V arrotondata come nel foglio, e il becco è aperto 27 gradi invece di 34.
  L'apertura vista di fronte diventa una mezzaluna invece di una «O».
- **Alternative scartate:** sorriso più marcato (0,20-0,24): sorride di più ma di fronte il becco di sopra
  sembra un paio di baffi; alzare tutto il fianco del becco (non solo il bordo): il dorso perdeva la forma ad arco.
  Le prove sono state guardate di fronte, di tre quarti e nel primo piano del gioco.
- **Decisione sui cieli:** notte e tramonto (arrivati a 512 punti di larghezza; il gioco li ingrandisce circa 8
  volte su un iPhone 13) sono stati ridisegnati 4 volte più grandi (2048 punti) con Real-ESRGAN, modello per
  illustrazioni, in locale e senza servizi esterni. Il modello per foto lasciava puntini sporchi fra le stelle.
  Il giorno arrivava già a 1493 punti e non è cambiato.
- **Tolti dalla bozza:** la Lu tenera (anche il file `lu-a.js`; lo script può ancora rifarla) e il pulsante delle
  scie. Nel mondo 3D il codice delle altre due scie resta, ma non si sceglie più: va tolto quando si costruisce la
  tappa vera. La «Lu di prima» resta per confronto.
- **Verificato:** 132 prove con tocchi veri su iPhone SE e iPhone 13 simulati, tutte passate (fra le nuove: niente
  pulsante della scia, la Lu tenera non viene mai chiesta, notte e tramonto sono le immagini grandi, la vivace viene
  vicino e batte le ciglia); le 97 prove del progetto passano; cielo di notte e tramonto guardati nel gioco prima e
  dopo.
- **Non verificato:** l'iPhone vero e Safari.
- **La farebbe rivedere:** se il sorriso è ancora poco o troppo, il numero da cambiare è uno solo (`sorriso` nello
  script). Per cieli ancora più fini serve l'immagine originale grande da Gemini.
