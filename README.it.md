# CureMe

[English](README.md) | **Italiano**

Una piccola web app che tiene il conto delle tue terapie: cosa prendere, quanto, quando e a che punto sei. È pensata per i casi scomodi, come una dose che cala ogni pochi giorni.

CureMe è una PWA installabile, senza back-end. Tutto ciò che inserisci resta nel tuo browser, sul tuo dispositivo. L'interfaccia è disponibile in italiano, inglese e spagnolo.

<p>
  <img src="docs/screenshots/today.png" width="240" alt="Vista Oggi: le dosi del giorno in ordine di orario, con la posizione nella fase in corso">
  <img src="docs/screenshots/therapies.png" width="240" alt="Vista Terapie: un farmaco a scalare in tre fasi, ognuna nel suo riquadro con le dosi e lo stato">
  <img src="docs/screenshots/calendar.png" width="240" alt="Vista Calendario: un mese con un punto colorato per ogni farmaco">
</p>

*Le schermate mostrano l'interfaccia in inglese e usano dati inventati.*

## Funzioni

### Oggi

Mostra le dosi del giorno in ordine di orario. Tocca il cerchio per registrare una dose, oppure saltala. Ogni dose indica la posizione nella fase in corso («Dose 3 di 5, prese 2») e l'app avvisa quando il giorno dopo la quantità cambia. Le dosi degli ultimi 14 giorni non ancora registrate vengono segnalate.

Scorri di lato per passare al giorno dopo o a quello prima. Sulla riga dei giorni ti sposti di una settimana.

### Foto dei farmaci

<img src="docs/screenshots/photo.png" width="240" align="right" alt="Vista ingrandita: nome, quantità e foto della scatola e della compressa">

Puoi aggiungere fino a tre foto per farmaco, per esempio la scatola e la compressa, così nessuno prende quella sbagliata. La prima foto appare accanto a ogni dose. Toccala per vedere in grande il nome, la quantità e tutte le foto.

Puoi scattare una foto o sceglierne una esistente. Le foto vengono ridimensionate e ricodificate, il che elimina metadati come la posizione, e restano solo sul dispositivo.

<br clear="right">

### Guida iniziale

<img src="docs/screenshots/guide.png" width="240" align="right" alt="Guida, punto 2: come inserire una dose che cambia nel tempo">

Alla prima apertura una breve guida mostra come costruire una terapia, registrare una dose e ricevere i promemoria. Puoi saltarla e rivederla da **Altro**.

<br clear="right">

### Costruire una terapia, una domanda alla volta

<img src="docs/screenshots/editor-when.png" width="240" align="right" alt="Passaggio Quando: momenti della giornata, frequenza e anteprima del piano">
<img src="docs/screenshots/editor.png" width="240" align="right" alt="Passaggio Quanto: una dose che cambia nel tempo, con quantità e giorni di ogni passaggio">

Ogni farmaco si aggiunge in pochi passaggi:

1. **Che cosa:** tipo, nome e dosaggio.
2. **Quanto:** sempre la stessa dose, oppure una dose che cambia nel tempo. Per una dose a scalare aggiungi un passaggio per ogni quantità, con i suoi giorni. Vanno bene anche frazioni come `1/2` e `1/4`.
3. **Quando:** colazione, pranzo, cena, prima di dormire o un altro orario; ogni giorno, ogni tot giorni o in certi giorni della settimana.
4. **Controlla e salva:** il piano con le date vere e la quantità totale, da confrontare con la ricetta. Note, foto e scorta sono facoltative.

Quantità e giorni partono vuoti, così non confermi mai un valore che non hai scritto. Per modificare un farmaco, aprilo e cambia solo il passaggio che ti serve.

In **Terapie** ogni fase ha il suo riquadro, con quantità, date, stato e dosi. Le dosi prese hanno una spunta, quella di oggi è cerchiata, e quelle saltate o non registrate hanno un segno proprio. Le fasi con più di 14 dosi mostrano invece una barra di avanzamento.

L'ultima fase può essere senza fine. Nello stesso programma puoi inserire anche visite ed esami.

<br clear="right">

### Farmaci solo se serve

<img src="docs/screenshots/as-needed.png" width="240" align="right" alt="Farmaco solo se serve, con il massimo giornaliero e un avviso personale">

Registri il farmaco solo quando lo prendi. Puoi impostare un massimo giornaliero e scrivere un tuo avviso, che appare prima di ogni registrazione. Se superi il massimo, l'app chiede conferma.

<br clear="right">

### Scorta e riacquisto

<img src="docs/screenshots/refill.png" width="240" align="right" alt="Vista Oggi con l'avviso di riacquisto: compresse rimaste, prima dose scoperta e quante ne mancano per finire">

Se vuoi, indica quante compresse, capsule o gocce contiene una scatola e quante ne restano. CureMe scala la quantità esatta a ogni dose registrata, comprese metà e quarti.

L'app guarda avanti nel programma, cambi di fase inclusi, e avvisa prima che la scorta finisca. L'anticipo lo scegli tu: di partenza è di cinque giorni. Se quello che hai basta per finire la terapia, non c'è nessun avviso. I farmaci solo se serve non hanno un programma, quindi l'avviso arriva quando restano poche dosi.

Tocca **Ho ricomprato** per aggiungere una scatola. Anche il file per il calendario contiene un evento di riacquisto, calcolato sulla scorta del momento in cui lo crei.

<br clear="right">

### Lingua e tema

CureMe segue la lingua del browser e, se non è disponibile, usa l'inglese. Puoi cambiarla in **Altro**. Nomi, note e avvisi restano come li hai scritti.

Il tema segue quello del telefono, chiaro o scuro. Per averne sempre uno, sceglilo in **Altro**.

### Notifiche

<img src="docs/screenshots/notifications.png" width="240" align="right" alt="Vista Notifiche: promemoria divisi per giorno, con le dosi prese e quelle da registrare">
<img src="docs/screenshots/alert.png" width="240" align="right" alt="Avviso a schermo all'ora di una dose, con un pulsante per registrarla e uno per rimandare di 15 minuti">

All'ora di una dose, se l'app è aperta, compare un avviso a schermo con la foto, la quantità e un pulsante per registrarla. Se dai il permesso, arriva anche una notifica di sistema del telefono. Entrambi si ripetono ogni 15 minuti, per due ore al massimo, finché non registri la dose.

**Notifiche** elenca i promemoria scattati negli ultimi 30 giorni e permette di registrare le dosi rimaste indietro. Il numero sulla scheda e sull'icona dell'app conta quelle nuove.

Ad app chiusa non può arrivare nessun avviso, perché non c'è un server che invii le notifiche. Quando la riapri, l'elenco mostra i promemoria persi fino a sette giorni prima. Per gli avvisi ad app chiusa usa il file per il calendario, descritto più sotto.

<br clear="right">

### Installazione e aggiornamenti

<img src="docs/screenshots/version-and-updates.png" width="240" align="right" alt="Fondo della vista Altro: numero di versione, verifica degli aggiornamenti e novità delle versioni, aperte">

In **Altro** c'è il pulsante per installare l'app. Se il browser non lo permette, come su iPhone, trovi i passaggi da fare a mano.

Il numero di versione è in fondo ad **Altro**, accanto al pulsante **Verifica aggiornamenti**. CureMe controlla anche da sola all'avvio e quando ci torni dopo sei ore. L'avviso riassume cosa cambia, comprese le versioni che hai saltato. Una nuova versione si attiva solo quando tocchi **Aggiorna**, e i tuoi dati restano al loro posto.

Sotto il numero di versione, **Novità delle versioni** apre l'elenco completo dei rilasci.

<br clear="right">

### Promemoria e dati

<img src="docs/screenshots/reminders-and-data.png" width="240" align="right" alt="Vista Altro: guida, pulsante di installazione, file per il calendario e notifiche">

- **File per il calendario:** esporta un file `.ics` con tutte le dosi in programma da oggi in poi. Il calendario del telefono può così avvisarti anche quando CureMe è chiusa.
- **Copia dei dati:** salva e ripristina tutti i dati, oppure condividi una sola terapia, in un file JSON. Le foto sono incluse.

<br clear="right">

## Per iniziare

1. Apri il sito pubblicato dal telefono e installa l'app da **Altro**. Su iPhone fallo prima di inserire i dati, perché l'app installata può non vedere quelli inseriti in Safari.
2. Crea una terapia e segui i passaggi per aggiungere ogni farmaco, oppure importa un file.
3. In **Altro** crea il file per il calendario e importalo nel tuo calendario. Controlla che gli eventi abbiano l'avviso all'ora giusta.

Se poi cambi la terapia, elimina i vecchi eventi dal calendario e importa un nuovo file.

## Privacy

Non ci sono account, tracciamento o dati salvati su un server. I dati stanno in `localStorage` e le foto in IndexedDB: tutto è quindi legato a un solo browser e a un solo indirizzo web, e si perde se cancelli i dati del browser. Salva una copia ogni tanto.

I file esportati contengono dati sanitari e foto. `.gitignore` li esclude in base al nome, ma controlla prima di fare un commit.

## Sviluppo

HTML, CSS e JavaScript puri, senza dipendenze e senza build.

```sh
python3 -m http.server 8000
```

Poi apri <http://localhost:8000>.

| File | A cosa serve |
| --- | --- |
| `index.html`, `style.css` | Struttura della pagina e stili |
| `app.js` | Viste, moduli, salvataggio e notifiche |
| `core.js` | Date, fasi, calcolo delle dosi ed esportazione `.ics` |
| `i18n.js` | Testi dell'interfaccia in ogni lingua |
| `photos.js` | Ridimensionamento e salvataggio delle foto |
| `version.js` | Numero di versione, condiviso tra app e service worker |
| `changelog.json` | Novità di ogni versione, in ogni lingua |
| `sw.js` | Cache offline, aggiornamenti e azioni delle notifiche |
| `manifest.webmanifest`, `icons/` | Dati di installazione e icone |
| `README.md`, `README.it.md` | Questa guida, in inglese e in italiano |
| `docs/screenshots/` | Immagini usate nelle guide |

### Pubblicare una versione

Aumenta `APP_VERSION` in `version.js` a **ogni** rilascio. Le app installate usano i file nella loro cache: senza un numero nuovo restano alla versione vecchia. Poi aggiungi in cima a `changelog.json` una voce con lo stesso numero, da cui provengono sia l'avviso di aggiornamento sia l'elenco delle novità. Se aggiungi o togli un file dell'app, aggiorna anche `FILES` in `sw.js`.

Per lo stesso motivo, durante lo sviluppo attiva **Update on reload** negli strumenti del browser per i service worker.

Se cambia una funzione, aggiorna entrambe le guide.

L'app prima si chiamava CareMe. Nel codice i nomi dell'archivio, della cache e dei tipi di file restano `careme` di proposito: cambiandoli, le app installate perderebbero l'accesso ai dati.

### Aggiungere una lingua

Copia un blocco in `i18n.js`, traducilo e aggiungilo a `LANGS`. Fai lo stesso con le voci di `changelog.json`: quelle mancanti appaiono in inglese.

### Messa online

Servi la cartella principale del repository in HTTPS da un qualsiasi host statico. Su Cloudflare Pages non scegliere alcun framework, lascia vuoto il comando di build e imposta `/` come cartella di output. Funziona anche GitHub Pages, dal branch `main` e dalla cartella principale.

## Avvertenza

CureMe ripete ciò che inserisci. Non verifica dosi o interazioni e non sostituisce il parere del medico o del farmacista.
