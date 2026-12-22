# Terra Viva

An interactive audiovisual work that turns Copernicus satellite images and climate data from 1950 to 2025 into sound, in the browser.

**[Open the work](https://terraviva.francescomariano.art/)** | [Watch the Auto Performance video](https://terraviva.francescomariano.art/media/Terra_Viva_auto_performance_2026.mp4) | [Credits](CREDITS.md) | [Versione italiana](README.it.md)

![Explore mode in the Signals section, 1980-1999, with an ESA comparison of a Bolivian forest seen by Sentinel-2 and by Biomass, the climate values on the left and a short text](docs/screenshots/explore.png)

## The work

Terra Viva is a five-minute composition by Francesco Mariano. It was selected by the ESA - University of Rome Tor Vergata call and performed at the ESA conference at ESA-ESRIN in Frascati, with the Master in Sonic Arts (24 June 2026).

The piece crosses the climate history of the Earth in five sections. Each section has a period, a set of satellite images and a sound character.

| Section | Duration | Years | Images | Character |
|---|---|---|---|---|
| 1. Equilibrium | 60 s | 1950-1979 | Ice | Pure drones, near silence |
| 2. Signals | 60 s | 1980-1999 | Forests | The granular layer emerges |
| 3. Acceleration | 75 s | 2000-2019 | Oceans | Growing tension and density |
| 4. Crisis | 60 s | 2020-2025 | Cities | Saturation |
| 5. Listening | 45 s | 2025 | Atmosphere | Rarefaction, a final resonance |

The texts over the images are short captions in Italian and English, from a fixed set.

## Five modes

- **Explore.** The five-minute piece runs on its own, and the pointer moves the listening point across the image, so the sound follows the pixels under it. A side panel shows the section, the climate values and a density slider, and records a video of the canvas with its sound. [Notes](docs/mode-exploration.md)
- **Auto Performance.** The same piece without any input, with fixed scan paths for each section (spiral, sweep, figure of eight, jumps, return), a fixed image sequence, the climate values on screen and a closing image of the Earth. This is the version in the video. [Notes](docs/mode-auto-performance.md)
- **Sonification.** A vertical playhead crosses the image from left to right and reads each column of pixels as a sound spectrum, with filtered pink noise for the texture and sine oscillators on edges and structures. Each pixel is classified as water, ice, vegetation, urban area or cloud, and each class has its own sound profile. [Notes](docs/mode-sonification.md)
- **Climate Data.** Four minutes from 1950 to 2025 driven by the data. Temperature sets the pitch of the drone, CO₂ its harmonic density, Arctic ice a crystalline texture and sea level the depth of the reverb. A coda closes on the Schumann resonance. [Notes](docs/mode-data-sonification.md)
- **Performance Live.** An instrument for playing the piece live, with the mouse or a touch screen, rhythmic patterns on the keyboard, section changes and an optional MIDI controller. [Notes](docs/mode-performance-live.md)

| | |
|---|---|
| ![Sonification mode on the forest set, with the vertical playhead over an ESA image of the Amazon river mouth](docs/screenshots/sonification.png)<br>Sonification, the playhead reads the image column by column | ![Climate Data mode at the year 1973, with temperature, CO₂, Arctic ice and sea level over an ESA image of the Amazon rainforest](docs/screenshots/climate-data.png)<br>Climate Data, the year and the four values that drive the sound |
| ![Start screen with the title and the five mode buttons](docs/screenshots/welcome.png)<br>The start screen | |

## How the sound comes from the image and the data

**From the image.** A granular synthesiser reads the pixels around the listening point. Lightness sets the pitch of each grain (60 to 6000 Hz), hue its position in the stereo field, the red channel the depth of frequency modulation, the green channel its ratio, the blue channel the length of the grain. Each section shapes the grains in its own way, long and harmonic in Equilibrium, short and dense in Crisis.

**From the data.** Eight drone partials on a harmonic series hold the piece together. The global temperature anomaly moves their base frequency from 55 Hz (1950) to 220 Hz (2025) and opens their filter, and CO₂ adds partials as it rises. Arctic ice and sea level act on the level of the grains and on the reverb, together with the character of each section, and in Climate Data each one drives a layer of its own.

**From the Earth itself.** The Schumann resonance, the natural electromagnetic resonance of the cavity between the Earth's surface and the ionosphere (7.83 Hz), gives the slow vibrato rates of the drones. In the final coda of Climate Data it becomes audible at 62.64 Hz, three octaves up.

Under the image runs a GLSL shader pipeline. The sound deforms the landscape, the temperature shifts its colours, CO₂ desaturates them, and the images dissolve into one another at each section.

## Images in this repository

The online version uses twenty images from the Copernicus Data Space Ecosystem gallery and from ESA. This repository contains the four with an open licence, three forest images and the Belize barrier reef, all published by ESA. The other sixteen are placeholders with the same file names, so the code runs unchanged and every section still sounds. The captions still name the places of the original images. [CREDITS.md](CREDITS.md) lists each image with its source and licence.

## Run it locally

You need a current LTS version of Node.js (the CI uses Node 26) and a desktop browser with WebGL, such as Chrome, Edge, Firefox or Safari.

```sh
git clone https://github.com/francmo/terra-viva.git
cd terra-viva
npm ci
npm run dev
```

The development server opens the app in the browser and, as set in `vite.config.js`, also listens on your local network. Choose a mode, and the sound starts with that click.

For a production build, `npm run build` writes the site to `dist/` and `npm run preview` serves it. After the first visit the service worker keeps the app and its images available offline. A MIDI controller works in browsers with Web MIDI, such as Chrome and Edge.

## Gemini, optional

The code can ask the Google Gemini API for new short texts during the piece. In this release the key in `src/config.js` is empty, so the app shows the fixed texts in `public/data/fallback-texts.json` and makes no requests.

To try generated texts on your own machine, put a key in `GEMINI_CONFIG.apiKey` in `src/config.js`. The key ends up in the JavaScript sent to the browser, so keep it to local experiments and out of commits. The code was written for `gemini-2.0-flash`, so check that the model is still offered and change `model` and `endpoint` if needed.

## Credits

Composition and development by Francesco Mariano. Satellite images by ESA and the Copernicus programme. Climate values chosen and rounded for the sonification, after NASA GISS, NOAA, NSIDC and Copernicus data. Details, licences and references in [CREDITS.md](CREDITS.md).

## Cite

If you use Terra Viva in research or teaching, please cite it. GitHub shows the reference under *Cite this repository*, from [CITATION.cff](CITATION.cff).

## Licences

- Code, scripts and documentation, Apache License 2.0, see [LICENSE](LICENSE) and [NOTICE](NOTICE).
- The four ESA images and the screenshots that show them, CC BY-SA 3.0 IGO or CC BY 4.0, as listed in [CREDITS.md](CREDITS.md).
- The climate data follow the terms of their sources.
