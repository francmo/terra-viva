# Terra Viva

Un'opera audiovisiva interattiva che trasforma in suono, nel browser, le immagini satellitari di Copernicus e i dati climatici dal 1950 al 2025.

**[Apri l'opera](https://terraviva.francescomariano.art/)** | [Guarda il video dell'Auto Performance](https://terraviva.francescomariano.art/media/Terra_Viva_auto_performance_2026.mp4) | [Crediti](CREDITS.md) | [English version](README.md)

![La modalità Esplora nella sezione Segnali, 1980-1999, con il confronto ESA di una foresta boliviana vista da Sentinel-2 e da Biomass, i valori climatici a sinistra e un breve testo](docs/screenshots/explore.png)

## L'opera

Terra Viva è una composizione di cinque minuti di Francesco Mariano. È stata selezionata dal bando ESA - Università di Roma Tor Vergata ed eseguita al convegno ESA nella sede ESA-ESRIN di Frascati, con il Master in Sonic Arts (24 giugno 2026).

Il brano attraversa la storia climatica della Terra in cinque sezioni. Ogni sezione ha un periodo, un gruppo di immagini satellitari e un carattere sonoro.

| Sezione | Durata | Anni | Immagini | Carattere |
|---|---|---|---|---|
| 1. Equilibrio | 60 s | 1950-1979 | Ghiacci | Droni puri, quasi silenzio |
| 2. Segnali | 60 s | 1980-1999 | Foreste | Emerge lo strato granulare |
| 3. Accelerazione | 75 s | 2000-2019 | Oceani | Tensione e densità che crescono |
| 4. Crisi | 60 s | 2020-2025 | Città | Saturazione |
| 5. Ascolto | 45 s | 2025 | Atmosfera | Rarefazione, una risonanza finale |

I testi sulle immagini sono brevi didascalie in italiano e in inglese, scelte da un insieme fisso.

## Cinque modalità

- **Esplora.** Il brano di cinque minuti procede da solo, e il puntatore sposta il punto d'ascolto sull'immagine, così il suono segue i pixel che ha sotto. Un pannello laterale mostra la sezione, i valori climatici e un cursore della densità, e registra un video della scena con il suo suono. [Note](docs/mode-exploration.md)
- **Auto Performance.** Lo stesso brano senza alcun intervento, con percorsi di scansione fissi per ogni sezione (spirale, passaggio, otto, salti, ritorno), una sequenza fissa di immagini, i valori climatici sullo schermo e un'immagine finale della Terra. È la versione del video. [Note](docs/mode-auto-performance.md)
- **Sonificazione.** Una linea verticale attraversa l'immagine da sinistra a destra e legge ogni colonna di pixel come uno spettro sonoro, con rumore rosa filtrato per la tessitura e oscillatori sinusoidali sui bordi e sulle strutture. Ogni pixel è classificato come acqua, ghiaccio, vegetazione, area urbana o nuvola, e ogni classe ha il suo profilo sonoro. [Note](docs/mode-sonification.md)
- **Dati climatici.** Quattro minuti dal 1950 al 2025 guidati dai dati. La temperatura fissa l'altezza del drone, la CO₂ la sua densità armonica, il ghiaccio artico una tessitura cristallina e il livello del mare la profondità del riverbero. Una coda chiude sulla risonanza di Schumann. [Note](docs/mode-data-sonification.md)
- **Performance Live.** Uno strumento per suonare il brano dal vivo, con il mouse o lo schermo tattile, pattern ritmici sulla tastiera, cambi di sezione e un controller MIDI facoltativo. [Note](docs/mode-performance-live.md)

| | |
|---|---|
| ![La modalità Sonificazione sul gruppo delle foreste, con la linea verticale su un'immagine ESA della foce del Rio delle Amazzoni](docs/screenshots/sonification.png)<br>Sonificazione, la linea legge l'immagine colonna per colonna | ![La modalità Dati climatici nell'anno 1973, con temperatura, CO₂, ghiaccio artico e livello del mare su un'immagine ESA della foresta amazzonica](docs/screenshots/climate-data.png)<br>Dati climatici, l'anno e i quattro valori che guidano il suono |
| ![La schermata iniziale con il titolo e i cinque pulsanti delle modalità](docs/screenshots/welcome.png)<br>La schermata iniziale | |

## Come il suono nasce dall'immagine e dai dati

**Dall'immagine.** Un sintetizzatore granulare legge i pixel intorno al punto d'ascolto. La luminosità fissa l'altezza di ogni grano (da 60 a 6000 Hz), la tinta la sua posizione nel campo stereo, il canale rosso la profondità della modulazione di frequenza, il canale verde il suo rapporto, il canale blu la durata del grano. Ogni sezione modella i grani a modo suo, lunghi e armonici in Equilibrio, brevi e fitti in Crisi.

**Dai dati.** Otto parziali di drone su una serie armonica tengono insieme il brano. L'anomalia della temperatura globale porta la loro frequenza di base da 55 Hz (1950) a 220 Hz (2025) e apre il loro filtro, e la CO₂ aggiunge parziali man mano che cresce. Il ghiaccio artico e il livello del mare agiscono sul volume dei grani e sul riverbero, insieme al carattere di ogni sezione, e in Dati climatici ciascuno guida uno strato suo.

**Dalla Terra stessa.** La risonanza di Schumann, la risonanza elettromagnetica naturale della cavità fra la superficie terrestre e la ionosfera (7,83 Hz), dà le velocità del vibrato lento dei droni. Nella coda finale di Dati climatici diventa udibile a 62,64 Hz, tre ottave sopra.

Sotto l'immagine lavora una catena di shader GLSL. Il suono deforma il paesaggio, la temperatura ne sposta i colori, la CO₂ li desatura, e a ogni sezione le immagini si dissolvono l'una nell'altra.

## Le immagini in questo repository

La versione online usa venti immagini della galleria del Copernicus Data Space Ecosystem e dell'ESA. Questo repository contiene le quattro con una licenza aperta, tre immagini di foreste e la barriera corallina del Belize, tutte pubblicate dall'ESA. Le altre sedici sono segnaposto con lo stesso nome di file, così il codice gira identico e ogni sezione suona. Le didascalie nominano ancora i luoghi delle immagini originali. [CREDITS.md](CREDITS.md) elenca ogni immagine con la fonte e la licenza.

## Avvio in locale

Servono una versione LTS attuale di Node.js (la CI usa Node 26) e un browser desktop con WebGL, come Chrome, Edge, Firefox o Safari.

```sh
git clone https://github.com/francmo/terra-viva.git
cd terra-viva
npm ci
npm run dev
```

Il server di sviluppo apre l'app nel browser e, come stabilisce `vite.config.js`, è raggiungibile anche dalla rete locale. Si sceglie una modalità, e il suono parte con quel clic.

Per la versione di produzione, `npm run build` scrive il sito in `dist/` e `npm run preview` lo serve. Dopo la prima visita il service worker tiene l'app e le sue immagini disponibili anche senza rete. Un controller MIDI funziona nei browser con Web MIDI, come Chrome ed Edge.

## Gemini, facoltativo

Il codice può chiedere all'API di Google Gemini nuovi testi brevi durante il brano. In questa versione la chiave in `src/config.js` è vuota, quindi l'app mostra i testi fissi di `public/data/fallback-texts.json` e non fa richieste.

Per provare i testi generati sul proprio computer, si mette una chiave in `GEMINI_CONFIG.apiKey` in `src/config.js`. La chiave finisce nel JavaScript che arriva al browser, quindi resta alle prove in locale e fuori dai commit. Il codice è stato scritto per `gemini-2.0-flash`, quindi va controllato che il modello sia ancora disponibile, e se serve si cambiano `model` ed `endpoint`.

## Crediti

Composizione e sviluppo di Francesco Mariano. Immagini satellitari dell'ESA e del programma Copernicus. Valori climatici scelti e arrotondati per la sonificazione, dai dati di NASA GISS, NOAA, NSIDC e Copernicus. Dettagli, licenze e riferimenti in [CREDITS.md](CREDITS.md).

## Citazione

Chi usa Terra Viva nella ricerca o nella didattica è pregato di citarla. GitHub mostra il riferimento sotto *Cite this repository*, da [CITATION.cff](CITATION.cff).

## Licenze

- Codice, script e documentazione, Apache License 2.0, vedi [LICENSE](LICENSE) e [NOTICE](NOTICE).
- Le quattro immagini ESA e le schermate che le mostrano, CC BY-SA 3.0 IGO o CC BY 4.0, come indicato in [CREDITS.md](CREDITS.md).
- I dati climatici seguono le condizioni delle loro fonti.
