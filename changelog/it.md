## [1.13.1] — 2026-12-20

### Foto profilo
- Le foto di TikTok tornano a comparire negli overlay: ora arrivano dal messaggio stesso della diretta.
- Anche i Super Chat di YouTube mostrano la foto.

### Connessione e account
- Se Windows non ha un browser predefinito, l’accesso si apre in Edge.
- Ricollegare Twitch o Kick ora rinnova la connessione; prima non faceva nulla.
- Nelle Impostazioni c’è un nuovo pannello **Telemetria**: mostra lo stato e il tuo ID di installazione e permette di recuperare la credenziale con un codice di supporto.

### Correzioni
- Corretta una chiusura inaspettata quando si disconnette YouTube.
- Corretto l’errore nel trascinare l’anteprima di un overlay.
- Corretti errori nella lettura di alcuni messaggi di TikTok.
- Se il servizio vocale non risponde, l’app aspetta meno e passa al messaggio successivo.
- La ricerca degli aggiornamenti non fallisce più quando GitHub non risponde: usa l’ultimo elenco ottenuto.
- La segnalazione di bug include i tuoi canali collegati, anche se non sei connesso.
- La scheda dell’overlay follower indica quali piattaforme inviano l’avviso.

### Voce
- Il volume della voce ora arriva al 200%: il pulsante **Aumenta volume** apre l’intervallo da 101 a 200% (oltre il 100% può distorcere).

### Suggerire idee
- Il modulo dei suggerimenti non chiede più il tuo Discord né la tua email.
- È obbligatorio solo spiegare l’idea, con almeno 40 caratteri; «Quale problema vuoi risolvere?» ora è facoltativo.
- Se l’idea è troppo corta, un avviso nostro sotto il campo (nella tua lingua) sostituisce quello del browser.

### Editor canvas e overlay
- I livelli si spostano con le frecce della tastiera (di 10 in 10 con Shift) e si allineano con le guide durante il trascinamento.
- Nuova categoria **Obiettivi**, con l’obiettivo follower (solo TikTok).
- **Prova** ora mostra gli avvisi sul canvas, non solo il suono.
- I design .epik si selezionano in base alle dimensioni di ciò che disegnano.
- Le scorciatoie da tastiera per cambiare scena rispondono in modo più affidabile.
- Chiudendo l’app, l’overlay aperto in OBS non si svuota più né resta su una pagina di errore.
- Nascondere, rimuovere o riordinare un livello non ricarica più gli altri in OBS.
- Esportando una scena si includono GIF e suoni, e una scena importata ha subito il link per OBS.
- Correzioni ad annulla, ripristina, elimina e sposta livelli, e alla chiusura dell’editor.

## [1.13.0] — 2026-12-15

### Winter Season
- Nuova stagione invernale, attiva dal 1° dicembre al 15 gennaio: un pulsante nella barra del titolo, un annuncio di benvenuto e una finestra dedicata all’evento.
- **Pass delle missioni**: 9 missioni che danno monete: seguire TikLiveTTS su TikTok, iscriversi su YouTube, entrare su Discord, trasmettere per 4 e 8 ore, usare 3 skin diverse, fare multistream, far leggere al TTS 100 messaggi della chat e riprodurre 15 canzoni richieste dalla chat.
- Il follow su TikTok viene verificato davvero in una finestra dentro l’app, anche se prima non ci seguivi. YouTube e Discord si aprono nel tuo browser e contano quando premi il pulsante.
- **Lucky Drop**, **Mystery Ball** e **Shop** con la collezione pan di zenzero: Palla di neve, Albero di luci, Chat di pan di zenzero e Cassetta di pan di zenzero.
- **Coin Bank**: compra monete con Polar. Il tuo saldo e i tuoi acquisti sono legati al tuo account.

### Impostazioni degli overlay
- Le impostazioni di ogni overlay ora sono in 5 sezioni a fisarmonica: Generale, Aspetto, Animazioni, Posizione e Avanzate.
- Nuova modalità **Base / Avanzata** in tutti gli overlay.
- L’**editor canvas** unificato ora è disponibile per tutti.

### Impostazioni vocali
- Riorganizzate in 5 schede: Voce, Avvisi e frasi, Filtri, Scorciatoie e Donazioni.
- Nuovo design dei **Filtri della lingua**.

### Negozio, chat e piani
- **Browser** come plugin dello store, che puoi aggiungere alla barra laterale, e pulsante Browser nelle azioni rapide della chat dal vivo.
- Rinnovati il modale degli abbonamenti e il banner Pro della chat.

### Connessione e account
- TikTok: se scrivi un nome visualizzato al posto dell’@utente, l’app lo rifiuta e ti avvisa; un canale senza diretta viene segnalato come tale; riprova da sola se la prima connessione cade.
- Kick: il collegamento ora richiede il permesso di lettura del canale che mancava.
- Niente più disconnessioni fantasma, e ora c’è un limite ai tentativi di accesso.
- Il tutorial iniziale parte dopo l’accesso o la registrazione.
- Se un aggiornamento si interrompe, l’app ricrea da sola i collegamenti che mancavano.

### Un solo link OBS per tutte le tue scene
- **Copia il link per OBS** ora permette di scegliere tra **«Tutte le mie scene in una sola sorgente»** (consigliato), che mostra la scena attiva e cambia con una scorciatoia da tastiera senza toccare OBS, e **«Solo questa scena»**.
- Assegna una scorciatoia da tastiera a ogni scena con il clic destro. La prima volta che copi il link compare una guida passo passo, e puoi rivederla con **«Guarda il tutorial»**.
- Le scorciatoie salvate sono pronte ogni volta che apri l'app, senza entrare nell'editor, e accettano più tasti modificatori (per esempio **Ctrl+Shift+1**).

### Transizioni tra le scene
- Nuovo accordion **«Transizioni tra scene»** nell'editor, con 56 transizioni: scorrimenti, zoom, rotazioni, tendine, 34 in stile OBS (Orologio, Acquerello, Zigzag…), **dissolvenza a colore** e **stinger** con immagine o video.
- Regola durata, colore e **inverti animazione**, e guarda l'**anteprima** in una scheda flottante accanto all'accordion.
- Lo stinger si sceglie dalla tua libreria **Media** (o si carica lì stesso) o con l'URL di un video.

### Scene ed editor
- Ogni scena conserva il proprio design. Esporta le scene in un file (o uno per scena) e importale in un altro account.
- Un overlay posto sopra una foto o un video a schermo intero ora si può selezionare e spostare, e il trascinamento non va più a scatti.
- **Copri la tela** adatta una GIF o un'immagine a tutta la tela, e la dimensione totale non ha più limite.
- **Overlay di tastiera e mouse** personalizzabile: aggiungi o rimuovi tasti (fino a 20), cambia la larghezza, usa i preset (WASD, MOBA, FPS…) o salva i tuoi, e metti il mouse a sinistra.

### Correzioni
- La finestra di pagamento di Polar si chiude da sola al termine.
- Il Lucky Drop mostra il wallpaper vinto.
- La pagina di conferma di Google non promette più di chiudersi da sola.
- L'avviso di **condivisione** di TikTok ora mostra la foto profilo.
- Le scorciatoie con **Shift + numero** (Shift+1) ora si possono assegnare, e una modifica rifiutata non lascia più la scena senza scorciatoia.
- Corretti testi che apparivano con «?» in diverse lingue.

### Videos de YouTube
- [Guarda il video delle novità](https://youtu.be/ghTy9olrfiw)

## [1.12.0] — 2026-10-21

### Accesso e registrazione
- Schermata di accesso ridisegnata, con immagine di sfondo e testi nuovi.
- **Accedi**: entra con Google in un clic oppure scegli **«Email»** per usare email e password nella stessa scheda.
- **Crea account**: la registrazione è solo con Google e richiede un **nickname unico**, il tuo nome da creator, che nessun altro può usare.

### Finestra «Il mio account»
- Cliccando sulla tua email o su **Il mio account** nel menu dell’account si apre una finestra dedicata con menu laterale, invece di cambiare schermata.
- **Profilo**: cambia foto e banner, modifica il nickname con un clic, collega Google, esci o elimina l’account da un unico posto.
- **Fatturazione**: il tuo piano con la data di rinnovo, il metodo di pagamento, lo storico delle fatture con download in PDF e l’opzione per annullare il piano, tutto in un’unica schermata.
- **Accessibilità**: dimensione del testo (Normale, Medio, Grande, Molto grande), riduci il movimento negli overlay, TTS con voce lenta e alto contrasto. Le modifiche si applicano subito.
- **Aiuto** apre direttamente il nostro Discord.
- La finestra si adatta alle dimensioni dell’app, si ingrandisce quando la massimizzi e non copre i pulsanti della finestra.

### Modifiche
- Le impostazioni di accessibilità passano dalle Impostazioni avanzate a **Il mio account → Accessibilità**.

## [1.11.2] — 2026-10-09

### Moderazione della chat
- Nuovo motore **Rust Chat Guard**, attivo di fabbrica in modalità osservazione (non blocca nulla, registra solo cosa avrebbe filtrato).
- Nuovo blocco **«Moderazione della chat»** nelle Impostazioni: livello, lingue, parole consentite, parole bloccate e stato del motore.
- Le lingue del filtro **seguono la lingua della voce** del TTS automaticamente.
- Popup dei **messaggi bloccati** dal badge della coda (bloccati, parole e coda TTS).
- Gestione delle parole bloccate unificata e **salvata per account** (si migra da sola dal formato precedente).
- Il filtro rispetta i verdetti del guard e le azioni di moderazione si salvano all'istante.
- Nuovo filtro del **testo senza senso** (tasti a caso come «asdfghjkl;»): se qualcuno ne manda diversi di fila, il messaggio si vede in chat ma non viene letto. È attivo di fabbrica e puoi cambiarlo in «Solo avviso» o «Spento» in Impostazioni > «Moderazione della chat». Non silenzia mai nessuno: lo decidi tu. I messaggi con parole vere, risate (`jajaja`, `wkwkwk`, `ㅋㅋㅋ`), emote o link non vengono segnalati.
- Nel popup dei messaggi bloccati, quelli di testo senza senso hanno un pulsante **«Silenzia utente»** se vuoi fermare lo spammer.
- **Importa parole bloccate** da un file `.json`, con una procedura in 3 passi: «Formato» (esempio pronto da copiare), «Importa» (trascina o scegli il file) e «Conferma» (quante sono nuove e un'anteprima). Le parole si aggiungono alla tua lista attuale, non la sostituiscono.

### Overlay di OBS
- Nuovo **overlay degli spettatori di TikTok** con personalizzazione, anteprima e pulsante di prova.
- Chat, Top Likers e **Top Donatori** con impostazioni complete da «Personalizza»; avatar, ruoli (moderatore/abbonato) e anello con bolla della piattaforma sull'avatar.
- **Anteprima con dati di esempio** senza bisogno di essere connessi (chat con le 4 piattaforme, avvisi fissi).
- Avvisi di Follow/Share semplificati e colore d'accento in Top Likers. Rimosso lo sfondo personalizzato.

### Canali
- **TikTok con sessione persistente per account**: login/logout dentro «Aggiungi canale», avviso di sessione scaduta e tutorial che spiega il login.
- Riconnessione molto più stabile: si riprende quando cambia la stanza, controlla con doppio segnale per non riconnettere le live tranquille e riprova Twitch e YouTube dopo i silenzi.
- I tentativi di connessione dei canali si conservano tra un tentativo e l'altro.
- Avvio più veloce (il client di TikTok si carica solo quando serve).

### Account e piani
- Pulsante **Elimina account** nel profilo, con password e conferma scrivendo la parola.
- Selettore **mensile / annuale** e cambio di intervallo dall'account; il popup dei piani e il checkout si aprono sul mensile.
- Banner di upgrade a Pro sotto la barra «Legge» (solo piano Free), banner a rotazione in chat e finestra del codice sconto.
- Finestre di **donazioni** e di **annullamento di Pro** ridisegnate; video demo delle funzioni Pro; **Clips** diventa una funzione Pro con la sua demo.
- Il pulsante per migliorare il piano apre il confronto dei piani; il popup non appare più all'avvio.
- Paywall del pannello mobile e pannello mobile con badge Pro e menu account.

### Note legali e privacy
- **Termini e Informativa sulla privacy v2.1** (con traduzione in inglese).
- L'installer chiede di accettarli a ogni installazione e aggiornamento; senza accettarli non partono telemetria, analisi né segnalazione errori.
- I termini vengono mostrati alla registrazione.

### Interfaccia
- **Voce e audio** ridisegnato in 3 schede, adattabile alla larghezza della finestra.
- **Scorciatoie da tastiera in schede**: TTS e chat, Musica e Generale.
- Icone SVG al posto dei simboli nelle Impostazioni, feedback al clic e Canali con stili unificati.
- Effetti evento e avviso di connessione non riuscita.
- Novità con video di YouTube incorporato.
- Connessione dell'agente **MCP** semplificata (snippet più chiari).
- Ora puoi chiudere la finestra senza spegnere l'app. Se attivi **Riduci nell'area di notifica alla chiusura** nelle Impostazioni, premendo la X TikLiveTTS si nasconde nell'area di notifica (vicino all'orologio) e continua a leggere la chat. Per chiuderla del tutto, clic destro sulla sua icona e scegli **Esci**. È disattivato di fabbrica, quindi la X continua a chiudere l'app come prima finché non lo attivi.
- Nuova opzione **Apri all'avvio di Windows**: TikLiveTTS si avvia da solo quando accendi il PC, così è già pronto quando inizi la tua live.

### Correzioni
- Badge della coda con testo chiaro e ridisegnato al caricamento della lingua.
- Il banner Pro torna a vedersi a ogni apertura.
- Testi corrotti (mojibake) corretti in tutte le 10 lingue e nuove chiavi tradotte.
- Il tutorial dei canali puntava a un elemento nascosto; il login di TikTok non spariva dopo l'accesso.
- I chip delle piattaforme dell'overlay della chat mostravano male lo stato selezionato.
- Barra laterale predefinita in una nuova installazione (chat, overlay, clips, moderazione).
- Il Soundpad valida meglio la lista ricevuta; messaggio di chat simulato con id univoco.
- TTS: l'audio che si blocca viene interrotto e la lunghezza del testo è limitata.
- `--user-data-dir` viene rispettato quando indicato esplicitamente.
- Vari ritocchi a icone, finestre e stati dell'interfaccia.
- L'importazione delle parole bloccate non accetta più file con formato non valido: un JSON rotto o che non sia una lista di parole viene rifiutato con un avviso chiaro, invece di dare un errore generico o riempire la lista di testo spazzatura.
- Annunci vocali di TikLiveTTS più intelligenti: il primo suona dopo 15 minuti e i successivi al massimo ogni 25 minuti, e solo quando c'è gente nella tua live. Se la live è vuota, aspettano che arrivi pubblico invece di suonare comunque. Prima potevano ripetersi troppo spesso o metterci tantissimo a suonare. Con il piano Pro non suonano.
- La voce non legge più i numeri lunghi nei nick: `pablito434435433453` si legge «pablito», e gli account senza un nome proprio (`user14423423…`, `usuario14423423…`) si leggono «utente», nella lingua dell'app. Vale per la chat e per gli avvisi di ingressi, follow, regali, like e condivisioni. I nomi con pochi numeri (`lu15`, `pablo2024`) si leggono come prima, e sullo schermo, in OBS e nelle classifiche il nick si vede ancora completo.
- Bot musicale: chiedere una canzone con un link di YouTube (`!p https://youtu.be/...`) riproduce di nuovo quella canzone. Prima il link andava perso e il bot cercava la parola «link», quindi partiva un'altra canzone. Nella chat e nella voce il link continua a comparire come «link».
- Bot musicale: il motore di YouTube ora riceve le correzioni lo stesso giorno in cui escono, invece di aspettare settimane la prossima versione stabile, così le richieste smettono di fallire molto prima quando YouTube cambia qualcosa. Se un aggiornamento del motore restava a metà perché c'era musica in riproduzione, si completa da solo alla successiva apertura dell'app.
- Kick: la chat torna a connettersi. Kick ha cambiato il sistema che usa per la chat in diretta e l'app non riusciva più a leggerla: la connessione falliva. Ora usa il nuovo sistema di Kick, sempre senza account né login, e la connessione resta attiva da sola per tutta la diretta.

### Videos de YouTube
- [Guarda il video delle novità](https://www.youtube.com/watch?v=TNSqxGlOCyE)
