# CareMe

PWA per programmare terapie e ricordare le somministrazioni. Senza back-end: i dati restano nel browser (localStorage).

- Farmaci a orari fissi, con dosi che cambiano a fasi (per esempio a scalare)
- Farmaci solo se serve, con massimo giornaliero; visite ed esami
- Conteggio delle dosi prese per ogni fase
- Esportazione dei promemoria per il calendario (`.ics`), copia e ripristino dei dati

Le notifiche dell'app arrivano solo mentre è aperta. Per i promemoria ad app chiusa si usa il file per il calendario.

## Pubblicazione

File statici, nessuna build: si pubblica la cartella principale. Serve HTTPS.

In locale: `python3 -m http.server 8000`

Quando cambi l'elenco dei file, aggiorna `FILES` e il numero di versione di `CACHE` in `sw.js`.

## Avvertenza

L'app ricorda ciò che inserisci. Non verifica dosi o interazioni e non sostituisce il medico.
