# AI Implementation Memory & Context

Questo documento traccia le decisioni architetturali, i bug fix critici e le scelte implementative fatte durante lo sviluppo. 
**Regola per l'AI:** Prima di proporre refactoring pesanti o sovrascrivere funzioni in `main.js` o `music_engine.js`, controlla questa lista per evitare di sovrascrivere (regressione) soluzioni costruite nei prompt precedenti.

## 1. Music Engine - Pedagogical Voice Leading (`music_engine.js`)
- **Cost Function Avanzata**: L'algoritmo non usa solo la distanza euclidea. Applica penalità per le quinte/ottave parallele (cost += 50), penalizza salti eccessivi del Soprano (Lead) all'interno di una progressione, e premia i moti contrari nella risoluzione del tritono. *Non semplificare la cost function tornando alla semplice media matematica.*
- **Pedagogical Enharmonic Anchoring**: L'ortografia delle note (flat/sharp) alterate di un accordo (es. dominant #5/#9) viene forzata a coincidere con le note della Tonalità Globale attiva. Se l'armatura di chiave di Do minore prevede Eb, e l'algoritmo calcolerebbe un D# per il dominante G7#5, il codice la sovrascrive a Eb per evitare salti di *flip-flop* visivo.
- **Smart Jazz Density Manager**: Quando un accordo genera più di 4 voci nell'upper structure, anziché svuotare incoscientemente dalla fondamentale le triadi strette, elimina le note assecondando le regole d'arrangiamento: prima rende l'accordo *rootless*, se fallisce elimina la *Quinta Giusta*. Mantiene sempre intatte le Guide Tones (Terza e Settima).

## 2. Top-Down Semantic Indexing (Metodo Jazz)
- **Outer Shell Semantic Allocation**: L'allocazione non è casuale: definisce l'Outer Shell dell'accordo agganciando rigorosamente il Lead (Soprano) all'indice fisso `voiceIdx = 6`. E la voce più bassa dell'upper structure all'indice `voiceIdx = 3`. Se le voci sono solo 3 o 2, i "buchi" cadono matematicamente sulle voci interne (4 o 5), mantenendo sempre coerenti i profili d'azione estremi sulla grafica.
- **Aggiornamento UI (`main.js` & `gui.js`)**: I bottoni in `gui.js` ("Bass", "2nd", "Lead" ecc.) interrogano esplicitamente `voiceIdx` tramite un `Set` condiviso su tutta la durata della progressione, mostrandosi solo se presenti, ed eliminando l'index lookup fallace. Entrambi i sistemi di chiamate in `main.js` (sia iniziale che per il replay) non fanno override forzato sui bottoni errati.

## 3. Continuità di Stato (`_prevV`) (`main.js`)
- Il loop responsabile della generazione della progressione armonica usa una variabile _mutabile_ `let _prevV = null;` che viene aggiornata col return di ogni ciclo per inanellare correttamente il voice leading senza spezzarlo. *(In passato venne introdotto un bug dove era perennemente passata come `null` bloccando l'orizzontalità melodica).*

## 4. UI e Autoresizing (`main.js`, `gui.js` & `coach.js`)
- **App Onboarding / Tour**: Il tutorial iniziale (Gestito da `coach.js`) NON usa `window.onload`, in quanto scatenerebbe i tooltip dietro (o attraverso) lo Splash Screen. Invece, espone `window._coachAutoStart()` che viene chiamato in `main.js` solo quando l'utente chiude attivamente lo Splash Screen (`#start_overlay`).
- **Pulsanti Troncati (Mobile Portrait)**: La funzione `createAnswers` analizza la stringa multiriga (divisa da `\n`) tenendo conto di _entrambe le righe_ per calcolare il `maxLen`, e scala agilmente il `font-size` a 10px / 12px con un `break-word` per impedire ai bottoni di overfloware sul display del telefono.
- **Armatura di Chiave Scomparsa (Primo Esercizio)**: Quando il canvas viene ridimensionato (per l'ingresso dei tasti _Solo_ nel DOM o l'attivazione della modalità _FullScreen_), il `ResizeObserver` può entrare in race condition col canvas. Per questo motivo in `main.js -> startNewChallenge` il rendering iniziale della chiave usa `requestAnimationFrame` dopo tutte le modifiche visive, stabilizzando la corretta visualizzazione delle alterazioni dal primissimo accordo.

## 5. PWA Caching Strutturale & File Versioning (`index.html`)
- **Version Bumping Obbligatorio (v58 Corrente)**: A causa del Service Worker ostile e del caching aggressivo imposto dall'architettura PWA per massimizzare la resa offline, ogni manipolazione strutturale su file JavaScript (`main.js`, `supabase-client.js`, ecc.) **DEVE** essere accompagnata da un incremento del parametro `?v=XX` su TUTTI gli script importati in `index.html`. Attualmente il progetto si trova fisicamente alla versione **v58**.
- **Splash Screen Versioning**: In `index.html`, c'è un tag `<p style="font-family:monospace;">VERSION X.Y.Z</p>` nell'overlay di start. Deve sempre rispecchiare fedelmente l'ultimo macro-avanzamento e la build corrente (es. `1.5.0 (v58)`) in modo da accertarsi visivamente, appena aperta l'app, di non essere bloccati in una build cache obsoleta.

## 6. Contenuti, risposte e Smart Practice (`content.js`, `adaptive.js`, `tests/`)
- **Contenuti fuori da `main.js`**: livelli, stili, progressioni, trasposizione e scelta delle risposte stanno in `js/content.js` (`window.CVContent`), senza DOM, così i test li caricano in Node.
- **Risposte eque**: `pickQualityOptions` sceglie PRIMA l'insieme delle risposte e POI quella giusta a caso al suo interno. Non tornare a "le prime tre sbagliate della lista": al livello 3 rendeva la risposta deducibile senza ascoltare in circa metà delle domande.
- **Dati della domanda**: qualità, fondamentale e progressione si salvano da `window.currentChallengeMeta`, scritto quando si genera la domanda. Non ricavarli dal simbolo con una regex (la vecchia leggeva maj7, m7 e m7b5 come "m" e la fondamentale di Cmaj7 come "Cmaj").
- **Smart Practice**: il calendario del ripasso sta sul telefono (`cv_srs_v1`), funziona offline e con il database in pausa; un errore torna dopo 90 secondi. La copia online (`weak_spots`) serve solo al pannello insegnante e non viene mai riletta. L'interruttore è `cv_adaptive_enabled` (acceso se mai spento) e il menu lo rispecchia.
- **Test**: `node WebVersion/tests/run.js` (nessuna dipendenza) controlla grafia, voicing, lettura degli accordi, equità delle risposte e Smart Practice. Va lanciato prima di ogni rilascio che tocca questi file.

## 7. Oggetto domanda, esercizi come moduli e Percorso a tappe (v138)
- **Una domanda = un oggetto**: tutto quello che riguarda la domanda sullo schermo sta in `window.cvChallenge` (forma descritta in `js/exercises/common.js`). Non reintrodurre variabili globali sparse (`currentSymbol`, `currentProgression`, `currentKeyContext`, `correctAnswerText`…): sono state tolte.
- **La tonalità è un parametro**: `musicEngine.generateVoicing(symbol, baseOctave, drop2, prev, keyContext)`. Non leggerla da una variabile globale.
- **Esercizi come moduli**: `js/exercises/chord.js` e `progression.js` espongono `generate(config, env)` ed `evaluate(challenge, answer)`, senza DOM. Un nuovo tipo di esercizio è un nuovo file con la stessa interfaccia, registrato in `window.CVExercises`, più il suo `<script>` con `?v=` in `index.html` (niente moduli ES: si importerebbero senza `?v=` e resterebbero vecchi in cache).
- **Un solo punto registra le risposte**: `recordAnswer` in `main.js` aggiorna mappa dei progressi, Smart Practice, tappa del percorso e database dagli stessi dati.
- **Percorso**: `js/curriculum.js` contiene i percorsi (Generale, Chitarra) e le tappe come dati, il criterio di sblocco (85% sulle ultime 20, ogni elemento almeno 3 risposte e al 70% sulle ultime 10) e i progressi in `cv_path_v1`. La modalità si sceglie nel foglio Esercizio ed è ricordata in `cv_play_mode`; chi apre l'app per la prima volta parte dal Percorso, chi la usava già resta nella modalità libera.
- **Progressioni**: ogni livello deve avere almeno 4 progressioni per ogni numero di accordi (e per modo, nello stile Chitarra), altrimenti le risposte sbagliate arrivano da altri livelli e la giusta si indovina. Il test "le risposte sbagliate vengono sempre dallo stesso livello" lo controlla.

## 8. Ascolto al buio (v139)
- **Le note compaiono dopo la risposta**: finché `cvChallenge.notesVisible` è falso, `gui.drawPitches` disegna solo pentagramma e armatura, e i pulsanti Solo hanno nomi di posizione (Bass, Voice 2, Top), non di grado. *Non rimettere note o gradi in vista prima della risposta*: con «b3» sotto un pulsante Solo, «maggiore o minore?» si leggeva invece di ascoltarlo, e tappe e ripasso misuravano la lettura.
- **Un solo punto decide se le note si vedono**: `gui.notesHidden()`. `showNotes(ch)` in `main.js` le fa comparire (alla risposta, con REVEAL, con «Mostra le note»).
- **«Mostra le note» è un aiuto dichiarato**: mette `cvChallenge.aided = true`. `CVExercises.counts(challenge)` dice se una risposta vale: con l'aiuto si mostra giusta o sbagliata e fa avanzare la sessione, ma `recordAnswer` non la scrive nella mappa dei progressi, in Smart Practice né nella tappa; online va con `used_reveal = true`.
- **La scheda sul pentagramma** (`#staff_veil`) mostra `cvChallenge.prompt`, la domanda in parole: ogni tipo di esercizio la scrive in `generate`.
- **Prove nel browser**: `tests/browser.js` apre la pagina vera con un motore audio finto (nessun suono, nessuna rete) e la usa con tocchi veri. `tests/run.js` le lancia se c'è Playwright.
- **Senza la libreria del database l'app parte lo stesso**: il `dbClient` di ripiego in `supabase-client.js` deve avere tutti i metodi che `main.js` chiama senza controllare `isReady` (`init`, `getEnergy`).

