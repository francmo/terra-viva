# Terra Viva

An interactive audiovisual work that turns Copernicus satellite images and climate data from 1950 to 2025 into sound in the browser.

**[Open the work](https://terraviva.francescomariano.art/)** | [Watch the Auto Performance video](https://terraviva.francescomariano.art/media/Terra_Viva_auto_performance_2026.mp4) | [Credits](CREDITS.md) | [Versione italiana](README.it.md)

![Explore mode in the Signals section, 1980-1999, with an ESA comparison of a Bolivian forest seen by Sentinel-2 and by Biomass, the climate values on the left and a short text](docs/screenshots/explore.png)

## The work

Terra Viva is a five-minute composition by Francesco Mariano. It was selected through the ESA - University of Rome Tor Vergata call and performed at the ESA conference at ESA-ESRIN in Frascati, with the Master in Sonic Arts (24 June 2026).

The piece traces the Earth's climate history from 1950 to 2025 in five sections. Each section has a period, a set of satellite images and a sound character.

| Section | Duration | Years | Images | Character |
|---|---|---|---|---|
| 1. Equilibrium | 60 s | 1950-1979 | Ice | Pure drones, near silence |
| 2. Signals | 60 s | 1980-1999 | Forests | The granular layer emerges |
| 3. Acceleration | 75 s | 2000-2019 | Oceans | Growing tension and density |
| 4. Crisis | 60 s | 2020-2025 | Cities | Saturation |
| 5. Listening | 45 s | 2025 | Atmosphere | Rarefaction, a final resonance |

The texts over the images are short captions from a fixed set. Explore and Auto Performance show them in Italian and English, Performance Live in Italian only.

## Five modes

- **Explore.** The five-minute piece runs on its own, and the pointer moves the listening point across the source image, so the grains follow the pixels there. The side panel shows the section and the climate values, has a density slider and can record the canvas with its sound. [Notes](docs/mode-exploration.md)
- **Auto Performance.** The same piece without any input, with fixed scan paths for each section (spiral, sweep, figure of eight, jumps, return), programmed image changes, the climate values on screen and, online, a closing image of the whole Earth. This is the version in the video. [Notes](docs/mode-auto-performance.md)
- **Sonification.** A vertical playhead crosses the image from left to right and reads each column of pixels as a sound spectrum, with filtered pink noise for the texture and sine oscillators on edges and structures. Colour-based weights for water, ice, vegetation, urban surfaces and clouds blend five sound profiles for each column. [Notes](docs/mode-sonification.md)
- **Climate Data.** Four minutes from 1950 to 2025 driven by the data. Temperature sets the pitch of the mode's drone, CO₂ its harmonic density, Arctic ice a high-frequency noise layer and sea level the reverb send. A coda closes on the Schumann resonance. [Notes](docs/mode-data-sonification.md)
- **Performance Live.** An instrument for playing the piece live, with the mouse or a touch screen, rhythmic patterns on the keyboard, section changes and an optional MIDI controller. [Notes](docs/mode-performance-live.md)

| | |
|---|---|
| ![Sonification mode on the forest set, with the vertical playhead over an ESA image of the Amazon river mouth](docs/screenshots/sonification.png)<br>Sonification, the playhead reads the image column by column | ![Climate Data mode in 1973, with temperature, CO₂, Arctic ice and sea level over an ESA image of the Amazon rainforest](docs/screenshots/climate-data.png)<br>Climate Data in 1973. Before a series begins, the app holds its first value, so ice and sea level show their 1979 and 1993 values |
| ![Start screen with the title and the five mode buttons](docs/screenshots/welcome.png)<br>The start screen | |

## How the sound comes from the image and the data

**From the image.** A granular synthesiser reads the pixels around the listening point. Lightness sets the starting pitch of each grain (60 to 6000 Hz), which the section can then quantise and detune at random. Hue sets the position in the stereo field, the red channel the depth of frequency modulation, the green channel its ratio, the blue channel the length of the grain. Each section shapes the grains in its own way, long and harmonic in Equilibrium, short and dense in Crisis.

**From the data.** The shared drone has eight partials, including a sub-octave. The global temperature anomaly moves its base frequency from 55 Hz (1950) up to about 200 Hz (2024, the warmest year in the series) and then to 191 Hz (2025), and rising CO₂ brings more partials in. Arctic ice and sea level act on the level of the grains and on the reverb, together with the character of each section.

**From the Earth itself.** The Schumann resonances, natural electromagnetic resonances of the cavity between the Earth's surface and the ionosphere, give the slow vibrato rates of the shared drone, taken from the first four (7.83, 14.3, 20.8 and 27.3 Hz). In the final coda of Climate Data the 7.83 Hz fundamental is heard at 62.64 Hz, three octaves up.

A GLSL shader pipeline renders the image. Slow zooms and pans, colour shifts driven by temperature and CO₂, film grain and dissolves between images change the landscape through the piece.

## Images in this repository

The online version uses twenty images from the Copernicus Data Space Ecosystem gallery and from ESA. This repository includes the four ESA images for which an open licence permitting redistribution was verified, three forest images and the Belize Barrier Reef. The other sixteen are placeholders with the same file names, so all five modes run with the same code. Because the synthesis reads the pixels, the local version also sounds different from the online work, and the captions still name the places of the original images. [CREDITS.md](CREDITS.md) lists each image with its source and licence.

## Run it locally

You need a current LTS version of Node.js (the CI uses Node 26) and a current desktop browser with WebGL 2 and Web Audio.

```sh
git clone https://github.com/francmo/terra-viva.git
cd terra-viva
npm ci
npm run dev
```

The development server opens the app in the browser and, as set in `vite.config.js`, also listens on your local network. Choose a mode, and the sound starts with that click.

For a production build, `npm run build` writes the site to `dist/` and `npm run preview` serves it. Serve the build over HTTPS or on localhost, at the root of its own origin, since the app uses paths from the root and its service worker removes the other caches of that origin when a new version takes over. On the first visit the service worker caches the pages, the scripts, the data and the images, together with the typefaces already on screen. Before an offline performance, open the production build online, start the mode you will use, then test an offline reload.

To record video, you need a browser that can record a canvas as WebM. To use a MIDI controller, you need a browser with Web MIDI, such as Chrome or Edge, a secure context such as localhost or HTTPS, and permission to access the device.

## Known limits of version 1.3.2

- In Sonification and Climate Data the shared 55 Hz drone and a faint granular layer remain audible in the background.
- Temperature leaves the lowpass filter of the shared drone at its base of 800 Hz, because the command written for it in `src/audio/DataSonifier.js` is never sent. Only the filter's own slow LFO moves it and, in Performance Live, MIDI CC 74.
- When a section changes, the climate mapping and the section character write to the same level and reverb controls, so in Acceleration and Crisis the grains and the reverb reach the section's values in 10 to about 70 seconds instead of five.
- The first Performance Live after the page loads opens with the soft pulse of the Equilibrium section, which sounds until the performer starts a pattern of their own.
- In Performance Live the Z and X keys and MIDI CC 4 control the vertex displacement of the image plane. In Explore the mouse wheel controls it. The orthographic camera makes this displacement invisible.
- The climate series hold the years selected for the composition. For the other years the app interpolates, so the value on screen can differ from the published one, up to 1.2 million km² for the sea ice of 1996.

## Gemini, optional

The code can ask the Google Gemini API for new short texts during the piece. In this release the key in `src/config.js` is empty, so the app makes no requests to Gemini and shows the fixed texts. It still loads its fonts from Google Fonts.

To try generated texts on your own machine, restart the development server with `npm run dev -- --host 127.0.0.1`, so it serves only your computer, open it in a temporary browser profile, and put a temporary, restricted key in `GEMINI_CONFIG.apiKey` in `src/config.js`. The browser receives the key and sends it to Google in the request URL, and the service worker can keep a copy of the script that contains it. After the test, put the empty value back before any commit, build or network use, close the temporary profile and revoke the key. Captions appear in Explore and Performance Live. The request goes to the address in `endpoint`, which names the model, and the code was written for `gemini-2.0-flash`, so check that the model is still offered and change `endpoint` if needed.

## Credits

Composition and development by Francesco Mariano. Satellite images by ESA and the Copernicus programme. The climate values come from NASA GISS (GISTEMP v4), NOAA GML, NSIDC and NOAA STAR. Details, licences and references in [CREDITS.md](CREDITS.md).

## Cite

If you use Terra Viva in research or teaching, please cite it. GitHub shows the reference under *Cite this repository*, from [CITATION.cff](CITATION.cff).

## Licences

- Code, scripts, texts and documentation, Apache License 2.0, see [LICENSE](LICENSE) and [NOTICE](NOTICE).
- The four ESA images and the screenshots that show them, CC BY-SA 3.0 IGO or CC BY 4.0, as listed in [CREDITS.md](CREDITS.md).
- The simplex noise in two shaders, MIT licence, as written in [NOTICE](NOTICE).
- The climate values follow the terms of the datasets named in [CREDITS.md](CREDITS.md).
- When you redistribute a build, include `LICENSE`, `NOTICE` and `CREDITS.md`, which stay outside the folder that Vite copies.
