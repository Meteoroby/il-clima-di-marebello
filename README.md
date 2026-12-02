# Meteoroby · Il clima di Marebello — GitHub Pages

Edizione indipendente con acquisizione automatica, derivata dalla dashboard v8 del 27 novembre 2026.

## Prima della pubblicazione

Non richiede ChatGPT: la visualizzazione è statica, l'acquisizione è eseguita da GitHub Actions. Il CSV iniziale conserva le osservazioni curate fino al 24 novembre 2026; il primo controllo in GitHub recupera automaticamente le giornate successive che risultano effettivamente verificabili. I dati del servizio persistente della dashboard privata e le importazioni personali non sono inclusi. Non vengono sintetizzati valori per colmare lacune. Verificare le condizioni e le attribuzioni delle fonti prima di redistribuire gli archivi.

**Attenzione:** GitHub Pages è un hosting statico. Su un normale sito Pages tutti i file pubblicati, compresi i CSV, sono consultabili; il repository privato da solo non rende privato il sito Pages. Se si desidera mantenere riservato l'archivio, non attivare Pages per questa copia. Il pannello amministratore va conservato separatamente e servito da un backend con autenticazione e controllo dei ruoli.

## Pubblicazione e attivazione (una sola volta)

1. Estrarre lo ZIP. Caricare nella radice del repository dedicato **tutti** i file e le cartelle, inclusi `.github/workflows/marebello.yml` e `.nojekyll` (sono elementi nascosti sul Mac: usare `Cmd + Shift + .` per mostrarli). Il ramo principale può chiamarsi `main` o avere un altro nome, purché sia quello predefinito.
2. In **Settings → Pages → Build and deployment → Source**, selezionare **GitHub Actions**, non “Deploy from a branch”. Non creare un secondo workflow Pages.
3. Verificare in **Settings → Actions → General** che GitHub Actions sia abilitato e che il workflow possa scrivere nel repository (`contents: write`). Il workflow richiede anche i permessi standard Pages per la pubblicazione. Non occorrono password, chiavi API o token personali. Se una regola di protezione impedisce all'azione di effettuare un commit sul ramo predefinito, va definito un flusso compatibile con tale regola, senza rimuovere tutele necessarie.
4. Aprire la scheda **Actions**, scegliere **Aggiorna e pubblica Meteoroby** e premere **Run workflow** sul ramo predefinito. Attendere i due job `update` e `deploy`; in Settings → Pages viene mostrato l'URL pubblico.
5. Controllare l'ultimo giorno validato, l'ultimo tentativo e l'esito sulla dashboard. Il primo aggiornamento non deve essere dichiarato riuscito se la fonte non restituisce le osservazioni necessarie.

## File

- `index.html`: interfaccia della dashboard, con confronti annuali, grafici, tooltip, indici climatici e fonti.
- `style.css`: tema blu e azzurro, layout responsivo.
- `app.js`: interfaccia, caricamento dei CSV, grafici e importazioni locali.
- `core.js`: calcoli, controlli di copertura, anomalie, indici e profili climatici.
- `data/`: osservazioni e riferimenti climatologici con metadati.
- `scripts/source.mjs`, `scripts/update.mjs`: estrazione e controlli con la metodologia del Worker privato; `scripts/update.test.mjs`: test di copertura incompleta, recupero, duplicati, fuso e conservazione dello storico.
- `.github/workflows/marebello.yml`: pianificazione, salvataggio persistente e pubblicazione.

Per una prova sul Mac senza pubblicare nulla, aprire il Terminale nella cartella estratta e avviare `python3 -m http.server 8000 --bind 127.0.0.1`, poi visitare `http://127.0.0.1:8000/`. Il doppio clic su `index.html` può non funzionare per le restrizioni del browser sui moduli JavaScript e sulle richieste ai CSV locali. Terminare il server con Ctrl+C.

## Aggiornamenti e accessi

Il controllo automatico è programmato alle **07:30, 12:30 e 17:30, ora italiana**, con eventuali ritardi del servizio GitHub. Può essere avviato anche manualmente. Legge esclusivamente i report e l'archivio semiorario MeteoSystem: la richiesta copre esplicitamente i tre giorni da D-1 a D+1, affinché le 00:00 del giorno seguente siano acquisite anche al cambio di mese o di anno. Valida le giornate concluse con 48 intervalli univoci in chiusura dalle 00:30 del giorno alle 00:00 del successivo, coerentemente con il report NOAA; il cambio ora richiede verifica manuale. Riprova i giorni recenti mancanti e recupera progressivamente anche le lacune più vecchie dopo il 24 novembre 2026. Conserva lo storico originario e i record già validati senza riscriverli o duplicarli.

Un unico commit conserva i dati verificati, i metadati e un log meteorologico degli ultimi 60 controlli. Lo stesso workflow pubblica direttamente l'artefatto Pages aggiornato. I giorni parziali (es. 44/48) restano da verificare: l'ultimo tentativo può quindi essere più recente dell'ultimo giorno validato. Nessun dato stimato. Le serie storiche di Rimini-Miramare e le normali climatiche restano snapshot documentati.

**V1.0.2 – archivio unico.** GitHub è la singola autorità per l'acquisizione e la validazione climatologica di Marebello. Ogni esecuzione genera `data/archive-bundle.json` nell'artefatto Pages: CSV e metadati della medesima generazione, release visibile e checksum SHA-256. La dashboard pubblica e quella riservata leggono questo stesso snapshot; la seconda conserva una copia verificata di emergenza e non interroga più MeteoSystem. Il file generato non è una seconda fonte né va committato. In assenza della fonte si mantengono le lacune e lo storico, senza stimare. **Procedura di release:** ogni modifica funzionale o rettifica incrementa la versione `app-release` in alto a sinistra su entrambe le edizioni; verificare la parità e la pubblicazione, senza modificare automaticamente la release a ogni aggiornamento ordinario dei dati.

**V1.0.3 – compatibilità della sincronizzazione riservata.** La copia riservata richiede lo snapshot HTTPS attraverso la modalità di reindirizzamento `manual` e rifiuta esplicitamente le risposte di redirect, senza seguirle e senza inviare credenziali alla fonte pubblica. Il controllo del checksum, la conservazione dello storico e le verifiche di completezza restano invariati. Le due edizioni adottano la stessa release.

La scheda Actions permette di verificare eventuali ritardi, disattivazioni della pianificazione e problemi di pubblicazione. In caso di interruzione, riabilitare il workflow e avviare un controllo manuale. La disponibilità della fonte e la riuscita del deploy sono condizioni necessarie per l'aggiornamento pubblico. Per una prova manuale locale con Node.js 22 o più recente: `node --test scripts/update.test.mjs` e `node scripts/update.mjs` (quest'ultimo aggiorna soltanto i file di questa copia).

Gli archivi aggiunti tramite l'interfaccia vengono conservati nel browser del singolo dispositivo, non nel repository.

La dashboard riservata attualmente operativa e la relativa amministrazione rimangono separate presso l'hosting originario. Per la gestione degli accessi, il curatore entra nella propria area riservata autenticata. Non pubblicare i file del pacchetto dei sorgenti riservati in GitHub Pages.
