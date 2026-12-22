# Performance Live - technical and artistic notes

**Mode** - live performance with mouse, touch and keyboard, plus an optional MIDI controller
**Duration** - open while the timeline is paused, then up to 5 minutes from the first section jump (see section 2)
**Source files** - `src/modes/PerformanceMode.js`, `src/core/MIDIController.js`
**Depends on** - Timeline, GranularSynth, ResonantDrones, DataSonifier, PulseLayer, ShaderProcessor, MIDIController, PerformanceHUD, ClimateHUD, VideoExporter

---

## 1. Description

Performance Live turns the browser into an instrument played live. The performer (Francesco Mariano) decides when to change section, where to explore the image, when to strike rhythmic onsets and run patterns, and when to request additional captions.

The satellite image fills the window with the slow Ken Burns movement of the current section. Every click or tap schedules a rhythmic onset about 20 milliseconds ahead on the audio clock, with a timbre taken from the pixel under the scan point. The audible latency also depends on the browser and the audio device. On screen the audience sees the image, a thin ring marking the pointer, the climate panel in the upper left and a discreet ✕ button. The performer's HUD is visible when the mode starts and is hidden or shown with H. Once the timeline is running, captions appear automatically and T requests more. They are shown in Italian only, because the mode's `performance-mode` class hides the English line.

---

## 2. Differences from the other modes

| Aspect | Explore / Auto | Performance Live |
|---------|-------------|------------------|
| Timeline | Automatic (5 min) | Paused on section 1 at start, then automatic towards the 5-minute mark from the first jump to another section |
| Sections | Advance on their own | Advance on their own once the timeline runs, with jumps on keys 1-5 or MIDI notes 36-40 |
| Scan | Pointer and auto-spiral / pre-programmed trajectory | Pointer or touch position, or MIDI CC 1 and 2 |
| Rhythm | One automatic pattern per section | Onsets from clicks and taps, four user patterns, adjustable tempo |
| Interface | Panel / large climate panel | Performer HUD (H), climate panel, pointer ring, ✕ button |
| Full screen | Optional / automatic | Left to the browser (not requested by the mode) |
| Duration | Fixed 5 min | Open while the timeline is paused |
| Audio start | When the mode is chosen | When the mode is chosen |

The timeline starts paused on Equilibrium. Selecting a different section (keys 1-5 or MIDI notes 36-40) moves to its start and sets the timeline running from there. Selecting the current section again has no effect outside a transition, so key 1 and note 36 leave the timeline paused at the start. From the first jump the sections advance on their own towards the 5-minute mark, and the performer can change the remaining duration with another jump or end the piece earlier with Esc.

---

## 3. Gestures and rhythm

| Gesture | Effect |
|---------|--------|
| Mouse move or touch drag | Moves the scan point towards the pointer (35% of the distance per event) and the ring follows the pointer |
| Left click, one-finger tap | Mid onset |
| Right click, two-finger tap | Sub onset |
| Continuous mouse movement | Light high onsets at a rate that depends on the incoming pointer events (about four per second at 60 events per second) |

The onsets take their timbre from the pixel under the scan point.
- **Sub** - 40-90 Hz from lightness, decay 0.22-0.52 s from saturation
- **Mid** - 180-720 Hz from lightness (logarithmic), decay 70-190 ms from saturation, with a touch of FM
- **High** - noise mixed with a tone at 1.5-4.5 kHz from saturation, decay 30-80 ms
- **Pan** - from hue
- **Level** - set by the rhythmic intensity (keys [ and ]), which also scales the patterns

Each onset is rendered into a buffer with a raised-cosine attack, an exponential decay and a final zero sample.

---

## 4. Keyboard

| Key | Action |
|-------|--------|
| 1-5 | Jump to another section (the timeline then runs from there) |
| A / S / D / F | Start or stop user pattern 1, 2, 3 or 4 |
| Space | Play or stop the selected pattern |
| Q / W | Tempo down or up by 4 BPM (range 40-140) |
| Mouse wheel | Tempo up or down by 2 BPM |
| [ / ] | Rhythmic intensity down or up by 10% |
| Z / X | Displacement intensity down or up by 0.1 (range 0-3) |
| G | Sub onset |
| V | Dissolve to another image of the current set |
| T | Request an additional caption when the overlay is free |
| H | Show or hide the performer HUD |
| R | Start or stop video recording |
| B | Mute or unmute the audio |
| Esc | Start the final fade |
| M | Ask whether to return to the start screen |

The four user patterns run on a 16th-note grid. Pattern 1 is a steady sub pulse on each beat. Pattern 2 has sub hits on beats one and three, mid hits on beats two and four and high hits on the off-beats. Pattern 3 is a 12-step cycle of sub and mid hits. Pattern 4 is a syncopated figure with all three onset types.

---

## 5. MIDI control

The mode listens to every MIDI input through the Web MIDI API, available in Chrome and other Chromium-based browsers. A controller is optional. The mapping lives in `MIDI_MAP` in `src/config.js`.

### 5.1 Control Change - continuous parameters

| CC | Parameter | Range | Description |
|----|-----------|-------|-------------|
| 1 (Mod Wheel) | scanX | 0-1 | Horizontal scan position |
| 2 | scanY | 0-1 | Vertical scan position |
| 3 | grainDensity | 0-40 | Granular density override (the synth caps the base rate at 20 grains/s) |
| 4 | displacementIntensity | 0-3 | Displacement intensity, held until changed |
| 5 | pitchSpread | 0-1200 cents | Granular pitch spread |
| 7 (Volume) | droneMix | 0-1 | Drones at 1 - value, granular at value, 0.5 s ramp |
| 11 (Expression) | reverbMix | 0-1 | Reverb wet at value, dry at 1 - value, 0.5 s ramp |
| 74 (Filter) | filterCutoff | 200-6000 Hz | Cutoff of the drone lowpass filter, 0.5 s ramp |

The displacement moves the vertices along the depth axis of the orthographic camera, so it does not show as a deformation of the image.

In this release the render loop writes the current section's values for granular density, pitch spread, drone and granular levels and reverb balance on every frame. CC 3, 5, 7 and 11 therefore act only for an instant before the section values return. CC 1, 2, 4 and 74 hold their values (the drone cutoff until the climate mapping sends a new temperature value, which happens while the timeline is running).

### 5.2 Note On - discrete triggers

| Note | Action | Description |
|------|--------|-------------|
| C2 (36) | section1 | Jump to section 1 (Equilibrium) |
| C#2 (37) | section2 | Jump to section 2 (Signals) |
| D2 (38) | section3 | Jump to section 3 (Acceleration) |
| D#2 (39) | section4 | Jump to section 4 (Crisis) |
| E2 (40) | section5 | Jump to section 5 (Listening) |
| F2 (41) | dissolveNext | Dissolve to another image of the current set |
| F#2 (42) | toggleText | Request an additional caption when the overlay is free |
| G2 (43) | triggerFadeOut | Start the final fade |

Note On messages with velocity 0 and Note Off messages are ignored.

Notes 36-40 follow the same rule as keys 1-5. The MIDI listeners can stay active after leaving Performance Live, so disconnect the controller or reload the page before switching to another mode.

---

## 6. Performer HUD

Shown in the upper left when the mode starts, hidden or shown with H. It shows
- current section, time within the section and section length, and a REC mark while recording
- frame rate and the name of the MIDI device (reported when a device is connected after the mode has started)
- scan position, granular density and pitch spread
- tempo, selected pattern and its state, rhythmic intensity

---

## 7. Performance practice

### 7.1 A possible structure
1. Start in Equilibrium with the timeline paused, exploring the ice image slowly with the pointer over the drones
2. Introduce sparse sub onsets (right click or G), then start pattern 1 at a low tempo
3. Press 2 for Signals, sweep across the forest image and let the granular layer emerge, switching to pattern 2
4. Move to Acceleration with 3, raise the tempo, use V for a manual dissolve
5. In Acceleration and Crisis use faster gestures and denser patterns (3 and 4) with higher intensity
6. In Crisis push the rhythmic density to the limit
7. In Listening return to the centre of the image and stop the patterns. Listening schedules one caption of its own, so leave T untouched for a single caption
8. End with Esc when the moment is right

### 7.2 Technical notes for the stage
- Use Chrome or another Chromium-based browser for Web MIDI
- Test the MIDI controller before going on stage. For a device already connected when the mode starts, check the browser console and try a mapped control. To see the device name in the HUD, connect or reconnect it after the mode has started
- Recording with R captures the canvas and the audio output as a WebM file. Page elements outside the canvas (HUD, climate panel, captions, pointer ring) are left out of the video
- In case of audio problems, B mutes and unmutes without stopping the image
- Load the page fresh before the performance. After a return to the start screen the caption scheduler keeps the section of the previous run, and T can draw a caption from that section's list

---

## 8. Schumann resonance in the drone

The shared drone engine has eight partials. Their vibrato LFOs take four base rates derived from the Schumann resonance frequencies (7.83, 14.3, 20.8 and 27.3 Hz), divided down to sub-audio values and assigned to the partials in turn. Each partial then scales its rate by a small offset (1 + 0.07 × partial index) to keep the cycles apart.

| Partial (ratio) | Base rate | Derivation | Rate in use | Depth |
|-------------|----------|-------------|---------|---------|
| Sub-octave (0.5) | 0.0783 Hz | 7.83 / 100 | 0.0783 Hz | 3 cents |
| Fundamental (1) | 0.0715 Hz | 14.3 / 200 | 0.0765 Hz | 4 cents |
| 2nd harmonic (2) | 0.0347 Hz | 20.8 / 600 | 0.0395 Hz | 5 cents |
| 3rd harmonic (3) | 0.1092 Hz | 27.3 / 250 | 0.1321 Hz | 3 cents |
| 4th harmonic (4) | 0.0783 Hz | 7.83 / 100 | 0.1002 Hz | 3 cents |
| 5th harmonic (5) | 0.0715 Hz | 14.3 / 200 | 0.0965 Hz | 4 cents |
| 6th harmonic (6) | 0.0347 Hz | 20.8 / 600 | 0.0492 Hz | 5 cents |
| 8th harmonic (8) | 0.1092 Hz | 27.3 / 250 | 0.1627 Hz | 3 cents |

These different slow rates produce long cycles of variation and give the drone an organic, living character. The faster beating comes from the three unison voices at -4, 0 and +4 cents of the seven partials above the sub-octave. The sub-octave has a single centred voice. The link with the Schumann resonance (the electromagnetic resonance of the Earth-ionosphere cavity) gives the modulation a physical meaning.

---

## 9. References

- Web MIDI API - W3C specification, https://webaudio.github.io/web-midi-api/
- Schumann resonance - W.O. Schumann (1952), Nickolaenko and Hayakawa (2002)
- Granular synthesis - Curtis Roads, "Microsound" (MIT Press, 2001)
- Drone music - La Monte Young, "The Well-Tuned Piano"; Éliane Radigue, "Trilogie de la Mort"
- Copernicus images - ESA Sentinel missions
