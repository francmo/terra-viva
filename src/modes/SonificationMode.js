/**
 * Sonification Mode, image pre-analysis drives hybrid audio synthesis.
 *
 * PIPELINE:
 * 1. Image loads → ImageAnalyzer pre-computes 512 columns of data
 *    (brightness, edges, terrain type, texture, color)
 * 2. Playhead sweeps left to right reading pre-computed data
 * 3. Audio engine maps data to two synthesis layers + effects
 *
 * SUBTRACTIVE (pink noise → 8 bandpass filters):
 *   Base texture driven by brightness + terrain type.
 *   Each terrain type has a sonic character:
 *     Water:      deep filtered rumble, long reverb
 *     Ice:        bright shimmering hiss, high resonance
 *     Vegetation: mid-frequency organic texture
 *     Urban:      harsh multi-band, short delay
 *     Cloud:      very soft, diffuse, max reverb
 *
 * ADDITIVE (12 sine oscillators):
 *   Activated ONLY at edges, lines, points.
 *   Silent in uniform areas.
 *
 * EFFECTS: tremolo, delay, reverb, all driven by contrast and terrain.
 */

import { ImageAnalyzer } from '../visual/ImageAnalyzer.js';
import { ClimateHUD } from '../ui/ClimateHUD.js';

export class SonificationMode {
  constructor(app) {
    this._app = app;
    this._eventBus = app.eventBus;

    // Playhead
    this._playheadX = 0;
    this._sweepDuration = 30;
    this._paused = false;

    // Image analysis
    this._analyzer = new ImageAnalyzer();

    // Audio nodes (created in _setupAudio)
    this._masterGain = null;
    this._isAudioSetup = false;
    this._noiseSource = null;
    this._noiseFilters = [];
    this._noiseGains = [];
    this._noisePanners = [];
    this._numNoiseBands = 16;
    this._noiseBaseFreqs = [40, 65, 95, 130, 180, 250, 360, 500, 720, 1000, 1400, 2000, 2800, 4000, 5600, 7500];
    this._sineOscs = [];
    this._sineGains = [];
    this._sinePanners = [];
    this._numSineBands = 32;
    this._tremoloLFO = null;
    this._tremoloDepth = null;
    this._delay = null;
    this._delaySend = null;
    this._delayFeedback = null;
    this._delayFilter = null;
    this._reverbSend = null;

    // Image cycling
    this._imageSets = ['ice', 'forests', 'oceans', 'cities', 'atmosphere'];
    this._currentSetIndex = 0;
    this._dissolveStarted = false;

    // Smoothing
    this._contrastAccum = 0;

    // UI
    this._playheadLine = null;
    this._playheadGlow = null;
    this._setLabel = null;
    this._terrainLabel = null;
    this._backBtn = null;
    this._keyHandler = null;
  }

  async init() {
    const app = this._app;
    app.timeline.pause();

    if (app.granularSynth) app.granularSynth.setVolume(0, 0.5);
    if (app.resonantDrones) app.resonantDrones.setVolume(0.04, 1);

    this._setupAudio();

    // Load and analyze first image
    app.satelliteLayer.switchToSet(this._imageSets[0], 0);
    setTimeout(() => {
      app.satelliteLayer.completeTransition();
      this._analyzeCurrentImage();
    }, 300);

    this._buildUI();
    this._climateHud = new ClimateHUD();
    this._setupKeyboard();
    // Safari su iPhone non ha lo schermo intero per le pagine
    document.documentElement.requestFullscreen?.()?.catch(() => {});
  }

  // ─── Audio ──────────────────────────────────────────────

  _setupAudio() {
    const ctx = this._app.audioEngine.context;

    this._masterGain = ctx.createGain();
    this._masterGain.gain.value = 0;
    this._masterGain.connect(this._app.audioEngine._masterGain);

    this._setupEffects(ctx);
    this._setupNoise(ctx);
    this._setupSines(ctx);

    const now = ctx.currentTime;
    this._masterGain.gain.setValueAtTime(0, now);
    this._masterGain.gain.linearRampToValueAtTime(0.7, now + 2);
    this._isAudioSetup = true;
  }

  _setupEffects(ctx) {
    this._tremoloLFO = ctx.createOscillator();
    this._tremoloLFO.type = 'sine';
    this._tremoloLFO.frequency.value = 0;
    this._tremoloDepth = ctx.createGain();
    this._tremoloDepth.gain.value = 0;
    this._tremoloLFO.connect(this._tremoloDepth);
    this._tremoloDepth.connect(this._masterGain.gain);
    this._tremoloLFO.start();

    this._delay = ctx.createDelay(1.0);
    this._delay.delayTime.value = 0.3;
    this._delayFeedback = ctx.createGain();
    this._delayFeedback.gain.value = 0.25;
    this._delaySend = ctx.createGain();
    this._delaySend.gain.value = 0;
    this._delayFilter = ctx.createBiquadFilter();
    this._delayFilter.type = 'lowpass';
    this._delayFilter.frequency.value = 2500;

    this._masterGain.connect(this._delaySend);
    this._delaySend.connect(this._delay);
    this._delay.connect(this._delayFilter);
    this._delayFilter.connect(this._delayFeedback);
    this._delayFeedback.connect(this._delay);
    this._delayFilter.connect(this._app.audioEngine._masterGain);

    this._reverbSend = ctx.createGain();
    this._reverbSend.gain.value = 0.25;
    this._masterGain.connect(this._reverbSend);
    if (this._app.audioEngine._convolver) {
      this._reverbSend.connect(this._app.audioEngine._convolver);
    }
  }

  _setupNoise(ctx) {
    // Pink noise buffer (3s loop)
    const sr = ctx.sampleRate;
    const len = sr * 3;
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886*b0 + w*0.0555179;
      b1 = 0.99332*b1 + w*0.0750759;
      b2 = 0.96900*b2 + w*0.1538520;
      b3 = 0.86650*b3 + w*0.3104856;
      b4 = 0.55000*b4 + w*0.5329522;
      b5 = -0.7616*b5 - w*0.0168980;
      d[i] = (b0+b1+b2+b3+b4+b5+b6+w*0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    this._noiseSource = ctx.createBufferSource();
    this._noiseSource.buffer = buf;
    this._noiseSource.loop = true;

    for (let i = 0; i < this._numNoiseBands; i++) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = this._noiseBaseFreqs[i];
      filter.Q.value = 2.0;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const panner = ctx.createStereoPanner();
      panner.pan.value = 0;

      this._noiseSource.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(this._masterGain);

      this._noiseFilters.push(filter);
      this._noiseGains.push(gain);
      this._noisePanners.push(panner);
    }
    this._noiseSource.start();
  }

  _setupSines(ctx) {
    for (let i = 0; i < this._numSineBands; i++) {
      const t = i / (this._numSineBands - 1);
      const freq = 3000 * Math.pow(100 / 3000, t);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const panner = ctx.createStereoPanner();
      panner.pan.value = 0;
      osc.connect(gain);
      gain.connect(panner);
      panner.connect(this._masterGain);
      osc.start();
      this._sineOscs.push(osc);
      this._sineGains.push(gain);
      this._sinePanners.push(panner);
    }
  }

  // ─── Image ──────────────────────────────────────────────

  /**
   * A dissolvenza in corso legge l'immagine che sta entrando, altrimenti quella
   * a schermo. Con il passaggio di 30 s la dissolvenza (10 s dall'80%) finisce
   * dopo il ritorno della playhead a sinistra.
   */
  _analyzeCurrentImage() {
    const texture = this._app.satelliteLayer.getNextTexture();
    if (texture?.image) {
      this._analyzer.analyze(texture.image);
      console.log('[SonificationMode] Image analyzed:', this._analyzer.ready);
    }
  }

  _startDissolve() {
    const app = this._app;
    app.satelliteLayer.switchToSet(this._imageSets[this._currentSetIndex]);
    app._animateDissolve();
    this._dissolveStarted = true;

    // Pre-analyze the NEXT texture immediately (don't wait for dissolve to finish)
    const nextTexture = app.satelliteLayer.getNextTexture();
    if (nextTexture?.image) {
      this._analyzer.analyze(nextTexture.image);
      console.log('[SonificationMode] Pre-analyzed next image');
    }

    const onComplete = () => {
      this._dissolveStarted = false;
      this._eventBus.off('satellite:transitionComplete', onComplete);
    };
    this._eventBus.on('satellite:transitionComplete', onComplete);
  }

  // ─── Terrain → audio character mapping ──────────────────

  /**
   * Each terrain type defines a sonic profile:
   * - noiseShape: gain multiplier per noise band [8 values]
   * - noiseQ: filter resonance
   * - reverbAmount: how much reverb
   * - delayAmount: how much delay
   * - brightness: overall noise brightness
   */
  static TERRAIN_PROFILES = {
    water: {
      // 16 bands: deep rumble, sub-bass dominant, highs absent
      noiseShape: [0.9, 0.8, 0.7, 0.5, 0.35, 0.2, 0.12, 0.06, 0.03, 0.02, 0.01, 0.0, 0.0, 0.0, 0.0, 0.0],
      noiseQ: 3, reverbAmount: 0.55, delayAmount: 0.05, label: 'acqua'
    },
    ice: {
      // 16 bands: bright shimmer, high frequencies sparkle, lows minimal
      noiseShape: [0.02, 0.03, 0.05, 0.08, 0.12, 0.18, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.8, 0.7, 0.5, 0.3],
      noiseQ: 7, reverbAmount: 0.45, delayAmount: 0.1, label: 'ghiaccio'
    },
    vegetation: {
      // 16 bands: organic mid-range, like wind through leaves
      noiseShape: [0.1, 0.15, 0.25, 0.4, 0.55, 0.65, 0.6, 0.45, 0.3, 0.2, 0.12, 0.08, 0.05, 0.03, 0.02, 0.01],
      noiseQ: 2.5, reverbAmount: 0.2, delayAmount: 0.15, label: 'vegetazione'
    },
    urban: {
      // 16 bands: complex, multi-frequency, harsh presence
      noiseShape: [0.25, 0.3, 0.35, 0.4, 0.5, 0.55, 0.6, 0.55, 0.5, 0.55, 0.5, 0.45, 0.4, 0.35, 0.25, 0.15],
      noiseQ: 5, reverbAmount: 0.12, delayAmount: 0.35, label: 'urbano'
    },
    cloud: {
      // 16 bands: extremely soft, diffuse, barely there
      noiseShape: [0.01, 0.02, 0.04, 0.06, 0.1, 0.12, 0.1, 0.08, 0.06, 0.04, 0.03, 0.02, 0.01, 0.01, 0.0, 0.0],
      noiseQ: 0.8, reverbAmount: 0.75, delayAmount: 0.0, label: 'nuvole'
    },
  };

  /**
   * Blend terrain profiles based on terrain percentages.
   */
  _getTerrainProfile(terrain) {
    const profiles = SonificationMode.TERRAIN_PROFILES;
    const blend = {
      noiseShape: new Float32Array(16),
      noiseQ: 0, reverbAmount: 0, delayAmount: 0, label: '',
    };

    let maxWeight = 0;
    let dominantType = 'water';

    for (const [type, weight] of Object.entries(terrain)) {
      if (weight <= 0) continue;
      const profile = profiles[type];
      if (!profile) continue;

      if (weight > maxWeight) { maxWeight = weight; dominantType = type; }

      for (let i = 0; i < 16; i++) {
        blend.noiseShape[i] += profile.noiseShape[i] * weight;
      }
      blend.noiseQ += profile.noiseQ * weight;
      blend.reverbAmount += profile.reverbAmount * weight;
      blend.delayAmount += profile.delayAmount * weight;
    }
    blend.label = profiles[dominantType]?.label || '';
    return blend;
  }

  // ─── Main update ────────────────────────────────────────

  update(elapsed, delta) {
    // Always advance playhead and UI even if audio isn't ready yet
    const ctx = this._app.audioEngine?.context;
    const now = ctx?.currentTime || 0;
    const audioReady = this._isAudioSetup && ctx;

    // Pause/resume: smooth ramp (triggered once, not per-frame)
    if (this._paused) {
      if (!this._pauseFading && audioReady) {
        this._pauseFading = true;
        this._masterGain.gain.cancelScheduledValues(now);
        this._masterGain.gain.setValueAtTime(this._masterGain.gain.value, now);
        this._masterGain.gain.linearRampToValueAtTime(0, now + 1.5);
        const appMaster = this._app.audioEngine._masterGain;
        appMaster.gain.cancelScheduledValues(now);
        appMaster.gain.setValueAtTime(appMaster.gain.value, now);
        appMaster.gain.linearRampToValueAtTime(0, now + 1.5);
      }
      return;
    } else if (this._pauseFading && audioReady) {
      this._pauseFading = false;
      this._masterGain.gain.cancelScheduledValues(now);
      this._masterGain.gain.setValueAtTime(this._masterGain.gain.value, now);
      this._masterGain.gain.linearRampToValueAtTime(0.7, now + 1.0);
      const appMaster = this._app.audioEngine._masterGain;
      appMaster.gain.cancelScheduledValues(now);
      appMaster.gain.setValueAtTime(appMaster.gain.value, now);
      appMaster.gain.linearRampToValueAtTime(1.0, now + 1.0);
    }

    // Advance playhead
    this._playheadX += delta / this._sweepDuration;

    if (this._playheadX >= 0.80 && !this._dissolveStarted) {
      this._currentSetIndex = (this._currentSetIndex + 1) % this._imageSets.length;
      this._startDissolve();
    }
    if (this._playheadX >= 1.0) {
      this._playheadX = 0;
      this._dissolveStarted = false;
      this._analyzeCurrentImage();
    }

    // Get pre-analyzed data
    const col = this._analyzer.getColumn(this._playheadX);
    if (!col) return;

    // Fade envelope
    let fade = 1.0;
    if (this._playheadX < 0.05) fade = this._playheadX / 0.05;
    else if (this._playheadX >= 0.80) fade = Math.max(0, 1.0 - (this._playheadX - 0.80) / 0.20);

    // Contrast accumulation
    this._contrastAccum += (col.edgeTotal - this._contrastAccum) * 0.08;

    // Skip audio processing if not ready
    if (!audioReady) {
      this._updateUI(col, fade);
      return;
    }

    // === TERRAIN-DRIVEN NOISE LAYER ===
    const profile = this._getTerrainProfile(col.terrain);

    for (let i = 0; i < this._numNoiseBands; i++) {
      // Amplitude: terrain shape × brightness × fade
      const bandIdx = Math.floor(i * 32 / this._numNoiseBands);
      const bright = col.brightness[Math.min(bandIdx, 31)];
      const amp = profile.noiseShape[i] * bright * 0.35 * fade;

      const cur = this._noiseGains[i].gain.value;
      this._noiseGains[i].gain.setValueAtTime(cur + (amp - cur) * 0.1, now);

      // Q from terrain + edge contrast
      const q = profile.noiseQ + col.edgeMap[Math.min(bandIdx, 31)] * 5;
      this._noiseFilters[i].Q.setValueAtTime(Math.min(15, q), now);

      // Pan from hue
      this._noisePanners[i].pan.setValueAtTime(
        Math.sin(col.dominantHue * Math.PI * 2) * 0.6, now
      );
    }

    // === ADDITIVE LAYER: only at edges ===
    for (let i = 0; i < this._numSineBands; i++) {
      const bandIdx = Math.floor(i * 32 / this._numSineBands);
      const edge = col.edgeMap[Math.min(bandIdx, 31)];
      const bright = col.brightness[Math.min(bandIdx, 31)];

      // Only sound where edges exist
      const sineAmp = edge > 0.12 ? edge * bright * 0.15 * fade : 0;

      const cur = this._sineGains[i].gain.value;
      this._sineGains[i].gain.setValueAtTime(cur + (sineAmp - cur) * 0.08, now);
    }

    // === EFFECTS from terrain and contrast ===

    // Tremolo: high edge density
    const tremRate = 3 + this._contrastAccum * 15;
    const tremDepth = Math.min(0.25, this._contrastAccum * 1.2) * fade;
    this._tremoloLFO.frequency.setValueAtTime(Math.min(8, tremRate), now);
    this._tremoloDepth.gain.setValueAtTime(tremDepth, now);

    // Delay: from terrain profile + contrast
    const delayAmt = (profile.delayAmount + col.edgeTotal * 0.3) * fade;
    const curDelay = this._delaySend.gain.value;
    this._delaySend.gain.setValueAtTime(curDelay + (Math.min(0.4, delayAmt) - curDelay) * 0.04, now);

    // Reverb: from terrain profile
    const revAmt = profile.reverbAmount * fade;
    const curRev = this._reverbSend.gain.value;
    this._reverbSend.gain.setValueAtTime(curRev + (revAmt - curRev) * 0.03, now);

    this._updateUI(col, fade, profile);
  }

  _updateUI(col, fade, profile) {
    if (this._playheadLine) {
      const px = this._playheadX * window.innerWidth;
      this._playheadLine.style.left = `${px}px`;
      if (this._playheadGlow) this._playheadGlow.style.left = `${px}px`;
      const intensity = col ? (0.3 + col.textureComplexity * 0.4 + col.edgeTotal * 0.3) : 0.3;
      this._playheadLine.style.background = `rgba(168, 197, 214, ${intensity})`;
    }

    const setNames = { ice: 'Ghiacci', forests: 'Foreste', oceans: 'Oceani', cities: 'Città', atmosphere: 'Atmosfera' };
    if (this._setLabel) this._setLabel.textContent = setNames[this._imageSets[this._currentSetIndex]] || '';
    if (this._terrainLabel && profile) this._terrainLabel.textContent = profile.label;

    // Climate HUD
    if (this._climateHud) {
      const setName = setNames[this._imageSets[this._currentSetIndex]] || '';
      const terrainLabel = profile?.label || '';
      this._climateHud.setCustomHTML(
        `<div style="font-size: 0.6rem; color: rgba(255,255,255,0.4); text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 4px;">Sonificazione</div>` +
        `<div style="font-size: 1rem; color: rgba(255,255,255,0.7); margin-bottom: 4px;">${setName}</div>` +
        (terrainLabel ? `<div style="font-size: 0.7rem; color: rgba(255,255,255,0.5);">${terrainLabel}</div>` : '')
      );
    }

    this._app.shaderProcessor.mainUniforms.uDisplacementIntensity.value = 0.02;
    this._app.shaderProcessor.mainUniforms.uColorShiftIntensity.value = 0.0;
  }

  // ─── UI ─────────────────────────────────────────────────

  _buildUI() {
    this._playheadLine = document.createElement('div');
    this._playheadLine.style.cssText = `
      position: fixed; top: 0; bottom: 0; width: 2px; z-index: 55;
      background: rgba(168, 197, 214, 0.5);
      box-shadow: 0 0 8px rgba(74, 158, 173, 0.4), 0 0 20px rgba(74, 158, 173, 0.2);
      pointer-events: none;
    `;
    document.body.appendChild(this._playheadLine);

    this._playheadGlow = document.createElement('div');
    this._playheadGlow.style.cssText = `
      position: fixed; top: 0; bottom: 0; width: 40px; z-index: 54;
      background: linear-gradient(90deg, transparent, rgba(74, 158, 173, 0.06), transparent);
      pointer-events: none; transform: translateX(-50%);
    `;
    document.body.appendChild(this._playheadGlow);

    this._setLabel = document.createElement('div');
    this._setLabel.style.cssText = `
      position: fixed; top: 24px; right: 24px; z-index: 56;
      font-family: var(--font-display, serif); font-size: 1rem; font-style: italic;
      color: rgba(168, 197, 214, 0.4); pointer-events: none;
      text-shadow: 0 0 20px rgba(10, 10, 15, 0.8);
    `;
    document.body.appendChild(this._setLabel);

    this._terrainLabel = document.createElement('div');
    this._terrainLabel.style.cssText = `
      position: fixed; bottom: 24px; right: 24px; z-index: 56;
      font-family: var(--font-data, monospace); font-size: 0.7rem;
      color: rgba(168, 197, 214, 0.3); pointer-events: none;
      text-shadow: 0 0 10px rgba(10, 10, 15, 0.8);
    `;
    document.body.appendChild(this._terrainLabel);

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

  _setupKeyboard() {
    this._keyHandler = (e) => {
      switch (e.key) {
        case 'Escape': case 'm': case 'M':
          this._app.showReturnConfirmation(); break;
        case ' ':
          e.preventDefault(); this._paused = !this._paused; break;
        case 'ArrowRight':
          this._currentSetIndex = (this._currentSetIndex + 1) % this._imageSets.length;
          this._startDissolve(); this._playheadX = 0; break;
        case 'ArrowLeft':
          this._currentSetIndex = (this._currentSetIndex - 1 + this._imageSets.length) % this._imageSets.length;
          this._startDissolve(); this._playheadX = 0; break;
        case 'ArrowUp':
          this._sweepDuration = Math.min(60, this._sweepDuration + 5); break;
        case 'ArrowDown':
          this._sweepDuration = Math.max(10, this._sweepDuration - 5); break;
      }
    };
    window.addEventListener('keydown', this._keyHandler);
  }

  // ─── Cleanup ────────────────────────────────────────────

  dispose() {
    if (this._keyHandler) window.removeEventListener('keydown', this._keyHandler);
    try { this._noiseSource?.stop(); this._noiseSource?.disconnect(); } catch (e) {}
    for (const o of this._sineOscs) { try { o.stop(); o.disconnect(); } catch (e) {} }
    try { this._tremoloLFO?.stop(); this._tremoloLFO?.disconnect(); } catch (e) {}
    for (const n of [this._tremoloDepth, this._delay, this._delaySend, this._delayFeedback, this._delayFilter, this._reverbSend]) {
      if (n) n.disconnect();
    }
    for (const arr of [this._noiseFilters, this._noiseGains, this._noisePanners, this._sineGains, this._sinePanners]) {
      for (const n of arr) n.disconnect();
    }
    if (this._masterGain) this._masterGain.disconnect();
    for (const el of [this._playheadLine, this._playheadGlow, this._setLabel, this._terrainLabel, this._backBtn]) {
      if (el) el.remove();
    }
    if (this._climateHud) this._climateHud.dispose();
  }
}
