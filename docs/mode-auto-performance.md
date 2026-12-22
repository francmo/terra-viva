# Auto Performance - technical and artistic notes

**Mode** - unattended automatic playback
**Duration** - 5 minutes (300 seconds), followed by the final fade and the credits
**Source file** - `src/modes/AutoPerformanceMode.js`
**Depends on** - Timeline, GranularSynth, ResonantDrones, DataSonifier, PulseLayer, ShaderProcessor, SatelliteLayer, TextOverlay

---

## 1. Description

Auto Performance plays the Terra Viva composition from start to finish with no input from the audience. It is meant for screenings, concerts and exhibitions.

The work runs full screen with the same five-section structure as Explore (300 seconds). The scan point of the granular synthesiser follows a pre-programmed trajectory for each section, the satellite images follow a programmed sequence, and fixed captions appear at set times. A large climate panel in the lower left corner shows the year and the four climate values as the piece advances.

---

## 2. Differences from Explore

| Aspect | Explore | Auto Performance |
|---------|---------|------------------|
| Timeline | Automatic | Automatic |
| Interface | Side panel, density slider, section dots, climate panel | Large climate panel (lower left) and a discreet ✕ button |
| Granular scan | Pointer, plus a spiral auto-scan after a pause | Pre-programmed trajectory for each section |
| Images | First ice image, then chosen at random within each section's set | Programmed sequence, two images per section |
| Captions | Fixed texts from `fallback-texts.json`, at a rate set by each section | Ten fixed captions written into the mode, two per section, shown in Italian |
| Full screen | Optional (button) | Requested automatically |
| Interaction | Mouse, touch, keyboard | Keys 1-5, M, Esc and the ✕ button |

---

## 3. Scan trajectories

Each section has its own trajectory, matched to the character of the section. The trajectories are deterministic functions of time and section progress, and they assume a fresh start. After an Explore run that ended with the spiral auto-scan active, the granular synthesiser can keep sampling along the spiral, so reload the page before an Auto Performance that follows Explore. The scan point follows the target with smoothing (5% of the distance per frame) and stays within 0.05-0.95 of the image on both axes.

### 3.1 Equilibrium (0:00-1:00) - slow spiral
The scan point starts near the centre and widens slowly in an elliptical spiral across the ice image.
- Radius - from 0.05 to 0.30 of the field
- Angular speed - 0.3 rad/s horizontally, 0.21 rad/s vertically (vertical radius 80% of the horizontal one)
- Character - breath, stability

### 3.2 Signals (1:00-2:00) - horizontal sweep
A slow horizontal sweep with a vertical drift, like a satellite passing over the forest.
- Horizontal position - 0.3 ± 0.35 (sine at 0.2 rad/s)
- Vertical drift - 0.4 ± 0.15 (sine at 0.08 rad/s), plus a downward shift of 0.2 across the section
- Character - exploration, growing attention

### 3.3 Acceleration (2:00-3:15) - figure of eight
A figure-of-eight path (horizontal and vertical sines in a 1:2 ratio) whose speed grows through the section.
- Phase - horizontal `elapsed × (0.4 + 0.3 × sectionProgress)`, vertical twice that value, where `elapsed` is the time since the render loop started, so the coefficient rises from 0.4 to 0.7 during the section
- Amplitude - ±0.35 horizontal, ±0.25 vertical
- Character - tension, restless movement

### 3.4 Crisis (3:15-4:15) - moves between zones
The scan point travels between six fixed zones of the image, one zone every 8 seconds, with smoothstep easing and a small jitter on top.
- Six zones - (0.2, 0.3) (0.8, 0.2) (0.6, 0.7) (0.3, 0.8) (0.7, 0.5) (0.4, 0.4)
- Time per zone - 8 seconds
- Jitter - ±0.03 (sines at 3.1 and 2.7 rad/s)
- Character - overload, fragmentation

### 3.5 Listening (4:15-5:00) - return to the centre
The scan point slows down and settles on the centre of the image. The amplitude of the residual movement shrinks to zero by the end of the section.
- Residual oscillation - ±0.08 horizontal, ±0.06 vertical, decreasing
- Final position - at rest on (0.5, 0.5)
- Character - calm, silence, contemplation

---

## 4. Images and captions

Each section has two programmed images from its set. The transition to the second image starts halfway through the section (at 60% in Listening) and lasts 10 seconds. The granular synthesiser switches its source when the transition finishes. In this repository seven of the ten scheduled images, including the final Earth image, are placeholders. Since the synthesis reads the pixels, the local version also sounds different from the online work.

| Section | Image set | Transition into the section | Transition to the second image |
|---------|-----------|-----------------------------|--------------------------------|
| 1. Equilibrium | Ice | First image shown from the start | Crossfade |
| 2. Signals | Forests | Fade through black | Crossfade |
| 3. Acceleration | Oceans | Fade through black | Crossfade |
| 4. Crisis | Cities | Fade through black | Crossfade |
| 5. Listening | Atmosphere | Fade through black | Noise dissolve to the whole Earth |

Every image change uses the same 10-second dissolve animation. The first image is fixed. At the four later section boundaries the change starts 2 seconds before the boundary with the transition shared by all modes, which picks a random image of the new set, possibly the scheduled one. At the boundary the scheduled image replaces it as the target of the dissolve already in progress.

Each scheduled image has a caption stored in Italian and English. During playback the screen shows the Italian text, because the mode's `performance-mode` class hides the English line (`src/styles/textoverlay.css`). The captions refer to the scenes of the original images, even when a placeholder is displayed. The first caption of a section appears 6 seconds after the section starts and the second 6 seconds after the second image change begins, 4 seconds before the granular source switches. Each caption fades in over 2 seconds, stays for 10 seconds and fades out over 2 seconds. The automatic text scheduler used by the other modes is switched off in this mode.

---

## 5. Sound

The sound engine is the same as in Explore. The resonant drones follow the temperature and CO₂ values, the granular synthesiser reads the pixels under the scan point, and the rhythmic pulse layer plays one pattern per section (48, 72, 84, 100 and 40 BPM). The per-section parameters (granular density, grain shape, pitch spread, drone level, reverb, pulse level) change with a 5-second easeInOutCubic crossfade at each section boundary.

---

## 6. Variation between runs

The programmed images and captions are the same on each run, apart from the random image that the shared transition shows briefly at the four later section boundaries, before the scheduled image of the new section takes over. Images and captions follow timers set at the start of playback, so a jump with keys 1-5 can put them out of sync with the timeline. The sound varies in its detail.
- Each grain samples the image at a slightly displaced point around the scan position (±0.01)
- Grain timing carries a random jitter whose amount depends on the section
- Grain pitch receives a random deviation within the section's pitch spread
- The slow modulators of the drone (vibrato, amplitude breathing, filter) run at different slow rates, producing long cycles of variation

---

## 7. Schumann resonance

Auto Performance shares the Schumann-derived modulation of the drone with the other modes that use the shared engine. The drone has eight partials. Their slow vibrato LFOs take four base rates obtained by dividing the Schumann frequencies (7.83, 14.3, 20.8 and 27.3 Hz) down to sub-audio values (0.0783, 0.0715, 0.0347 and 0.1092 Hz). The four rates are assigned to the partials in turn, each scaled by a small per-partial offset, with a depth of 3 to 5 cents. The audible beating comes mainly from the three slightly detuned unison voices (-4, 0 and +4 cents) of the seven partials above the sub-octave. The sub-octave has a single centred voice.

This link ties the slow life of the drone to the natural electromagnetic resonance of the Earth-ionosphere cavity, while leaving the aesthetic character of the sound unchanged.

---

## 8. Ending

At 5:00 the composition ends. Audio and image fade out over 8 seconds, the climate panel disappears, and 2 seconds after the end a closing line appears in larger type, in Italian with the English line "Let's take good care of it. It is our home." The credits screen appears 11 seconds after the end and covers the closing line. A click on the credits returns to the start screen.

### Playback controls

- **1-5** - jump to the start of a section
- **Esc** - end the piece early (final fade, closing line, credits)
- **M** or the **✕** button - ask whether to return to the start screen

---

## 9. Context of use

- Full-screen projection in concerts and screenings
- Exhibitions, with a restart by click after each run (the mode does not loop on its own)
- For a screening that follows an Explore run, reload the page first

---

## 10. References

- Granular synthesis - Curtis Roads, "Microsound" (MIT Press, 2001)
- Drone music - La Monte Young, Éliane Radigue
- Schumann resonance - W.O. Schumann (1952), Nickolaenko and Hayakawa (2002)
- Copernicus images - ESA Sentinel missions, dataspace.copernicus.eu
