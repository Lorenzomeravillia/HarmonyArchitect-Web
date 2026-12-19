# Decisioni: app di intonazione (Sirena, Rullo, Canta con Lu) e ClearVoicing

Ogni decisione ha: cosa si è deciso, perché, cosa è stato scartato, cosa la farebbe rivedere.
Per l'app principale ClearVoicing qui stanno le decisioni di prodotto (dal 18 dicembre 2026, in fondo);
le regole tecniche da non rompere stanno in `WebVersion/AI_MEMORY.md`.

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

## 2026-12-18 · ClearVoicing: tre tappe per allenare davvero l'ascolto delle voci

- **Decisione:** dopo l'analisi dell'app, Lorenzo ha chiesto tre lavori in sequenza: ascolto al buio, primo
  esercizio sulle voci, scala dei timbri («dalla prima le facciamo tutte e tre in sequenza»).
- **Motivo:** l'app aiutava ad ascoltare le voci ma non lo chiedeva mai, e la risposta si poteva leggere sullo
  schermo prima di ascoltare.
- **Dove si prova:** sul ramo `claude/determined-dijkstra-fn86hn`, dall'anteprima di Vercel. Su `main`, cioè
  all'indirizzo pubblico, va solo con l'ok esplicito di Lorenzo.

## 2026-12-18 · ClearVoicing: ascolto al buio (v139)

- **Decisione:** le note sul pentagramma e i gradi sotto i pulsanti Solo compaiono **dopo la risposta**. Prima, sul
  pentagramma vuoto c'è una scheda con la domanda in parole e il pulsante «Mostra le note».
- **Decisione, l'aiuto:** «Mostra le note» è un aiuto dichiarato. La risposta che segue si vede giusta o sbagliata
  e fa avanzare la sessione, ma non conta per la tappa, per la mappa dei progressi né per il ripasso.
- **Decisione, senza interruttore:** non c'è un'impostazione «note sempre in vista». Chi le vuole le chiede
  domanda per domanda.
- **Motivo:** con «b3» sotto un pulsante Solo, «maggiore o minore?» si risolveva leggendo. Tappe superate e
  punti deboli del ripasso misuravano la lettura, non l'orecchio.
- **Mentre suona, al buio:** si accendono i pulsanti Solo delle voci che suonano, così l'occhio impara quale voce
  è quale senza vedere le altezze.
- **Scartate:**
  - un'impostazione per tenere le note sempre in vista: un'opzione in più, e chi la accende non avanza più nel
    percorso senza capire perché;
  - nascondere solo i gradi e lasciare le note: chi legge la musica risponde lo stesso leggendo;
  - contare come sbagliata la risposta data con le note: punisce chi chiede aiuto.
- **La farebbe rivedere:** lezioni in cui serve mostrare le note a tutta la classe mentre si ascolta; studenti che
  usano «Mostra le note» a ogni domanda e restano fermi sulla stessa tappa.
- **Corretti insieme**, perché sulla stessa schermata:
  - i pulsanti dopo la risposta (Replay, Play Next) erano alti circa 20 punti: ora 48, con Replay e Play Next
    affiancati sul telefono;
  - lo stile delle progressioni scelto in modalità libera non veniva ricordato al riavvio;
  - senza la libreria del database (rete assente, blocco dei contenuti) l'app si fermava all'avvio.

## 2026-12-18 · ClearVoicing: «Quale voce cambia?», il primo esercizio sulle voci (v140)

- **Decisione:** un esercizio nuovo in cui la risposta è una voce. Si sentono due accordi quasi uguali (Do, poi
  Do minore): una sola voce si sposta, di un semitono o di un tono, e si dice quale. Le risposte sono le voci
  dall'alto al basso, con il nome dello strumento che le suona (Alta · Flauto, Voce 2 · Sassofono…).
- **Dove sta:** in un percorso a sé, «Voci», accanto a «Generale» e «Chitarra». Due tappe: triadi (tre voci fra
  cui scegliere) e settime (quattro). Il basso non è mai la risposta: tiene la fondamentale in tutti e due gli
  accordi.
- **Motivo:** è la domanda più semplice che obbliga a seguire le voci una per una, e usa gli accordi che lo
  studente conosce già dal percorso generale.
- **Ogni voce è la risposta giusta con la stessa frequenza:** la voce che si muove viene scelta per prima, e
  l'accordo è disposto di conseguenza. Altrimenti la risposta si poteva indovinare dalla tonalità.
- **Solo e Arpeggio qui sono aiuti:** ascoltare una voce da sola dà la risposta. Restano disponibili; se usati
  prima di rispondere, la risposta non conta per la tappa e l'app lo dice (come «Mostra le note»).
- **Scartate:**
  - mettere le tappe delle voci dentro il percorso generale: chi è a metà percorso si troverebbe tappe nuove in
    mezzo a quelle già superate;
  - chiedere «quale nota dell'accordo è cambiata» (la terza, la quinta): è teoria, non ascolto delle voci;
  - lasciare al motore la disposizione delle voci: certe voci non sarebbero quasi mai la risposta.
- **Scelte fatte in cantiere, da rivedere con Lorenzo:**
  - i nomi delle voci ora sono in italiano quando la notazione è italiana (Basso, Voce 3, Voce 2, Alta), anche
    sui pulsanti Solo degli altri esercizi, perché risposte e pulsanti Solo devono chiamarsi allo stesso modo;
  - le risposte di questo esercizio non vengono salvate online: il database era in pausa e non ho potuto
    controllare che la tabella accetti un tipo di domanda nuovo. Sul dispositivo progressi, tappe e ripasso
    funzionano.
- **La farebbe rivedere:** studenti che superano le tappe guardando quale pulsante Solo si accende mentre
  suona (i pulsanti si accendono insieme, quindi non dovrebbe aiutare); la prova con il suono vero, se la voce
  che cambia risulta troppo facile o troppo difficile da sentire con «Clear Mix».
- **Corretto insieme:** sul telefono la riga dei pulsanti Solo con cinque voci usciva dallo schermo; ora i
  pulsanti si dividono la riga.

## 2026-12-18 · ClearVoicing: scala dei timbri dentro ogni tappa (v141)

- **Decisione:** nei percorsi «Generale» e «Voci» ogni tappa si sale in tre gradini di timbro. «Separati»: ogni
  voce ha il suo strumento (il timbro di prima, Clear Mix). «Uguali»: le voci alte suonano tutte con lo stesso
  strumento, un clarinetto, e il basso resta un contrabbasso. «Chitarra»: un solo strumento per tutte le voci.
- **Come si sale:** dai primi due gradini si passa con 8 risposte giuste sulle ultime 10, e l'app sale da sola.
  La tappa è superata sull'ultimo gradino, con la regola di sempre (85% sulle ultime 20 risposte, ogni elemento
  almeno al 70%).
- **Nessuno è bloccato:** i gradini si scelgono dalla riga «Timbre» in qualsiasi momento. Chi non ha bisogno dei
  timbri separati va all'ultimo e supera la tappa con 20 risposte, come prima.
- **Motivo:** con uno strumento diverso per voce, le voci si riconoscono dal suono dello strumento. È un aiuto
  utile all'inizio, ma l'app non lo toglieva mai: si poteva finire il percorso senza aver mai distinto due voci
  dello stesso strumento, che è la situazione vera (una chitarra, un pianoforte, un coro).
- **Chi era già a metà percorso:** le tappe superate restano superate. Nella tappa in corso le risposte già date
  valgono per il primo gradino.
- **Percorso «Chitarra»:** resta com'era, senza gradini. Lì il timbro si sceglie a mano come prima.
- **Scartate:**
  - una tappa in più per ogni timbro: il percorso generale passerebbe da 19 a 57 tappe;
  - togliere i timbri separati per tutti: per chi inizia sono l'aiuto che rende l'esercizio possibile;
  - obbligare a superare i gradini in ordine: chi è già capace rifarebbe tutto tre volte.
- **Scelte fatte in cantiere, da rivedere con Lorenzo dopo l'ascolto** (non ho potuto sentire il suono):
  - il clarinetto per il gradino di mezzo: è uno strumento che l'app usa già e copre tutta l'estensione;
  - la chitarra per l'ultimo gradino: è il suono già messo a punto per il percorso Chitarra. L'alternativa è il
    pianoforte;
  - 8 su 10 come soglia dei primi due gradini.
- **La farebbe rivedere:** studenti che restano fermi a lungo sul secondo gradino (il salto dal primo è troppo
  grande: servirebbe un gradino con strumenti simili ma non uguali); il basso della chitarra che suona male
  sulle note più gravi; studenti che saltano sempre all'ultimo gradino e si scoraggiano.
- **Corretto insieme:** chi iniziava dal percorso, alla seconda apertura dell'app si ritrovava in modalità
  libera senza averla scelta (bastava aver dato una risposta). Ora chi ha risposte nel percorso riapre nel
  percorso.

## 2026-12-19 · ClearVoicing: il percorso «Voci» parte dai bicordi (v142)

- **Richiesta di Lorenzo, dopo la prova della v141:** con tutte le voci insieme il percorso «Voci» è difficile;
  a volte rispondeva solo riconoscendo lo strumento. Ha un problema nel distinguere le voci di un accordo, come
  la media dei musicisti che non ci hanno lavorato: servono livelli di difficoltà. Dubbio: partire dai bicordi o
  direttamente dalle triadi.
- **Decisione:** si parte dai bicordi, e ogni tappa aggiunge **una nota che suona**:
  1. Bicordi: due note, si muove quella sopra o quella sotto (2 risposte);
  2. Triadi senza basso: tre note (3 risposte);
  3. Triadi con il basso: quattro note, il basso fermo (3 risposte; era la prima tappa della v141);
  4. Settime con il basso: cinque note (4 risposte).
  Ogni tappa ha i tre gradini di timbro, come prima.
- **Motivo:** la prima tappa della v141 faceva già suonare quattro note (tre voci e il basso): il salto
  iniziale era quello più difficile. Con due note la domanda diventa «sopra o sotto?», che si può imparare a
  sentire da zero; poi si aggiunge una nota alla volta, sempre con domande che lo studente sa già fare.
- **I bicordi vengono dagli stessi accordi** (Do → Do minore: Mi–Sol diventa Mib–Sol, oppure Do–Mi diventa
  Do–Mib): la nota ferma è scelta a caso fra le altre dell'accordo. Così resta un ascolto di accordi veri, e
  la tappa dopo aggiunge semplicemente la terza nota.
- **Rispondere riconoscendo lo strumento** è proprio l'aiuto del primo gradino («Separati»). Per questo la
  tappa si supera solo sull'ultimo gradino, con un timbro unico.
- **Scartate:**
  - partire dalle triadi senza basso: tre note e tre risposte subito, per chi non ha mai seguito una voce;
  - bicordi fatti di intervalli qualsiasi (non presi da un accordo): più varietà, ma un esercizio diverso da
    quello delle tappe dopo;
  - una tappa di settime senza basso: sei tappe in tutto; si può aggiungere se il salto da 4 a 5 note risulta
    troppo grande.
- **La farebbe rivedere:** il salto fra la tappa 3 (quattro note) e la 4 (cinque note) troppo grande; la voce
  centrale delle triadi molto più difficile delle altre (si potrebbe allenarla a parte); bicordi troppo facili
  anche con un timbro solo (si potrebbe superarli più in fretta).

## 2026-12-19 · ClearVoicing: benvenuto e partenza senza audio automatico (v146)

- **Richiesta di Lorenzo:** all'apertura il primo esercizio partiva subito con l'audio mentre era ancora aperta
  la schermata delle impostazioni; per chi è nuovo, le impostazioni come primissima cosa distraggono e
  confondono. Serve una progressione come nelle app dello stesso tipo: poche schermate iniziali, la scelta fra
  impostazioni e percorso, poi un pulsante per scegliere l'esercizio e uno, ben visibile, per cominciare.
- **Che cosa succedeva (verificato nel codice):** il tocco su START faceva tre cose insieme: sbloccava l'audio e
  preparava la domanda, faceva partire il giro di presentazione (11 fumetti in inglese, che apriva le
  impostazioni e non le richiudeva) e, appena i suoni erano carichi, premeva PLAY da solo.
- **Decisione:**
  - un benvenuto con un solo pulsante («Inizia»); per chi è nuovo una sola domanda, da dove partire (Generale
    consigliato, Voci, Chitarra), con «Inizia il percorso» come scelta principale e «Prima le impostazioni» e
    «Altri esercizi» come scelte secondarie. Chi torna vede «Continua» e dove era rimasto;
  - nessun audio automatico: la domanda aspetta START, che lampeggia piano finché non lo si tocca;
  - nessun giro all'ingresso: le spiegazioni arrivano quando servono. Dopo un errore, una riga dentro il
    riscontro su uno strumento per sentire meglio (Solo, poi ARPEGGIATOR, poi Timbre), che si illumina; la prima
    volta che si aprono le impostazioni, i fumetti dei loro menu. Il giro completo resta sul pulsante «?», e ora
    richiude le impostazioni che apre.
- **Motivo (pratiche consolidate):** le linee guida Apple sull'onboarding chiedono che sia veloce, facoltativo e
  dentro l'esperienza, con le spiegazioni vicino a ciò che spiegano e nel momento in cui servono. Uno studio di
  Nielsen Norman Group su 70 persone non ha trovato vantaggi nei tutorial iniziali (91% di compiti riusciti per
  chi li leggeva, 94% per chi li saltava) e raccomanda di chiedere all'inizio solo ciò che serve per cominciare:
  qui, da dove partire. La partenza senza audio automatico lascia il primo suono a un tocco dello studente, che
  sull'iPhone è anche il modo più sicuro di sbloccare l'audio.
- **Fonti:** https://developer.apple.com/design/human-interface-guidelines/onboarding ·
  https://www.nngroup.com/articles/mobile-tutorials/ · https://www.nngroup.com/articles/mobile-app-onboarding/ ·
  https://www.nngroup.com/articles/onboarding-tutorials/
- **Scelte fatte in cantiere (facili da cambiare):**
  - i link del Teleprompter video stanno nel benvenuto dentro un riquadro chiuso, invece che in vista (tolti del tutto nella v147, vedi sotto);
  - i fumetti e i testi d'aiuto sono stati tradotti in italiano; i nomi dei pulsanti (REVEAL, ARPEGGIATOR, Play
    Next) restano come sono;
  - il primo tentativo metteva i fumetti dopo la prima risposta: nelle schermate coprivano il riscontro
    («Hear the difference») e le note, quindi sono diventati una riga dentro il riscontro.
- **Scartate:**
  - più schermate di presentazione (carosello): rallentano e, secondo lo studio citato, non aiutano;
  - aprire le impostazioni per chi è nuovo: era proprio ciò che confondeva;
  - far partire l'audio da solo all'ingresso, anche a impostazioni chiuse: il primo suono deve arrivare quando
    lo studente è pronto;
  - un pulsante START che lampeggia sempre: lampeggia solo finché la domanda non è stata ascoltata.
- **La farebbe rivedere:** studenti nuovi che non trovano START anche con il lampeggio; chi sceglie un percorso
  che non fa per lui e non trova come cambiarlo; richieste di un'introduzione su che cosa insegna l'app.
- **Corretto insieme:** il riquadro «Loading high-fidelity audio…», nascosto, sporgeva dal bordo alto sui
  telefoni stretti.

## 2026-12-19 · ClearVoicing: via i Teleprompter, Reel di presentazione di prova (v147)

- **Richiesta di Lorenzo:** togliere i Teleprompter e fare un video di presentazione di circa 30 secondi sulle
  funzioni più interessanti, con un aggancio iniziale costruito sulle pratiche consigliate per Instagram: i primi
  secondi devono farsi guardare, il resto è per chi è interessato.
- **Teleprompter:** tolti `WebVersion/teleprompter.html` e il riquadro con i suoi 10 link nel benvenuto (v147).
  Non toccati: `WebVersion/js/video-sim.js` (un vecchio simulatore che l'app non carica più),
  `WebVersion/test-simulation.html` e i copioni in `file strategia claude /cv-video-scripts.md`.
- **Video:** cartella `video/` nella radice (istruzioni in `video/LEGGIMI.md`). Si gira con l'app vera; l'audio si
  ricostruisce con gli stessi campioni e lo stesso missaggio dell'app, quindi si sente ciò che sentirebbe uno
  studente. Il video (MP4) non va nel repository.
- **Struttura (30 s):** sfida d'ascolto subito («Quale voce si muove?», accordi entro il primo secondo, conto
  alla rovescia, risposta solo dopo); risposta e riascolto con le note; Solo; il percorso da due a cinque note;
  la scala dei timbri (strumenti diversi, poi tutti clarinetti, poi una chitarra); finale con logo, tre schede e
  «Provala: link in bio».
- **Motivo:** le guide sui Reel concordano che chi scorre decide nei primi 1-3 secondi, che serve testo grande
  dal primo fotogramma (molti guardano senza audio), un cambio di inquadratura ogni 2-3 secondi e nessuna
  intro con il logo. Una domanda la cui risposta arriva dopo («circuito aperto») trattiene; una sfida
  d'ascolto è anche la promessa esatta dell'app. Fonti (quasi tutte blog di aziende del settore, non
  documentazione ufficiale di Instagram): https://www.opus.pro/blog/instagram-reels-hook-formulas ·
  https://later.com/blog/scroll-stopping-content/ · https://www.inro.social/blog/instagram-reels-3-second-hook-leads ·
  https://www.kapwing.com/video-editor/instagram-reels/safe-zone ·
  https://www.inman.com/2025/03/07/head-of-instagram-reveals-secrets-to-social-media-success/
- **Scelte fatte in cantiere (facili da cambiare nel copione):**
  - musica solo nel finale: sotto gli accordi coprirebbe le voci da riconoscere;
  - seme 16: la prima domanda è Sol minore → Sol maggiore e si muove la voce di mezzo (il sassofono, Si♭ → Si);
  - dopo la risposta si tocca Replay con le note visibili, per non lasciare 4 secondi di silenzio;
  - testi fra 286 e 1250 px dall'alto e lontani dal bordo destro, dove Instagram mette didascalia e pulsanti.
- **Da fare prima di pubblicarlo davvero:** citare i campioni (tonejs-instruments di Nicholas Brosowsky, licenza
  CC-BY 3.0) nella didascalia; nell'app si vedono ancora scritte in inglese (PLAY, REVEAL, «That's the one»).
- **Scartate:** intro con il logo (fa scorrere via); voce narrante (serve una voce vera e il video deve funzionare
  anche muto); musica per tutta la durata (copre le voci).
- **La farebbe rivedere:** i dati veri del Reel (quanti restano oltre i 3 secondi); un pubblico che non conosce
  gli accordi e non capisce la domanda; l'app che cambia il modo di scegliere le domande (il seme va ricercato).

## 2026-12-19 · ClearVoicing: video di presentazione generale

- **Richiesta di Lorenzo:** dopo il Reel sulla sfida «quale voce si muove?», un video di presentazione generale
  dell'app che faccia leva su ciò che il pubblico desidera e non ha ancora, anche con grafiche oltre le
  schermate, seguendo le pratiche di marketing consigliate.
- **Pubblico scelto (da confermare):** musicisti dilettanti e studenti che suonano a orecchio, trascrivono o
  cantano in un coro. Desiderano sentire l'armonia come chi «ha orecchio»; non hanno un modo per allenare
  proprio le voci interne. È il problema che Lorenzo ha descritto per sé e per i musicisti che conosce.
- **Struttura (37 s):** aggancio con domanda d'ascolto («Quante note senti?», accordi disegnati come una fascia
  unica che poi si apre in quattro voci) → problema senza colpa («senti la più alta»; «non è colpa tua», con la
  fonte) → quanto costa (suonare a orecchio, trascrivere, cantare in coro) → desiderio fatto sentire (ogni voce da
  sola, poi tutte) → guida (logo) → piano in tre passi con l'app vera → invito.
- **Motivo:** chi scorre Instagram di solito non conosce ancora né il prodotto né la soluzione; per lui si parte
  dal bisogno e non dalle funzioni (livelli di consapevolezza di Schwartz). Lo schema problema → agitazione →
  soluzione e il prima/dopo sono i più usati per gli annunci brevi delle app; il cliente è il protagonista e il
  marchio la guida che dà un piano (StoryBrand); si mostrano i benefici, non le schermate. Fonti (quasi tutte blog
  di agenzie e aziende del settore): https://www.shortform.com/blog/customer-awareness/ ·
  https://sovran.ai/blog/video-ads-for-mobile-apps · https://www.gravityglobal.com/blog/complete-guide-storybrand-framework ·
  https://www.adstellar.ai/blog/before-and-after-ad-examples · https://madgicx.com/blog/meta-ad-creative-best-practices ·
  https://cxl.com/blog/customer-interviews/
- **Il dato scientifico:** l'orecchio privilegia la voce più alta in una musica a più voci (Trainor e colleghi,
  Hearing Research 2014: https://trainorlab.mcmaster.ca/publications/pdfs/High%20voice%20superiority%20effect%20Hearing%20Research%202014.pdf).
  Il video non afferma di più: che le voci interne siano «le più difficili» non è dimostrato dalle fonti trovate,
  quindi non lo dice.
- **Scelte fatte in cantiere (facili da cambiare nel copione):**
  - esempio musicale: II–V–I in Do a quattro voci al pianoforte (le voci interne si muovono di mezzo tono);
  - musica solo dove non si ascoltano note, circa 8-10 dB sotto gli accordi;
  - il logo arriva a metà video (21 s): prima il bisogno. Le guide sugli annunci a pagamento consigliano il
    marchio nei primi secondi: se il video diventa un annuncio, è la prima variante da provare;
  - nessuna promessa di prezzo («gratis») né di tempi («in una settimana»): l'app ha un limite giornaliero e
    nessuno ha misurato i tempi;
  - copertina: la domanda con la fascia bianca (fotogramma a 2,6 s).
- **Scartate:** recensioni o numeri di utenti (non ce ne sono di veri); voce narrante (serve una voce vera e il
  video deve funzionare anche muto); intro con il logo.
- **La farebbe rivedere:** i dati veri (quanti restano oltre i 3 secondi e fino alla fine); un pubblico diverso da
  quello scelto (per esempio insegnanti o cori interi); commenti che mostrano che «Quante note senti?» non è
  chiaro.
- **Revisione dopo la prima visione di Lorenzo:** troppo testo che scorreva troppo in fretta. Misurato: 14 scritte
  su 17 restavano meno del tempo per leggerle due volte a 3 parole al secondo (regola delle guide sul testo nei
  video brevi: https://www.overseeros.com/blog/how-long-should-on-screen-text-stay-youtube ·
  https://www.ssw.com.au/rules/post-production-do-you-give-enough-time-to-read-texts-in-your-videos).
  Decisione: un titolo per scena, niente sottotitoli, niente schede di testo, niente nomi degli accordi e delle
  voci. Tolte le scene «Non è colpa tua» (con la fonte) e «Il resto ti sfugge» (suonare a orecchio, trascrivere,
  cantare in coro): il loro contenuto va nella didascalia del post (`video/didascalia.txt`). Il finale è logo e
  «Link in bio». Risultato: 34 s, 10 scritte, tutte leggibili in tempo; il controllo è `video/leggibilita.py`.
  Il silenzio di 2 s mentre la fascia si apre è ora riempito dalle quattro note dell'accordo, dal basso in su.

