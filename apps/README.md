# App di intonazione

Ogni app è una cartella con la sua pagina (`index.html`), le icone e il manifest per "Aggiungi a Home".
Gli indirizzi corti sono definiti in `vercel.json`.

| App | Indirizzo | Cartella |
|---|---|---|
| Rullo intonazione: rullo di pianoforte e gioco "prendi la nota" | https://clearvoicing.vercel.app/rullo | `apps/rullo` |
| Sirena: la cometa da far volare con la voce | https://clearvoicing.vercel.app/sirena | `apps/sirena` |
| Canta con Lu: percorso per bambini | https://clearvoicing.vercel.app/bimbi | `apps/bimbi` |
| Prova della settimana: prova di intonazione da fare a ogni lezione, sempre uguale | https://clearvoicing.vercel.app/prova | `apps/prova` |
| Test microfono | https://clearvoicing.vercel.app/test-microfono | `apps/test-microfono` |

Il codice audio comune a Rullo, Sirena, Canta con Lu e Prova della settimana sta in `apps/shared/voce.js` (servito come `/shared/voce.js`):
contesto audio e sessione dell'iPhone, microfono, rilevamento della nota, note di riferimento, voce che canta le sillabe
e rilascio dell'audio quando l'app va in background. Una correzione fatta lì vale per tutte e tre; ogni app tiene
solo i suoi suoni e i suoi parametri (volume, soglia del microfono, nota più grave da cercare).
L'elenco delle versioni di ogni app, con date e novità, sta in `apps/shared/versioni.js` e si legge in fondo alle
impostazioni (Sirena), all'Area adulti (Canta con Lu) e alla scheda del gioco (Rullo): a ogni rilascio si aggiunge
una voce in cima alla lista dell'app.
Le prove automatiche stanno in `apps/tests/` e si lanciano con `node apps/tests/run.js` (circa due minuti, nessuna
dipendenza). Controllano il rilevamento della nota con voci sintetiche, compresi i due errori già capitati (salti
all'ottava sopra, voci ruvide lette un'ottava sotto), la lettura dei brani ABC e MIDI, l'elenco delle versioni e le
pagine, e la misura dei tratti di Sirena (una nota cantata 34 cents sotto deve risultare 34 cents sotto). Se c'è
Playwright aprono anche le app in un browser con un microfono finto. Vanno lanciate prima di ogni
rilascio che tocca `apps/`.
In Sirena la logica dei tratti (misura nota per nota, scelta dei disegni della sessione, tappe del percorso,
medie per settimana) sta in `apps/sirena/tratti.js`, senza niente del browser dentro: così le prove la esercitano
con voci sintetiche di cui si conosce l'intonazione vera.
Nella Prova della settimana la prova (frasi dei due livelli, nota di casa, misura nota per nota, punteggio, storico,
copia di sicurezza) sta in `apps/prova/prova.js`, anche lei senza niente del browser. La prova è congelata: le prove
automatiche ne tengono una copia e falliscono se cambia, perché i numeri di settimana in settimana si confrontano solo
se la prova resta identica. Allievi e prove restano nella memoria di Safari sull'iPhone, con la copia di sicurezza in un
file. Dalla schermata Home si apre in Safari, con la barra degli indirizzi, e non a tutto schermo: a tutto schermo
l'iPhone spesso blocca il microfono (vedi `docs/decisioni.md`).
Il test del microfono resta a sé, per poter diagnosticare l'audio anche se il codice comune avesse un problema.

I vecchi indirizzi (`/pitch-roll.html`, `/bimbi.html`, `/mic-test.html`) rimandano a quelli nuovi.
L'app principale ClearVoicing resta in `WebVersion/` ed è servita da `/`.
