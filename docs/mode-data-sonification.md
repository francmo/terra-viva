# Climate Data - technical and artistic notes

**Mode** - time-based sonification of climate data, 1950-2025
**Duration** - 4 minutes (240 seconds) of data playback, a 32-second coda, then the shared final fade, with the credits about 43 seconds after the coda starts (about 4:43 overall)
**Source file** - `src/modes/DataSonificationMode.js`
**Depends on** - AudioEngine, SatelliteLayer, ShaderProcessor, `public/data/climate-data.json`

---

## 1. Description

Climate Data is a direct and transparent sonification of four climate variables over the period 1950-2025. In 4 minutes, 75 years of climate history become a sound journey in which each variable controls a few named sound parameters. Temperature shapes the drone and its filter, CO₂ the spectrum, sea ice a noise layer and sea level a reverb send. Independent modulators and the shared engine add further movement.

The other modes use complex, layered mappings. Here the data to sound relationship is deliberately simple and audible. The aim is to make the speed of climate change heard.

---

## 2. Data and sources

The four series in `climate-data.json` hold values adapted for the composition. They follow the general trend of the reference datasets and can differ substantially from published observations (see [CREDITS.md](../CREDITS.md)). The file names Copernicus C3S, NASA GISS, NOAA and NSIDC as sources.

| Variable | Reference series | Range in the file | Unit |
|-----------|-------|---------------|-------|
| Temperature anomaly | NASA GISS | -0.17 °C (1950) to +1.48 °C (2025) | °C against the 1951-1980 mean |
| Atmospheric CO₂ | NOAA | 315.71 ppm (1958) to 427 ppm (2025) | parts per million |
| Arctic sea ice (September) | NSIDC, values specific to the composition | 7.0 M km² (1979) to 3.7 M km² (2025), lowest value 3.41 M km² (2012) | million km² |
| Sea level | Copernicus | 0 mm (1993) to +110 mm (2025) | mm above the 1993 baseline |

Values between the listed years are interpolated linearly. Before the first year of a series the first value holds (CO₂ before 1958, sea ice before 1979, sea level before 1993). In the work one year lasts about 3.2 seconds.

---

## 3. Data to sound mappings

During data playback, each frame schedules new target values 50 milliseconds ahead on the audio clock.

### 3.1 Temperature - drone frequency

The temperature anomaly drives the fundamental of a drone of four oscillators on the natural harmonic series.

Formula - `freq = 55 + ((temp + 0.17) / 1.65) × 165`, limited to 55-220 Hz

| Year | Anomaly | Drone frequency | Filter cutoff |
|------|---------|-----------------|---------------|
| 1950 | -0.17 °C | 55 Hz (A1) | 300 Hz |
| 1980 | +0.26 °C | 98 Hz | 589 Hz |
| 2000 | +0.39 °C | 111 Hz | 723 Hz |
| 2016 | +1.01 °C | 173 Hz | 1913 Hz |
| 2020 | +1.02 °C | 174 Hz | 1943 Hz |
| 2025 | +1.48 °C | 220 Hz (A3) | 4000 Hz |

Drone make-up

| Oscillator | Ratio | Waveform | Level | At 55 Hz | At 220 Hz |
|-------------|----------|-------------|---------------|---------|----------|
| Fundamental | 1:1 | sine | 0.25 (-12 dB) | 55 Hz | 220 Hz |
| 2nd harmonic | 2:1 | sine | 0.15 (-16.5 dB) | 110 Hz | 440 Hz |
| 3rd harmonic | 3:1 | triangle | 0.02 to 0.12, with CO₂ | 165 Hz | 660 Hz |
| 5th harmonic | 5:1 | sine | 0 to 0.06, with CO₂ | 275 Hz | 1100 Hz |

Each oscillator has its own vibrato LFO at a random rate between 0.03 and 0.11 Hz, with a depth of ±0.3% of its frequency (about ±5 cents), for organic beating.

Temperature also drives the drone's lowpass filter on an exponential curve.
- -0.17 °C - cutoff 300 Hz (dark, muffled sound)
- +1.48 °C - cutoff 4000 Hz (bright, exposed sound)

### 3.2 CO₂ - harmonic density and noise

CO₂ concentration drives two parameters.

**Drone harmonics** - at 315 ppm the sound rests on the fundamental and the 2nd harmonic, with a faint 3rd harmonic and no 5th (a pure, simple sound). At 427 ppm the 3rd harmonic reaches 0.12 and the 5th 0.06 (a dense, saturated sound). The metaphor is direct, more CO₂ in the atmosphere, more content in the spectrum.

**Filtered noise** - a layer of pink noise through a bandpass filter. As CO₂ rises the centre frequency climbs from 200 to 2200 Hz, the filter widens (Q from 3 to 1) and the level grows from silence to 0.12. At 315 ppm the noise cannot be heard. At 427 ppm it becomes a constant presence, like an atmosphere charging up.

Formulas, with `c = (co2 - 315) / 112`
- Centre frequency - `200 + c × 2000` Hz
- Q - `3 - c × 2`
- Level - `c × 0.12`

### 3.3 Arctic sea ice - high-frequency texture

The app's Arctic sea-ice series, stored as `september_minimum`, drives a layer of white noise through a highpass filter, a crystalline texture like crackling ice. Its values are artistic inputs specific to the composition (see [CREDITS.md](../CREDITS.md)).

- Mapping range - 7.05 M km² gives level 0.08 and a cutoff at 6000 Hz (bright shimmer), 3.0 M km² would give level 0 and a cutoff at 2000 Hz
- With the values in the file the layer starts close to its full level (7.0 M km² until 1979) and in 2025 (3.7 M km²) it is down to less than a fifth of it

The mapping is direct. As the ice shrinks, the crystalline sound becomes quieter and its highpass cutoff falls, and the fading of the sound becomes the information.

### 3.4 Sea level - reverb depth

Sea level drives the reverb send of the whole mode.

- 0 mm (1993 baseline and earlier) - reverb send 0.15 (defined sound)
- +110 mm (2025) - reverb send 0.65 (submerged, blurred sound)

The metaphor is literal. As the sea rises, the sound floods.

### 3.5 Shared engine underneath

The main render loop keeps running in this mode with the timeline paused on its opening state. The shared drone engine therefore keeps sounding at its Equilibrium settings (55 Hz, dark filter) underneath the mode's own drone, together with a very faint granular layer. The pause (Space) fades out only the mode's own layers. Once the coda begins, its two tones and its completion timer run independently of the pause.

---

## 4. Final coda - "Memory of the Earth"

After the journey from 1950 to 2025 the piece continues with a coda. Times are counted from the end of the 240 seconds.

```
Time        0s      4s      6s      8s      12s     16s     24s     28s  30s   32s
Mode layers  fade out to silence by 8 s (CO2 noise by 6 s, ice texture by 5 s)
62.64 Hz              rises 4-16 s to 0.25, holds to 24 s, fades by 30 s
125.28 Hz                     rises 6-16 s to 0.1, holds to 24 s, fades by 30 s
Reverb send (mode layers)             rises to 0.7 by 12 s, closes by 28 s
Data panel   fades out over the first 10 s
Label        "7,83 Hz" appears after 5 s and fades out about 15 s later
Final fade                                                                    at 32 s
Credits      about 11 s after the final fade begins
```

62.64 Hz is three octaves above the 7.83 Hz Schumann resonance, the natural electromagnetic resonance of the Earth-ionosphere cavity, excited by lightning around the globe (about 50 strikes per second). The 62.64 Hz tone carries a very slow vibrato (7.83 / 200 = 0.039 Hz, ±0.8 Hz). The second tone sits an octave higher, at 125.28 Hz (7.83 × 16).

The return to this low frequency after 4 minutes of ascent towards 220 Hz creates a strong perceptual contrast. During the coda the label "7,83 Hz" appears in the centre of the screen with two lines in Italian naming the Schumann resonance as the natural electromagnetic frequency of the Earth. The shared final fade begins 32 seconds after the coda starts, and the credits appear about 11 seconds later.

### 4.1 The Schumann resonance in this mode

| Element | Use of the Schumann resonance | Value |
|----------|-------------------|--------|
| Drone filter LFO | A 7.83 Hz sine modulates the cutoff of the lowpass filter | ±50 Hz |
| Coda tone | Oscillator at 62.64 Hz (7.83 × 8) | Three octaves up |
| Coda vibrato | LFO at 7.83 / 200 Hz on the 62.64 Hz tone | 0.039 Hz, ±0.8 Hz |
| Coda 2nd tone | 125.28 Hz (7.83 × 16) | Four octaves up |

The 7.83 Hz pulsation on the drone filter is infrasonic (it is not heard as a pitch) and is perceived as a timbral modulation, the sound "breathes" at the rhythm of the Earth's resonance. The vibrato of the mode's own drone uses random rates (section 3.1). The Schumann-derived vibrato rates belong to the shared drone engine that keeps sounding underneath (section 3.5).

### 4.2 Scientific background

The Schumann resonance (Winfried Otto Schumann, 1952) is a phenomenon of classical physics, standing electromagnetic waves in the cavity between the Earth's surface and the ionosphere (about 60-100 km up). The first five resonance modes are approximately 7.83, 14.3, 20.8, 27.3 and 33.8 Hz. Their frequencies depend on the geometry and the electromagnetic properties of the Earth-ionosphere cavity. Terra Viva uses 7.83 Hz as its reference value.

The value 7.83 Hz is not a fixed constant. It varies by fractions of a hertz with the time of day, the season, solar activity and the state of the ionosphere.

Sources
- Schumann, W.O. (1952). "Über die strahlungslosen Eigenschwingungen einer leitenden Kugel, die von einer Luftschicht und einer Ionosphärenhülle umgeben ist". Zeitschrift für Naturforschung A, 7(2), 149-154.
- NASA Space Physics Data Facility, https://spdf.gsfc.nasa.gov/
- Price, C. (2016). "ELF Electromagnetic Waves from Lightning: The Schumann Resonances". Atmosphere, 7(9), 116. https://doi.org/10.3390/atmos7090116

---

## 5. Visuals

The screen shows
- **Satellite images** as background, cycling slowly through the five sets (a new image every 48 seconds, chosen at random within the set after the first ice image)
- **Current year** in large type (3rem), pale blue in the first half of the temperature range and shifting from orange to red in the second half
- **Four climate values** with animated bars
- **Overall progress bar** at the bottom of the panel
- A discreet **✕** button in the upper left

The image stays almost still (a minimal displacement and a slight breathing pan). The colour-shift intensity grows with temperature up to 0.3, while the shader's climate inputs keep their 1950 values, so the tint stays faint.

Keys - **Space** pauses the data timeline and fades the mode's main layers out over 1.5 seconds or back in over 1 second (the shared drone, and during the coda its two tones and timer, carry on), **Esc or M** asks whether to return to the start screen.

Known limit - the 32-second completion timer of the coda stays active after leaving the mode. After leaving during the coda, reload the page before starting another mode, otherwise the old timer can start the final fade and the credits in the middle of the new run.

---

## 6. Time and perception

### 6.1 Why 4 minutes
75 years compressed into 240 seconds give about 3.2 seconds per year. This is enough to perceive
- the slow stability of 1950-1980 (small variations, the sound changes little)
- the acceleration after 2000 (faster variations, the pitch clearly climbs)
- the jump of the last five years (in the file the anomaly goes from +1.02 °C in 2020 to +1.48 °C in 2025)

### 6.2 The accelerating curve made audible
The most significant feature of the climate data is its non-linearity. In the file the temperature anomaly rises by 1.09 °C between 2000 and 2025, against 0.56 °C over the previous fifty years. With the linear temperature to frequency mapping the average climb of the pitch is steeper in the final 25 years, with local falls as well as rises (from 174 Hz in 2020 down to 157 Hz in 2021, then up again). The pitch approaches 220 Hz as playback nears the 2025 endpoint. The year display rounds down, so the last year it shows during data playback is 2024.

### 6.3 Absence as data
The thinning sea-ice layer is an example of sonification by subtraction, where the information lies in the loss of sound. When listeners notice that the high shimmer of the first part has faded, they are perceiving the loss of the ice.

---

## 7. References

- Sonification of scientific data - Hermann, Hunt and Neuhoff (eds.), "The Sonification Handbook" (Logos, 2011)
- Data-driven music - Brian Foo, "Two Trains" (sonification of income data along a New York subway line)
- Schumann, W.O. (1952). Electromagnetic resonances of the Earth-ionosphere cavity. Fundamental at 7.83 Hz, used in Terra Viva as a reference and modulation frequency
- Nickolaenko, A.P. and Hayakawa, M. (2002). "Resonances in the Earth-Ionosphere Cavity". Kluwer Academic Publishers
