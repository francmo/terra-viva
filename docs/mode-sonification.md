# Sonification - technical and artistic notes

**Mode** - spectral sonification of the satellite images
**Duration** - continuous (30 seconds per image by default, endless cycle)
**Source files** - `src/modes/SonificationMode.js`, `src/visual/ImageAnalyzer.js`
**Depends on** - ImageAnalyzer, SatelliteLayer, AudioEngine, ClimateHUD

---

## 1. Description

Sonification turns the Copernicus satellite images into sound through a spectral reading in real time. A vertical playhead moves from left to right across the image, reads the pre-analysed pixel data column by column and translates it into a soundscape that evolves over time.

Explore and Auto Performance are compositions structured in five sections. Sonification is a continuous generative process in which the image itself is the score, and each image sounds very different from the others.

---

## 2. Pipeline

### 2.1 Image pre-analysis (ImageAnalyzer)

The analyser draws the image at 512 × 128 pixels and computes the data for all 512 columns (the playhead positions) in one pass, before the playhead reads them. For each column it extracts

| Data | Description | Use |
|------|-------------|-----------|
| brightness[32] | Vertical lightness profile (32 bands of 4 rows each) | Level of each noise band and each sine |
| edgeMap[32] | Edge strength per band | Activation of the sines, resonance of the noise filters |
| edgeTotal | Overall edge density of the column | Tremolo, delay, playhead glow |
| dominantHue | Hue weighted by saturation and lightness (0-1) | Stereo position of the noise bands |
| saturation | Mean colour saturation | Computed, unused in this release |
| textureComplexity | Spread of the brightness profile | Brightness of the playhead line |
| terrain.water | Share of pixels classified as water | Terrain sound profile |
| terrain.ice | Share of ice or snow | Terrain sound profile |
| terrain.vegetation | Share of vegetation | Terrain sound profile |
| terrain.urban | Share of urban, desert or rock | Terrain sound profile |
| terrain.cloud | Share of cloud | Terrain sound profile |
| verticalGradient | Lightness difference between top and bottom | Computed, unused in this release |
| colorSpread | Colour variety (active hue regions) | Computed, unused in this release |

Terrain classification uses the HSL colour of each pixel, tested in this order.
- Ice - L above 0.85 and S below 0.2 (cloud when L is above 0.92)
- Water - H 0.5-0.72 with L below 0.4, or H 0.45-0.75 with S above 0.15
- Vegetation - H 0.17-0.47, S above 0.2, L 0.15-0.65
- Urban, desert or rock - S below 0.25, L 0.2-0.7
- Reddish pixels (R above 0.5, G and B below 0.4) count half as vegetation and half as urban, and every remaining pixel counts 0.3 as urban

### 2.2 Hybrid synthesis

The sound comes from two simultaneous layers.

**Subtractive layer (continuous texture)**
Pink noise (a 3-second looping buffer generated with Paul Kellet's filter method) feeds **16 bandpass filters** with approximately logarithmically spaced centre frequencies

`40, 65, 95, 130, 180, 250, 360, 500, 720, 1000, 1400, 2000, 2800, 4000, 5600, 7500 Hz`

This distribution covers more than seven octaves (40-7500 Hz).

For each filter
- the target level is `profile × brightness × 0.35 × fade`, the product of the terrain profile (table below), the lightness of an image band (noise band n reads brightness band 2n, so the lowest band reads the top of the image) and the sweep fade, approached by 10% of the remaining difference per frame
- the resonance (Q) is the terrain value plus five times the edge strength of the band, up to 15
- the stereo position follows the dominant hue of the column (the same for all bands, within ±0.6)

| Terrain | Spectral character | Resonance | Reverb send | Delay send |
|---------|-------------------|-----------|-----------|-----------|
| Water | Low frequencies dominant, deep rumble | Medium (Q 3) | High (0.55) | 0.05 |
| Ice | High frequencies, crystalline shimmer | High (Q 7) | Medium-high (0.45) | 0.1 |
| Vegetation | Middle frequencies, organic texture | Low (Q 2.5) | Low (0.2) | 0.15 |
| Urban | Many bands, complex and harsh | High (Q 5) | Very low (0.12) | 0.35 |
| Cloud | Very faint, diffuse, almost silent | Minimal (Q 0.8) | Maximum (0.75) | 0 |

The profiles are blended in proportion to the terrain shares found in the column.

**Additive layer (structure)**
**32 sine oscillators**, logarithmically spaced from 3000 Hz (top band of the image) down to 100 Hz (bottom band). A sine sounds only where its band shows structure in the image, that is an edge strength above 0.12, with a level proportional to edge strength and lightness.

Structure is measured by comparison.
- Vertical contrast - lightness difference between neighbouring pixels in the same column
- Horizontal contrast - lightness difference with the previous column (edges in time)

Uniform areas (open ocean, sky, flat ice) therefore produce only filtered noise, while edges and detail (coastlines, forest boundaries, urban grids) produce pure tones that rise out of the texture.

### 2.3 Image-driven effects

**Tremolo** (sine LFO on the mode's output gain, 3-8 Hz)
Driven by sustained contrast, a smoothed average of the column edge density. Areas with many close edges (urban texture, detailed forest) produce a clear amplitude modulation, up to ±0.25 on an output gain of 0.7.

**Feedback delay** (0.3 seconds, feedback 0.25, lowpass at 2.5 kHz in the loop)
The target send level is `min(0.4, (terrainDelay + 0.3 × edgeTotal) × fade)`, approached by 4% of the remaining difference per frame. Urban areas and strong edges (ocean to land, forest to cleared land) bring out a rhythmic echo.

**Reverb** (the convolution reverb of the shared engine)
The send level follows the terrain profile. Water, ice and cloud open a wide space, while cities and vegetation stay close and defined.

### 2.4 Shared engine underneath

The main render loop keeps running in this mode with the timeline paused on its opening state. As a result the shared drone engine keeps sounding underneath the sonification at its Equilibrium settings (55 Hz, dark filter), together with a very faint granular layer, and the main reverb balance stays at the Equilibrium value.

---

## 3. Playhead and transitions

### 3.1 Playhead movement
The vertical playhead crosses the image from left to right in 30 seconds. Arrow Up makes the sweep 5 seconds longer and Arrow Down 5 seconds shorter, within 10-60 seconds.

### 3.2 Transitions between images
- At 80% of the sweep the visual dissolve to the next image starts (10 seconds long) and the analyser switches straight away to the incoming image, while the sound fades out between 80% and 100% of the sweep
- When the playhead returns to the left edge the analyser reads the current texture again, and the sound fades in over the first 5% of the sweep
- With sweeps shorter than 50 seconds, the default 30 seconds included, the dissolve is still running at that moment, so the current texture is still the outgoing one. The sound can therefore briefly anticipate the next image during the fade-out and then return to the previous image for most of the following sweep
- With the default 30-second sweep the sequence runs as follows. At 24 seconds the dissolve from image A to image B starts and the sound, fading, reads B. At 30 seconds the playhead returns to the left edge and reads A again. At 34 seconds the dissolve ends with B fully visible, while the sound keeps reading A until 54 seconds, when the analyser moves on to image C
- This sequence concerns the noise and sine layers of the mode. The faint granular layer of the shared engine underneath (section 2.4) switches its source when each dissolve ends
- With sweeps longer than 50 seconds the dissolve finishes before the sweep ends, and a second image change can start before the playhead returns to the left edge

### 3.3 Image cycle
The five image sets (ice, forests, oceans, cities, atmosphere) follow one another in sequence. The first image is the first of the ice set, and every later image is chosen at random within its set.

---

## 4. Interaction

- **Space** - pause and resume (fade out over 1.5 seconds, fade in over 1 second). The playhead stops during the pause.
- **Arrow Right / Arrow Left** - next or previous image set, with the playhead back at the left edge
- **Arrow Up / Arrow Down** - longer or shorter sweep (±5 seconds)
- **✕ (upper left), Esc or M** - ask whether to return to the start screen

On screen the mode shows the playhead with a soft glow, the name of the image set in the upper right, the dominant terrain in the lower right, and a small panel in the upper left with the mode name, the set and the terrain (in Italian). Image displacement and climate colour effects stay at a minimum.

---

## 5. Scientific and artistic background

### 5.1 Spectral sonification
Reading an image as a spectrogram with a vertical playhead has significant historical precedents.
- **ANS synthesiser** (Evgeny Murzin, 1958) - a photoelectronic instrument that reads drawings on glass plates as sound spectra
- **UPIC** (Iannis Xenakis, 1977) - a graphic system in which the composer draws waveforms and spectra
- **MetaSynth** (U&I Software) - software that turns images into sound with the same playhead metaphor
- **Photosounder** (Michel Rouzic) - two-way conversion between image and sound

### 5.2 Hybrid subtractive and additive synthesis
The combination of filtered noise (subtractive) and sines (additive) follows the nature of satellite images.
- Uniform areas (oceans, ice, atmosphere) have an almost continuous distribution of lightness, best rendered by filtered noise
- Linear structures (coastlines, roads, boundaries) have sharp discontinuities, best rendered by pure tones that appear suddenly

### 5.3 Terrain classification
The colour-based terrain classification is a simplified approximation of real remote sensing. In science, land-cover classification relies on spectral indices such as NDVI (vegetation), NDWI (water) and NDSI (snow). The HSL approximation serves the artistic purpose and gives perceptually consistent results.

---

## 6. Sound character by image theme

| Image theme | Typical sound |
|----------|---------------------|
| Ice | High crystalline shimmer, high resonances, plenty of reverb |
| Forests | Middle-range organic texture, rustle, little reverb |
| Oceans with coastline | Deep rumble that breaks into pure tones as the playhead crosses the edge |
| Cities | Complex many-band noise, rhythmic delay, metallic |
| Atmosphere and the whole Earth | Broad, diffuse, contemplative masses of sound |

The table describes the original images of the online work. In this repository sixteen of the twenty images are placeholders, and since the analysis reads their pixels they sound different.

---

## 7. Relationship with the Schumann resonance

The noise and sine layers of this mode use no Schumann-derived modulation. The Schumann link reaches the mode through the shared drone engine that keeps sounding underneath (section 2.4), whose slow vibrato LFOs are derived from the Schumann resonance frequencies (7.83, 14.3, 20.8 and 27.3 Hz) divided down to sub-audio rates.

The Schumann resonance arises in the cavity between the Earth's surface and the ionosphere. In this mode it provides a reference for the shared drone's vibrato, while the satellite images supply the spectral data.

References
- Schumann, W.O. (1952). "Über die strahlungslosen Eigenschwingungen einer leitenden Kugel". Zeitschrift für Naturforschung A.
- ANS synthesiser - Murzin, E.A. (1958). The first instrument to read images as sound spectra.
- UPIC - Xenakis, I. (1977). Graphic system for spectral composition.
- MetaSynth - U&I Software. Image to sound conversion with a playhead metaphor.
- Curtis Roads, "Microsound" (MIT Press, 2001). Foundations of granular synthesis.
- Hermann, Hunt and Neuhoff (eds.), "The Sonification Handbook" (Logos, 2011). Methods of scientific sonification.
