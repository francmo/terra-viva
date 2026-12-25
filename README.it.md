# Terra Viva

Un'opera audiovisiva interattiva che trasforma in suono, nel browser, le immagini satellitari di Copernicus e i dati climatici dal 1950 al 2025.

**[Apri l'opera](https://terraviva.francescomariano.art/)** | [Guarda il video dell'Auto Performance](https://terraviva.francescomariano.art/media/Terra_Viva_auto_performance_2026.mp4) | [Crediti](CREDITS.md) | [English version](README.md)

![La modalità Esplora nella sezione Segnali, 1980-1999, con il confronto ESA di una foresta boliviana vista da Sentinel-2 e da Biomass, i valori climatici a sinistra e un breve testo](docs/screenshots/explore.png)

## L'opera

Terra Viva è una composizione di cinque minuti di Francesco Mariano. È stata selezionata dal bando ESA - Università di Roma Tor Vergata ed eseguita al convegno ESA nella sede ESA-ESRIN di Frascati, con il Master in Sonic Arts (24 giugno 2026).

Il brano ripercorre la storia climatica della Terra dal 1950 al 2025 in cinque sezioni. Ogni sezione ha un periodo, un gruppo di immagini satellitari e un carattere sonoro.

| Sezione | Durata | Anni | Immagini | Carattere |
|---|---|---|---|---|
| 1. Equilibrio | 60 s | 1950-1979 | Ghiacci | Droni puri, quasi silenzio |
| 2. Segnali | 60 s | 1980-1999 | Foreste | Emerge lo strato granulare |
| 3. Accelerazione | 75 s | 2000-2019 | Oceani | Tensione e densità che crescono |
| 4. Crisi | 60 s | 2020-2025 | Città | Saturazione |
| 5. Ascolto | 45 s | 2025 | Atmosfera | Rarefazione, una risonanza finale |

I testi sulle immagini sono brevi didascalie scelte da un insieme fisso, in italiano e in inglese in Esplora e in Auto Performance, in italiano nella Performance Live.

## Cinque modalità

- **Esplora.** Il brano di cinque minuti procede da solo, e il puntatore sposta il punto d'ascolto sull'immagine sorgente, così i grani seguono i pixel in quel punto. Il pannello laterale mostra la sezione e i valori climatici, ha un cursore della densità e registra un video della scena con il suo suono. [Note](docs/mode-exploration.md)
- **Auto Performance.** Lo stesso brano senza alcun intervento, con percorsi di scansione fissi per ogni sezione (spirale, passaggio, otto, salti, ritorno), cambi d'immagine programmati, i valori climatici sullo schermo e, online, un'immagine finale della Terra intera. È la versione del video. [Note](docs/mode-auto-performance.md)
- **Sonificazione.** Una linea verticale attraversa l'immagine da sinistra a destra e legge ogni colonna di pixel come uno spettro sonoro, con rumore rosa filtrato per la tessitura e oscillatori sinusoidali sui bordi e sulle strutture. Per ogni colonna i colori determinano il peso di ciascuno dei cinque profili sonori, associati ad acqua, ghiaccio, vegetazione, superfici urbane e nuvole. [Note](docs/mode-sonification.md)
- **Dati climatici.** Quattro minuti dal 1950 al 2025 guidati dai dati. La temperatura fissa l'altezza del drone della modalità, la CO₂ la sua densità armonica, il ghiaccio artico uno strato di rumore acuto e il livello del mare la mandata del riverbero. Una coda chiude sulla risonanza di Schumann. [Note](docs/mode-data-sonification.md)
- **Performance Live.** Uno strumento per suonare il brano dal vivo, con il mouse o lo schermo tattile, pattern ritmici sulla tastiera, cambi di sezione e un controller MIDI facoltativo. [Note](docs/mode-performance-live.md)

| | |
|---|---|
| ![La modalità Sonificazione sul gruppo delle foreste, con la linea verticale su un'immagine ESA della foce del Rio delle Amazzoni](docs/screenshots/sonification.png)<br>Sonificazione, la linea legge l'immagine colonna per colonna | ![La modalità Dati climatici nel 1973, con temperatura, CO₂, ghiaccio artico e livello del mare su un'immagine ESA della foresta amazzonica](docs/screenshots/climate-data.png)<br>Dati climatici nel 1973. Prima che una serie cominci, l'app tiene il suo primo valore, quindi ghiaccio e livello del mare mostrano i valori del 1979 e del 1993 |
| ![La schermata iniziale con il titolo e i cinque pulsanti delle modalità](docs/screenshots/welcome.png)<br>La schermata iniziale | |

## Come il suono nasce dall'immagine e dai dati

**Dall'immagine.** Un sintetizzatore granulare legge i pixel intorno al punto d'ascolto. La luminosità fissa l'altezza di partenza di ogni grano (da 60 a 6000 Hz), che la sezione può poi quantizzare e spostare a caso. La tinta fissa la posizione nel campo stereo, il canale rosso la profondità della modulazione di frequenza, il canale verde il suo rapporto, il canale blu la durata del grano. Ogni sezione modella i grani a modo suo, lunghi e armonici in Equilibrio, brevi e fitti in Crisi.

**Dai dati.** Il drone comune ha otto parziali, fra cui una subottava. L'anomalia della temperatura globale porta la sua frequenza di base da 55 Hz (1950) fino a circa 200 Hz (2024, l'anno più caldo della serie) e poi a 191 Hz (2025), e la CO₂, crescendo, aggiunge parziali. Il ghiaccio artico e il livello del mare agiscono sul volume dei grani e sul riverbero, insieme al carattere di ogni sezione.

**Dalla Terra stessa.** Le risonanze di Schumann, risonanze elettromagnetiche naturali della cavità fra la superficie terrestre e la ionosfera, danno le frequenze del vibrato lento del drone comune, ricavate dalle prime quattro (7,83, 14,3, 20,8 e 27,3 Hz). Nella coda finale di Dati climatici la fondamentale di 7,83 Hz si sente a 62,64 Hz, tre ottave sopra.

Una catena di shader GLSL disegna l'immagine. Zoom e panoramiche lente, spostamenti di colore guidati da temperatura e CO₂, grana e dissolvenze fra le immagini trasformano il paesaggio lungo il brano.

## Le immagini in questo repository

La versione online usa venti immagini della galleria del Copernicus Data Space Ecosystem e dell'ESA. Questo repository contiene le quattro immagini ESA di cui è stata verificata una licenza aperta che ne permette la ridistribuzione, tre immagini di foreste e la Belize Barrier Reef. Le altre sedici sono segnaposto con lo stesso nome di file, così tutte e cinque le modalità girano con lo stesso codice. Poiché la sintesi legge i pixel, la versione locale suona anche diversa dall'opera online, e le didascalie nominano ancora i luoghi delle immagini originali. [CREDITS.md](CREDITS.md) elenca ogni immagine con la fonte e la licenza.

## Avvio in locale

Servono una versione LTS attuale di Node.js (la CI usa Node 26) e un browser desktop aggiornato con WebGL 2 e Web Audio.

```sh
git clone https://github.com/francmo/terra-viva.git
cd terra-viva
npm ci
npm run dev
```

Il server di sviluppo apre l'app nel browser e, come stabilisce `vite.config.js`, è raggiungibile anche dalla rete locale. Si sceglie una modalità, e il suono parte con quel clic.

Per la versione di produzione, `npm run build` scrive il sito in `dist/` e `npm run preview` lo serve. La build va servita in HTTPS o su localhost, alla radice di un'origine sua, perché l'app usa percorsi dalla radice e il suo service worker toglie le altre cache di quell'origine quando entra una versione nuova. Alla prima visita il service worker conserva le pagine, gli script, i dati e le immagini, insieme ai caratteri già a schermo. Prima di un'esecuzione senza rete, si apre la build di produzione con la rete, si avvia la modalità che si userà, poi si prova un ricaricamento senza rete.

Per registrare un video serve un browser che registri un canvas in WebM. Per usare un controller MIDI servono un browser con Web MIDI, come Chrome o Edge, un contesto sicuro come localhost o HTTPS e il permesso di accedere al dispositivo.

## Limiti noti della versione 1.3.2

- In Sonificazione e in Dati climatici il drone comune a 55 Hz e un debole strato granulare restano udibili in sottofondo.
- La temperatura lascia il filtro passa-basso del drone comune alla sua base di 800 Hz, perché il comando previsto in `src/audio/DataSonifier.js` non parte. Lo muovono solo il suo LFO lento e, in Performance Live, il CC MIDI 74.
- Al cambio di sezione la mappatura climatica e il carattere della sezione scrivono sugli stessi controlli di volume e di riverbero, quindi in Accelerazione e in Crisi i grani e il riverbero arrivano ai valori della sezione dopo un tempo fra 10 e circa 70 secondi, al posto di cinque.
- La prima Performance Live dopo il caricamento della pagina si apre con la pulsazione leggera della sezione Equilibrio, che suona finché il performer non avvia un suo pattern.
- In Performance Live i tasti Z e X e il CC MIDI 4 comandano lo spostamento dei vertici del piano dell'immagine, in Esplora lo fa la rotella. La camera ortografica rende questo spostamento invisibile.
- Le serie climatiche contengono gli anni scelti per la composizione. Negli altri anni l'app interpola, quindi il valore a schermo può scostarsi da quello pubblicato, fino a 1,2 milioni di km² per il ghiaccio del 1996.

## Gemini, facoltativo

Il codice può chiedere all'API di Google Gemini nuovi testi brevi durante il brano. In questa versione la chiave in `src/config.js` è vuota, quindi l'app non fa richieste a Gemini e mostra i testi fissi. I caratteri li carica comunque da Google Fonts.

Per provare i testi generati sul proprio computer, si riavvia il server di sviluppo con `npm run dev -- --host 127.0.0.1`, così serve solo quel computer, lo si apre in un profilo temporaneo del browser e si mette una chiave temporanea e limitata in `GEMINI_CONFIG.apiKey` in `src/config.js`. Il browser riceve la chiave e la manda a Google nell'indirizzo della richiesta, e il service worker può conservare una copia dello script che la contiene. Dopo la prova si rimette il valore vuoto prima di qualsiasi commit, build o uso in rete, si chiude il profilo temporaneo e si revoca la chiave. Le didascalie compaiono in Esplora e in Performance Live. La richiesta va all'indirizzo scritto in `endpoint`, che nomina il modello, e il codice è stato scritto per `gemini-2.0-flash`, quindi va controllato che il modello sia ancora disponibile, e se serve si cambia `endpoint`.

## Crediti

Composizione e sviluppo di Francesco Mariano. Immagini satellitari dell'ESA e del programma Copernicus. I valori climatici vengono da NASA GISS (GISTEMP v4), NOAA GML, NSIDC e NOAA STAR. Dettagli, licenze e riferimenti in [CREDITS.md](CREDITS.md).

## Citazione

Chi usa Terra Viva nella ricerca o nella didattica è pregato di citarla. GitHub mostra il riferimento sotto *Cite this repository*, da [CITATION.cff](CITATION.cff).

## Licenze

- Codice, script, testi e documentazione, Apache License 2.0, vedi [LICENSE](LICENSE) e [NOTICE](NOTICE).
- Le quattro immagini ESA e le schermate che le mostrano, CC BY-SA 3.0 IGO o CC BY 4.0, come indicato in [CREDITS.md](CREDITS.md).
- Il rumore simplex di due shader, licenza MIT, come scritto in [NOTICE](NOTICE).
- I valori climatici seguono le condizioni dei dataset indicati in [CREDITS.md](CREDITS.md).
- Chi ridistribuisce una build include `LICENSE`, `NOTICE` e `CREDITS.md`, che restano fuori dalla cartella copiata da Vite.
