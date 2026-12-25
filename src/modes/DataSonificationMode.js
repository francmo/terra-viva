/**
 * Data Sonification Mode, direct sonification of climate data over time.
 *
 * A temporal journey from 1950 to 2025 where four climate variables
 * are mapped directly to audio parameters:
 *
 *   Temperature anomaly → Base drone frequency (55-220 Hz, A1-A3)
 *   CO2 concentration   → Harmonic richness (filtered noise bandwidth)
 *   Sea ice extent      → High-frequency texture (crackling, diminishes with ice loss)
 *   Sea level rise      → Reverb depth (rising = more submerged)
 *
 * Visual: clean data display showing values changing in real time,
 * with the satellite images as backdrop cycling slowly.
 *
 * Duration: ~4 minutes (240 seconds, 1950→2025 = 75 years)
 * Data update rate: every 0.3 seconds (~800 data points across the journey)
 */
export class DataSonificationMode {
  constructor(app) {
    this._app = app;
    this._eventBus = app.eventBus;

    // Timeline: 1950 → 2025
    this._yearStart = 1950;
    this._yearEnd = 2025;
    this._duration = 240; // seconds
    this._elapsed = 0;
    this._paused = false;
    this._pauseFading = false;

    // Audio nodes
    this._masterGain = null;
    this._isAudioSetup = false;

    // Drone oscillators (4 harmonics)
    this._droneOscs = [];
    this._droneGains = [];
    this._droneFilter = null;

    // CO2 noise layer
    this._co2Noise = null;
    this._co2Filter = null;
    this._co2Gain = null;

    // Ice texture (high frequency crackling)
    this._iceNoise = null;
    this._iceFilter = null;
    this._iceGain = null;

    // Reverb
    this._reverbSend = null;

    // Climate data
    this._climateData = null;

    // Image cycling
    this._imageSets = ['ice', 'forests', 'oceans', 'cities', 'atmosphere'];
    this._imageIndex = 0;
    this._imageTimer = 0;

    // UI
    this._overlay = null;
    this._backBtn = null;
    this._keyHandler = null;

    // Current values for display
    this._currentYear = 1950;
    this._currentTemp = 0;
    this._currentCO2 = 315;
    this._currentIce = 7.05;
    this._currentSea = 0;
  }

  async init() {
    const app = this._app;
    app.timeline.pause();

    // Mute other sources
    if (app.granularSynth) app.granularSynth.setVolume(0, 0.5);
    if (app.resonantDrones) app.resonantDrones.setVolume(0, 0.5);

    this._climateData = app.climateData;

    this._setupAudio();

    // Start with ice images
    app.satelliteLayer.switchToSet('ice', 0);
    setTimeout(() => app.satelliteLayer.completeTransition(), 200);

    this._buildUI();
    this._setupKeyboard();
    // Safari su iPhone non ha lo schermo intero per le pagine
    document.documentElement.requestFullscreen?.()?.catch(() => {});

    console.log('[DataSonificationMode] Initialized, 1950→2025 in 4 minutes');
  }

  _setupAudio() {
    const ctx = this._app.audioEngine.context;

    this._masterGain = ctx.createGain();
    this._masterGain.gain.value = 0;
    this._masterGain.connect(this._app.audioEngine._masterGain);

    // === DRONE: 4 oscillators in harmonic series ===
    const harmonics = [
      { ratio: 1, type: 'sine', gain: 0.25 },
      { ratio: 2, type: 'sine', gain: 0.15 },
      { ratio: 3, type: 'triangle', gain: 0.08 },
      { ratio: 5, type: 'sine', gain: 0.04 },
    ];

    this._droneFilter = ctx.createBiquadFilter();
    this._droneFilter.type = 'lowpass';
    this._droneFilter.frequency.value = 300;
    this._droneFilter.Q.value = 0.7;
    this._droneFilter.connect(this._masterGain);

    // Schumann resonance LFO: 7.83 Hz modulates filter cutoff
    // Creates a subtle pulsation tied to Earth's electromagnetic heartbeat
    this._schumannLFO = ctx.createOscillator();
    this._schumannLFO.frequency.value = 7.83;
    this._schumannLFO.type = 'sine';
    this._schumannFilterMod = ctx.createGain();
    this._schumannFilterMod.gain.value = 50; // ±50 Hz modulation depth
    this._schumannLFO.connect(this._schumannFilterMod);
    this._schumannFilterMod.connect(this._droneFilter.frequency);
    this._schumannLFO.start();

    for (const h of harmonics) {
      const osc = ctx.createOscillator();
      osc.type = h.type;
      osc.frequency.value = 55 * h.ratio;

      // LFO vibrato
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.03 + Math.random() * 0.08;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = osc.frequency.value * 0.003; // ±3 cents
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfo.start();

      const gain = ctx.createGain();
      gain.gain.value = h.gain;

      osc.connect(gain);
      gain.connect(this._droneFilter);
      osc.start();

      this._droneOscs.push({ osc, gain, lfo, lfoGain, ratio: h.ratio });
      this._droneGains.push(gain);
    }

    // === CO2 NOISE: filtered pink noise, bandwidth grows with CO2 ===
    this._co2Noise = this._createPinkNoise(ctx);
    this._co2Filter = ctx.createBiquadFilter();
    this._co2Filter.type = 'bandpass';
    this._co2Filter.frequency.value = 200;
    this._co2Filter.Q.value = 3;
    this._co2Gain = ctx.createGain();
    this._co2Gain.gain.value = 0;

    this._co2Noise.connect(this._co2Filter);
    this._co2Filter.connect(this._co2Gain);
    this._co2Gain.connect(this._masterGain);
    this._co2Noise.start();

    // === ICE TEXTURE: high-freq noise that diminishes with ice loss ===
    this._iceNoise = this._createWhiteNoise(ctx);
    this._iceFilter = ctx.createBiquadFilter();
    this._iceFilter.type = 'highpass';
    this._iceFilter.frequency.value = 3000;
    this._iceFilter.Q.value = 2;
    this._iceGain = ctx.createGain();
    this._iceGain.gain.value = 0.1;

    this._iceNoise.connect(this._iceFilter);
    this._iceFilter.connect(this._iceGain);
    this._iceGain.connect(this._masterGain);
    this._iceNoise.start();

    // === REVERB ===
    this._reverbSend = ctx.createGain();
    this._reverbSend.gain.value = 0.2;
    this._masterGain.connect(this._reverbSend);
    if (this._app.audioEngine._convolver) {
      this._reverbSend.connect(this._app.audioEngine._convolver);
    }

    // Fade in
    const now = ctx.currentTime;
    this._masterGain.gain.setValueAtTime(0, now);
    this._masterGain.gain.linearRampToValueAtTime(0.8, now + 3);
    this._isAudioSetup = true;
  }

  _createPinkNoise(ctx) {
    const sr = ctx.sampleRate, len = sr * 3;
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0=0.99886*b0+w*0.0555179; b1=0.99332*b1+w*0.0750759;
      b2=0.96900*b2+w*0.1538520; b3=0.86650*b3+w*0.3104856;
      b4=0.55000*b4+w*0.5329522; b5=-0.7616*b5-w*0.0168980;
      d[i]=(b0+b1+b2+b3+b4+b5+b6+w*0.5362)*0.11; b6=w*0.115926;
    }
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; return s;
  }

  _createWhiteNoise(ctx) {
    const sr = ctx.sampleRate, len = sr * 2;
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; return s;
  }

  _interpolate(dataArray, year) {
    if (!dataArray || dataArray.length === 0) return 0;
    if (year <= dataArray[0].year) return dataArray[0].value;
    if (year >= dataArray[dataArray.length - 1].year) return dataArray[dataArray.length - 1].value;
    for (let i = 0; i < dataArray.length - 1; i++) {
      if (dataArray[i].year <= year && dataArray[i + 1].year >= year) {
        const t = (year - dataArray[i].year) / (dataArray[i + 1].year - dataArray[i].year);
        return dataArray[i].value + (dataArray[i + 1].value - dataArray[i].value) * t;
      }
    }
    return dataArray[dataArray.length - 1].value;
  }

  update(elapsed, delta) {
    if (!this._isAudioSetup || !this._climateData) return;

    const ctx = this._app.audioEngine.context;
    const now = ctx.currentTime;

    // Pause/resume
    if (this._paused) {
      if (!this._pauseFading) {
        this._pauseFading = true;
        this._masterGain.gain.cancelScheduledValues(now);
        this._masterGain.gain.setValueAtTime(this._masterGain.gain.value, now);
        this._masterGain.gain.linearRampToValueAtTime(0, now + 1.5);
      }
      return;
    } else if (this._pauseFading) {
      this._pauseFading = false;
      this._masterGain.gain.cancelScheduledValues(now);
      this._masterGain.gain.setValueAtTime(this._masterGain.gain.value, now);
      this._masterGain.gain.linearRampToValueAtTime(0.8, now + 1.0);
    }

    // Advance time
    this._elapsed += delta;

    // === EXTENDED ENDING: Earth's memory frequency ===
    // Phase 1 (0-8s): fade out the mode's drone + noise
    // Phase 2 (4-16s): fade in the "Earth memory" tones (62.64 and 125.28 Hz)
    // Phase 3 (16-24s): the two tones alone, contemplative
    // Phase 4 (24-30s): fade out to silence
    if (this._elapsed >= this._duration) {
      const endElapsed = this._elapsed - this._duration;

      if (!this._ended) {
        this._ended = true;
        console.log('[DataSonificationMode] Entering Earth memory coda');

        // Create the "memory" oscillator at 62.64 Hz (Schumann × 8)
        // 7.83 Hz is the Earth's electromagnetic resonance frequency
        // Transposed 3 octaves up to be audible: 7.83 × 8 = 62.64 Hz (≈ B1)
        const schumannAudible = 7.83 * 8; // 62.64 Hz
        this._memoryOsc = ctx.createOscillator();
        this._memoryOsc.type = 'sine';
        this._memoryOsc.frequency.value = schumannAudible;
        this._memoryGain = ctx.createGain();
        this._memoryGain.gain.value = 0;
        this._memoryOsc.connect(this._memoryGain);
        this._memoryGain.connect(this._app.audioEngine._masterGain);

        // Second harmonic (Schumann × 16 = 125.28 Hz)
        this._memoryOsc2 = ctx.createOscillator();
        this._memoryOsc2.type = 'sine';
        this._memoryOsc2.frequency.value = schumannAudible * 2;
        this._memoryGain2 = ctx.createGain();
        this._memoryGain2.gain.value = 0;
        this._memoryOsc2.connect(this._memoryGain2);
        this._memoryGain2.connect(this._app.audioEngine._masterGain);

        // Slow LFO vibrato on memory oscillator (Schumann fundamental / 200)
        this._memoryLFO = ctx.createOscillator();
        this._memoryLFO.frequency.value = 7.83 / 200; // 0.03915 Hz
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 0.8; // ±0.8 Hz vibrato
        this._memoryLFO.connect(lfoGain);
        lfoGain.connect(this._memoryOsc.frequency);
        this._memoryLFO.start();

        this._memoryOsc.start();
        this._memoryOsc2.start();

        // Phase 1: fade out current sounds (8 seconds)
        this._masterGain.gain.cancelScheduledValues(now);
        this._masterGain.gain.setValueAtTime(this._masterGain.gain.value, now);
        this._masterGain.gain.linearRampToValueAtTime(0, now + 8);

        // CO2 noise and ice texture fade out
        this._co2Gain.gain.cancelScheduledValues(now);
        this._co2Gain.gain.setValueAtTime(this._co2Gain.gain.value, now);
        this._co2Gain.gain.linearRampToValueAtTime(0, now + 6);
        this._iceGain.gain.cancelScheduledValues(now);
        this._iceGain.gain.setValueAtTime(this._iceGain.gain.value, now);
        this._iceGain.gain.linearRampToValueAtTime(0, now + 5);

        // Phase 2: fade in the memory tones (start at 4s, peak at 16s)
        this._memoryGain.gain.setValueAtTime(0, now + 4);
        this._memoryGain.gain.linearRampToValueAtTime(0.25, now + 16);
        this._memoryGain2.gain.setValueAtTime(0, now + 6);
        this._memoryGain2.gain.linearRampToValueAtTime(0.1, now + 16);

        // Phase 4: fade out memory (24-30s)
        this._memoryGain.gain.linearRampToValueAtTime(0.25, now + 24);
        this._memoryGain.gain.linearRampToValueAtTime(0, now + 30);
        this._memoryGain2.gain.linearRampToValueAtTime(0.1, now + 24);
        this._memoryGain2.gain.linearRampToValueAtTime(0, now + 30);

        // Reverb swells during memory phase
        this._reverbSend.gain.cancelScheduledValues(now);
        this._reverbSend.gain.setValueAtTime(this._reverbSend.gain.value, now);
        this._reverbSend.gain.linearRampToValueAtTime(0.7, now + 12);
        this._reverbSend.gain.linearRampToValueAtTime(0, now + 28);

        // Show credits after total coda duration
        this._codaTimer = setTimeout(() => this._app._handleCompletion(), 32000);
      }

      // Update display during coda
      if (this._overlay) {
        // The last year shown stays on screen and fades
        const codaFade = Math.max(0, 1 - endElapsed / 10);
        this._overlay.style.opacity = String(codaFade);

        // Show frequency comparison label during memory phase
        if (endElapsed > 5 && endElapsed < 25 && !this._memoryLabel) {
          this._memoryLabel = document.createElement('div');
          this._memoryLabel.style.cssText = `
            position: fixed; bottom: 50%; left: 50%; transform: translate(-50%, 50%);
            z-index: 56; text-align: center; pointer-events: none;
            font-family: var(--font-display, serif); font-style: italic;
            opacity: 0; transition: opacity 4s ease;
          `;
          this._memoryLabel.innerHTML = `
            <div style="font-size: 1.4rem; color: rgba(168,197,214,0.4); margin-bottom: 8px;">7,83 Hz</div>
            <div style="font-size: 0.85rem; color: rgba(168,197,214,0.25); margin-bottom: 4px;">Risonanza di Schumann</div>
            <div style="font-size: 0.7rem; color: rgba(168,197,214,0.18);">La frequenza elettromagnetica naturale della Terra</div>
          `;
          document.body.appendChild(this._memoryLabel);
          requestAnimationFrame(() => { this._memoryLabel.style.opacity = '1'; });

          // Fade out the label
          setTimeout(() => {
            if (this._memoryLabel) this._memoryLabel.style.opacity = '0';
          }, 15000);
        }
      }

      return;
    }

    // Current year
    const progress = this._elapsed / this._duration;
    const year = this._yearStart + (this._yearEnd - this._yearStart) * progress;
    this._currentYear = year;

    // === Read climate data ===
    const temp = this._interpolate(this._climateData.temperature?.yearly, year);
    const co2 = this._interpolate(this._climateData.co2?.yearly, year);
    const ice = this._interpolate(this._climateData.seaIce?.september_mean, year);
    const seaLevel = this._interpolate(this._climateData.seaLevel?.yearly, year);

    this._currentTemp = temp;
    this._currentCO2 = co2;
    this._currentIce = ice;
    this._currentSea = seaLevel;

    // === MAPPING: Temperature → Drone frequency ===
    const tempNorm = Math.max(0, Math.min(1, (temp - (-0.17)) / (1.48 - (-0.17))));
    const droneFreq = 55 + tempNorm * (220 - 55);

    // Smooth ramp target (50ms ahead to avoid clicks on all browsers)
    const rampEnd = now + 0.05;

    for (const d of this._droneOscs) {
      d.osc.frequency.linearRampToValueAtTime(droneFreq * d.ratio, rampEnd);
      d.lfoGain.gain.linearRampToValueAtTime(droneFreq * d.ratio * 0.003, rampEnd);
    }

    // Temperature → Filter cutoff (cold=dark, warm=bright)
    const filterCutoff = 300 * Math.pow(4000 / 300, tempNorm);
    this._droneFilter.frequency.linearRampToValueAtTime(filterCutoff, rampEnd);

    // === MAPPING: CO2 → Noise bandwidth + volume ===
    const co2Norm = Math.max(0, Math.min(1, (co2 - 315) / (427 - 315)));
    this._co2Filter.frequency.linearRampToValueAtTime(200 + co2Norm * 2000, rampEnd);
    this._co2Filter.Q.linearRampToValueAtTime(3 - co2Norm * 2, rampEnd);
    this._co2Gain.gain.linearRampToValueAtTime(co2Norm * 0.12, rampEnd);

    // CO2 also adds harmonics to drone (activate 3rd and 5th)
    if (this._droneGains.length >= 4) {
      this._droneGains[2].gain.linearRampToValueAtTime(0.02 + co2Norm * 0.1, rampEnd);
      this._droneGains[3].gain.linearRampToValueAtTime(co2Norm * 0.06, rampEnd);
    }

    // === MAPPING: Ice → High-freq crackling texture ===
    const iceNorm = Math.max(0, Math.min(1, (ice - 3.0) / (7.05 - 3.0)));
    this._iceGain.gain.linearRampToValueAtTime(iceNorm * 0.08, rampEnd);
    this._iceFilter.frequency.linearRampToValueAtTime(2000 + iceNorm * 4000, rampEnd);

    // === MAPPING: Sea level → Reverb depth ===
    const seaNorm = Math.max(0, Math.min(1, seaLevel / 110));
    this._reverbSend.gain.linearRampToValueAtTime(0.15 + seaNorm * 0.5, rampEnd);

    // === Image cycling: change backdrop every ~48 seconds ===
    this._imageTimer += delta;
    if (this._imageTimer > 48) {
      this._imageTimer = 0;
      this._imageIndex = (this._imageIndex + 1) % this._imageSets.length;
      this._app.satelliteLayer.switchToSet(this._imageSets[this._imageIndex]);
      this._app._animateDissolve();
    }

    // === Update UI ===
    this._updateDisplay(year, temp, co2, ice, seaLevel, progress);

    // Keep visuals minimal
    this._app.shaderProcessor.mainUniforms.uDisplacementIntensity.value = 0.03;
    this._app.shaderProcessor.mainUniforms.uColorShiftIntensity.value = tempNorm * 0.3;
  }

  _buildUI() {
    this._overlay = document.createElement('div');
    this._overlay.style.cssText = `
      position: fixed; bottom: 20px; left: 20px; z-index: 55; pointer-events: none;
      padding: 20px 24px; font-family: var(--font-data, monospace);
      background: rgba(0, 0, 0, 0.85); border-radius: 4px;
      max-width: 480px;
    `;
    this._overlay.innerHTML = `
      <div style="margin-bottom: 20px;">
        <div class="ds-year" style="font-size: 3rem; color: rgba(255,255,255,0.7); font-weight: 300; letter-spacing: 0.1em;">1950</div>
      </div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px 40px; max-width: 500px;">
        <div>
          <div style="font-size: 0.65rem; color: rgba(255,255,255,0.4); text-transform: uppercase; letter-spacing: 0.1em;">Temperatura</div>
          <div class="ds-temp" style="font-size: 1.3rem; color: rgba(255,255,255,0.85);">-0.01°C</div>
          <div class="ds-temp-bar" style="height: 3px; background: rgba(255,255,255,0.2); margin-top: 4px; border-radius: 2px;">
            <div style="height: 100%; width: 0%; background: rgba(212,101,74,0.7); border-radius: 2px; transition: width 300ms;"></div>
          </div>
        </div>
        <div>
          <div style="font-size: 0.65rem; color: rgba(255,255,255,0.4); text-transform: uppercase; letter-spacing: 0.1em;">CO₂</div>
          <div class="ds-co2" style="font-size: 1.3rem; color: rgba(255,255,255,0.85);">315 ppm</div>
          <div class="ds-co2-bar" style="height: 3px; background: rgba(255,255,255,0.2); margin-top: 4px; border-radius: 2px;">
            <div style="height: 100%; width: 0%; background: rgba(255,255,255,0.7); border-radius: 2px; transition: width 300ms;"></div>
          </div>
        </div>
        <div>
          <div style="font-size: 0.65rem; color: rgba(255,255,255,0.4); text-transform: uppercase; letter-spacing: 0.1em;">Ghiacci artici</div>
          <div class="ds-ice" style="font-size: 1.3rem; color: rgba(255,255,255,0.85);">7.0M km²</div>
          <div class="ds-ice-bar" style="height: 3px; background: rgba(255,255,255,0.2); margin-top: 4px; border-radius: 2px;">
            <div style="height: 100%; width: 100%; background: rgba(255,255,255,0.7); border-radius: 2px; transition: width 300ms;"></div>
          </div>
        </div>
        <div>
          <div style="font-size: 0.65rem; color: rgba(255,255,255,0.4); text-transform: uppercase; letter-spacing: 0.1em;">Livello mare</div>
          <div class="ds-sea" style="font-size: 1.3rem; color: rgba(255,255,255,0.85);">+0 mm</div>
          <div class="ds-sea-bar" style="height: 3px; background: rgba(255,255,255,0.2); margin-top: 4px; border-radius: 2px;">
            <div style="height: 100%; width: 0%; background: rgba(255,255,255,0.6); border-radius: 2px; transition: width 300ms;"></div>
          </div>
        </div>
      </div>
      <div style="margin-top: 20px;">
        <div class="ds-progress" style="height: 2px; background: rgba(255,255,255,0.1); border-radius: 1px;">
          <div style="height: 100%; width: 0%; background: rgba(255,255,255,0.4); border-radius: 1px; transition: width 200ms;"></div>
        </div>
      </div>
    `;
    document.body.appendChild(this._overlay);

    this._backBtn = document.createElement('button');
    this._backBtn.textContent = '✕';
    this._backBtn.style.cssText = `
      position: fixed; top: 16px; left: 16px; z-index: 60;
      background: none; border: none; color: rgba(168,197,214,0.25);
      font-size: 1.4rem; cursor: pointer; padding: 8px;
      transition: color 300ms ease;
    `;
    this._backBtn.addEventListener('mouseenter', () => { this._backBtn.style.color = 'rgba(168,197,214,0.7)'; });
    this._backBtn.addEventListener('mouseleave', () => { this._backBtn.style.color = 'rgba(168,197,214,0.25)'; });
    this._backBtn.addEventListener('click', () => this._app.showReturnConfirmation());
    document.body.appendChild(this._backBtn);
  }

  _updateDisplay(year, temp, co2, ice, seaLevel, progress) {
    if (!this._overlay) return;
    const el = this._overlay;

    el.querySelector('.ds-year').textContent = Math.floor(year);

    const sign = temp >= 0 ? '+' : '';
    el.querySelector('.ds-temp').textContent = `${sign}${temp.toFixed(2)}°C`;
    el.querySelector('.ds-co2').textContent = `${co2.toFixed(0)} ppm`;
    el.querySelector('.ds-ice').textContent = `${ice.toFixed(1)}M km²`;
    el.querySelector('.ds-sea').textContent = `${seaLevel >= 0 ? '+' : ''}${seaLevel.toFixed(0)} mm`;

    // Progress bars
    const tempNorm = Math.max(0, Math.min(1, (temp - (-0.17)) / (1.48 - (-0.17))));
    const co2Norm = Math.max(0, Math.min(1, (co2 - 315) / (427 - 315)));
    const iceNorm = Math.max(0, Math.min(1, (ice - 3.0) / (7.05 - 3.0)));
    const seaNorm = Math.max(0, Math.min(1, seaLevel / 110));

    el.querySelector('.ds-temp-bar div').style.width = `${tempNorm * 100}%`;
    el.querySelector('.ds-co2-bar div').style.width = `${co2Norm * 100}%`;
    el.querySelector('.ds-ice-bar div').style.width = `${iceNorm * 100}%`;
    el.querySelector('.ds-sea-bar div').style.width = `${seaNorm * 100}%`;
    el.querySelector('.ds-progress div').style.width = `${progress * 100}%`;

    // Year color: cold blue → warm red
    const yearColor = tempNorm > 0.5
      ? `rgba(212, ${Math.floor(101 + (1-tempNorm)*100)}, 74, 0.6)`
      : `rgba(168, 197, 214, 0.6)`;
    el.querySelector('.ds-year').style.color = yearColor;
  }

  _setupKeyboard() {
    this._keyHandler = (e) => {
      switch (e.key) {
        case 'Escape': case 'm': case 'M':
          this._app.showReturnConfirmation(); break;
        case ' ':
          e.preventDefault();
          // La coda arriva in fondo da sola: una ripresa riaprirebbe gli strati già spenti
          if (!this._ended) this._paused = !this._paused;
          break;
      }
    };
    window.addEventListener('keydown', this._keyHandler);
  }

  dispose() {
    clearTimeout(this._codaTimer);
    if (this._keyHandler) window.removeEventListener('keydown', this._keyHandler);
    for (const d of this._droneOscs) {
      try { d.osc.stop(); d.osc.disconnect(); d.lfo.stop(); d.lfo.disconnect(); d.lfoGain.disconnect(); } catch(e) {}
    }
    try { this._co2Noise?.stop(); this._co2Noise?.disconnect(); } catch(e) {}
    try { this._iceNoise?.stop(); this._iceNoise?.disconnect(); } catch(e) {}
    try { this._schumannLFO?.stop(); this._schumannLFO?.disconnect(); } catch(e) {}
    if (this._schumannFilterMod) this._schumannFilterMod.disconnect();
    try { this._memoryOsc?.stop(); this._memoryOsc?.disconnect(); } catch(e) {}
    try { this._memoryOsc2?.stop(); this._memoryOsc2?.disconnect(); } catch(e) {}
    try { this._memoryLFO?.stop(); this._memoryLFO?.disconnect(); } catch(e) {}
    for (const n of [this._droneFilter, this._co2Filter, this._co2Gain, this._iceFilter, this._iceGain, this._reverbSend, this._masterGain, this._memoryGain, this._memoryGain2]) {
      if (n) n.disconnect();
    }
    for (const g of this._droneGains) g.disconnect();
    if (this._overlay) this._overlay.remove();
    if (this._backBtn) this._backBtn.remove();
    if (this._memoryLabel) this._memoryLabel.remove();
  }
}
