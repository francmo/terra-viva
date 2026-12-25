# Explore - technical and artistic notes

**Mode** - interactive exploration
**Duration** - 5 minutes (300 seconds), followed by the final fade and the credits
**Source file** - `src/modes/ExplorationMode.js`
**Depends on** - Timeline, GranularSynth, ResonantDrones, DataSonifier, PulseLayer, SpatialMixer, ShaderProcessor, ExplorationPanel, ClimateHUD, TextScheduler, VideoExporter

---

## 1. Description

Explore is the main web experience of Terra Viva. The visitor opens the PWA in the browser and follows a 5-minute interactive audiovisual work that crosses the climate history of the Earth from 1950 to 2025. The composition advances on its own, and the visitor can move across the satellite image to change the sound in real time.

The work is built as a five-section electroacoustic composition. Each section has a climate period, a set of Copernicus satellite images and a sound character of its own.

---

## 2. Compositional structure

### 2.1 The five sections

| Section | Duration | Period | Images | Character |
|---------|--------|-------|----------|-----------|
| 1. Equilibrium | 60 s | 1950-1979 | Ice | Contemplation, pure drones, near silence |
| 2. Signals | 60 s | 1980-1999 | Forests | First signs, the granular layer emerges |
| 3. Acceleration | 75 s | 2000-2019 | Oceans | Growing tension and complexity |
| 4. Crisis | 60 s | 2020-2025 | Cities | Saturation, overload |
| 5. Listening | 45 s | 2025 | Atmosphere | Rarefaction, an open question |

At each section boundary the numeric section parameters move to their new values over 5 seconds with easeInOutCubic interpolation, and the boolean ones switch halfway through. During the same 5 seconds a sinusoidal multiplier adds up to 50% to the interpolated pitch spread, peaking at the midpoint. The visual change starts 2 seconds before the boundary with a 10-second dissolve driven by simplex noise and a spatial bias for each section (radial into Signals, chaotic into Acceleration and Crisis, starting from the bottom of the frame into Listening). The new image is chosen at random within the section's set.

### 2.2 Audio synthesis

The sound comes from three real-time layers on separate buses, each with a slow automatic pan (0.008-0.019 Hz), and a per-section balance between drones and granular. ResonantDrones supplies the drone, GranularSynth the grains and PulseLayer the rhythmic transients. DataSonifier produces no sound of its own and maps the climate values to parameters of the drone, the granular synthesiser and the shared reverb.

**ResonantDrones** - eight partials on the harmonic series of a base frequency (ratios 0.5, 1, 2, 3, 4, 5, 6 and 8, all sine waves except the third partial, a triangle). Every partial except the sub-octave has three unison voices detuned by ±4 cents and spread across the stereo field. Each partial has a slow microtonal vibrato (3 to 5 cents) and a slow amplitude breathing (12% depth, rates between 0.023 and 0.067 Hz). The vibrato rates come from the Schumann resonance frequencies (7.83, 14.3, 20.8 and 27.3 Hz) divided down to sub-audio values (0.0783, 0.0715, 0.0347 and 0.1092 Hz), assigned to the partials in turn with a small per-partial offset. The sum passes through a light tanh saturation and a lowpass filter whose cutoff breathes with its own 0.05 Hz LFO.

The base frequency follows the global temperature anomaly, from 55 Hz (A1, -0.17 °C, 1950) to 200 Hz (+1.28 °C, 2024) and 191 Hz (+1.19 °C, 2025), on a scale that would reach 220 Hz (A3) at +1.48 °C. These are target values, reached through four-second ramps. The base of the lowpass cutoff stays at 800 Hz, and its LFO moves it by 12% either way. `DataSonifier.js` contains a mapping that would open it with temperature from 300 to 4000 Hz, but its event is never sent in this release.

**GranularSynth** - a granular synthesiser whose grains take their properties from the pixels of the satellite image around the scan point. Each grain is a pre-rendered AudioBuffer with its envelope built in and zero samples at both ends, so grains start and stop without clicks. The envelope shape moves from percussive (fast attack, quadratic decay) to a Hann window according to the section. The scan point follows the visitor's pointer, or the spiral auto-scan after a pause.

#### Pixel-to-grain mapping

- Lightness - initial carrier frequency (60-6000 Hz, logarithmic scale), before the quantisation and random deviation described below
- Hue - stereo position
- Red channel - FM index (scaled by each section, from pure sine in Equilibrium to a metallic tone in Crisis)
- Green channel - FM ratio (1, 1.5, 2, 2.5 or 3)
- Blue channel - grain duration (80-500 ms, scaled by each section from short grains in Crisis to long pads in Listening)

Grain rate and overlap come from each section (long, overlapping and very quiet grains in Equilibrium, a dense cloud in Signals and Acceleration, short dense grains in Crisis, sparse long grains in Listening). Before the slider is moved, the section rewrites the density and the granular level on every frame. Moving the density slider overrides the section's base density and sets the granular level once. The synthesiser caps the base density at 20 grains per second, then applies overlap and timing jitter, and sea-ice updates can later change the level. In Equilibrium and Signals grain pitches snap to the harmonic series of the drone's base frequency. Every grain also receives a random pitch deviation within the section's spread and a random timing jitter. The nominal spread of the sections goes from 10 to 1000 cents, and the multiplier described in section 2.1 takes it temporarily higher during each section change.

**PulseLayer** - rhythmic transients in three registers (sub, mid and high), each rendered into a buffer with a raised-cosine attack, an exponential decay and a final zero sample. Each section has its own pattern and tempo, from a single sparse sub pulse at 48 BPM in Equilibrium, through a 3:4 polyrhythm in Acceleration and a dense pattern at 100 BPM in Crisis, to a sparse pulse at 40 BPM in Listening.

**DataSonifier** - the climate values drive global parameters of the composition. Temperature sets the drone's base frequency. CO₂ sets how many partial tiers of the drone are active (from two tiers at 315 ppm to all four at 427 ppm). September sea-ice extent is mapped, inverted, to the granular level (less ice, louder grains), and sea level to the reverb wet/dry balance (higher sea, more submerged sound). The section character writes the granular level and the reverb balance on every frame, on the same gains as the two climate mappings, whose ramps last three to four seconds. While the climate values change quickly the ramps hold the gains back, so in Acceleration and Crisis the grains take 10 to 15 seconds and the reverb 16 to 67 seconds to come within 5% of the section's values (measured on the automation of version 1.3.2 at 60 frames per second). After the density slider is moved, the granular level it sets holds until a sea-ice update changes it.

The master chain closes with a subsonic highpass at 24 Hz, a synthetic convolution reverb (3.5-second decay with frequency-dependent damping), a gentle compressor and a soft clipper.

### 2.3 Visual processing

The Copernicus images pass through a three-pass GLSL shader pipeline.

1. **Main pass** - the vertex shader uses the FFT of the audio output to move the vertices of the image plane along its depth axis, with an intensity that grows through the first four sections (0.08 in Equilibrium to 0.85 in Crisis) and drops to 0.12 in Listening. The camera is orthographic and looks along that axis, so the displacement does not show as a deformation of the image. The visible movement comes from zoom, pan, colour changes and transitions. The fragment shader applies the Ken Burns zoom and pan, the dissolve between images and the climate colour effects. Temperature shifts colours towards red, CO₂ desaturates them, and sea-ice loss pulls the whole image towards a pale white. These colour effects are scaled by each section (none in Equilibrium, strongest in Crisis).
2. **Grain pass** - a fine film grain, stronger in the shadows and doubled during dissolves.
3. **Composite pass** - bloom on the bright areas, a slight increase in contrast, a slight reduction in saturation, vignetting, and colour grading that pushes the shadows towards deep blue and warms the highlights.

The performance monitor samples the frame rate roughly once a second and averages up to 30 samples. Grain and bloom switch off after this average stays below 25 fps for more than 3 seconds, and return after it stays above 40 fps for more than 5 seconds.

### 2.4 Ken Burns

Each section has a pre-programmed camera movement that brings the still images to life.
- Equilibrium - slow contemplative zoom in (1.0 to 1.15)
- Signals - zoom in with a pan to the right (1.05 to 1.20)
- Acceleration - stronger zoom with a diagonal pan (1.10 to 1.30)
- Crisis - tight, oppressive zoom (1.15 to 1.40)
- Listening - releasing zoom out (1.25 to 1.0)

A small organic drift (sines at 0.15 and 0.11 rad/s, a few thousandths of the frame) is always added.

### 2.5 Captions

Short bilingual captions (Italian with an English line below) appear over the image. They come from the fixed texts in `public/data/fallback-texts.json`, picked from the current section's list with a counter shared across sections. Caption and image are chosen independently, so a caption can describe a different place from the one on screen, or an original image replaced here by a placeholder. The first caption of a section appears at least 5 seconds after the section starts, and captions are spaced by at least 25, 20, 15 and 10 seconds in the first four sections, never overlapping one another. Listening has a single caption, at about 60% of the section. Each caption fades in over 2.5 seconds, stays for 8 seconds and fades out over 2.5 seconds.

The code also contains an optional path that asks the Gemini API for new captions from the current section, year and climate values. In this release no API key is set, so the path stays off and only the fixed texts are used.

---

## 3. Visitor interaction

- **Mouse or touch on the image** - moves the point where the granular synthesiser reads the source image, a small area around the pointer position. The reading position ignores the zoom and pan on screen.
- **Auto-scan** - after 5 seconds without pointer input the scan point follows a spiral at the section's scan speed.
- **Side panel** (opened with the menu button) - section name and years, live climate values, a progress bar with click-to-seek, the sound density slider, the latest caption, the Record Video button, a link to the information page, a button back to the start screen and clickable section dots. When the panel is closed the section dots stay visible on their own.
- **Climate panel** (upper left) - section name in Italian and English, year, temperature anomaly, CO₂, sea-ice extent and sea level.
- **Full-screen button** and **? button** (the guide, opened in a new tab).
- **Record Video** - restarts the composition from its first second and records the canvas and the audio output as a WebM file at a target rate of 30 fps. Recording stops when the visitor stops it, or one second after the end of the final fade, and the file is then downloaded. The density slider keeps its position during the recording, and when a recording is started from a later section its reverberation tail can still be heard in the first seconds. Choosing another point of the piece in the half second before the recording starts cancels it. Captions and panels are page elements outside the canvas, so they are left out of the video.
- **Space** - mute and unmute the audio.
- **Esc or M** - ask whether to return to the start screen.

The mode follows a single touch point for scanning. The scroll wheel acts on the displacement of the image plane, which leaves the picture unchanged (section 2.3), and counts as pointer input for the auto-scan.

A short hint appears for 8 seconds on the first visit of the browser session. At 5:00 the composition fades out over 8 seconds and the credits appear, with a button to restart.

---

## 4. Data sources

The four series in `public/data/climate-data.json` hold one value a year for the years selected for the composition, taken or derived from the datasets named here (details and references in [CREDITS.md](../CREDITS.md)). Values between the listed years are interpolated linearly.
- **Temperature** - global anomaly against the 1951-1980 mean, NASA GISS (GISTEMP v4), from 1950
- **CO₂** - annual mean concentration at Mauna Loa in ppm, NOAA GML, from 1959
- **Arctic sea ice** - mean extent of each September, NSIDC Sea Ice Index v4, stored as `september_mean`, from 1979
- **Sea level** - millimetres above the 1993 mean, NOAA STAR, from 1993 to 2024
- **Images** - the online work draws on the ESA image archive and the Copernicus Data Space Ecosystem gallery, in five themed sets (ice, forests, oceans, cities, atmosphere). This repository contains four ESA images and sixteen generated placeholders, and since the synthesis reads the pixels the placeholders also change the sound. See [CREDITS.md](../CREDITS.md)

---

## 5. Artistic and scientific references

The composition sits between scientific sonification and generative sound art.

### References

- Granular synthesis - Curtis Roads, "Microsound" (MIT Press, 2001)
- Drone music and microtonal beating - La Monte Young, Éliane Radigue
- Satellite images as artistic material - Trevor Paglen, Forensic Architecture
- Schumann resonance - W.O. Schumann (1952), the fundamental electromagnetic resonance of the Earth-ionosphere cavity (7.83 Hz), used as the source of the drone's modulation rates
- Nickolaenko and Hayakawa, "Resonances in the Earth-Ionosphere Cavity" (Kluwer, 2002)
