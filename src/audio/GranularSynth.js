import { CONFIG } from '../config.js';

/**
 * Granular synthesizer that transforms satellite image pixel data into sound.
 *
 * Object pool of 64 voice slots to avoid GC stuttering.
 * Each grain: carrier oscillator + FM modulator → envelope → stereo panner → output.
 *
 * Pixel mapping:
 *   Luminosity (HSL L) → carrier frequency (60-6000Hz, logarithmic)
 *   Hue (H)            → stereo pan (-1 to +1)
 *   Saturation (S)      → grain density (2-40 grains/sec)
 *   Red channel (R)     → FM index (0-3.0)
 *   Green channel (G)   → FM ratio (quantized: 1.0, 1.5, 2.0, 2.5, 3.0)
 *   Blue channel (B)    → grain duration (30-400ms)
 *
 * Character parameters (set per section via Timeline):
 *   grainDurationScale , multiplier on grain duration (0.3=short, 4.0=long pads)
 *   grainOverlap       , grain overlap ratio (0=none, 1=heavy)
 *   grainAttackRelease , envelope shape (0=percussive, 1=soft pad)
 *   fmDepthScale       , FM index multiplier (0=pure sine, 2=metallic)
 *   pitchQuantize      , quantize to harmonic series of drone base freq
 *   jitter             , timing randomization (0=mechanical, 1=organic)
 */
export class GranularSynth {
  constructor(audioEngine, eventBus) {
    this._engine = audioEngine;
    this._eventBus = eventBus;
    this._ctx = audioEngine.context;

    // Controllable parameters
    this.scanPosition = { x: 0.5, y: 0.5 };
    this.scanSpeed = 0;
    this.scanPattern = 'linear';
    this.pitchSpread = 0;       // cents (0-1200)
    this.densityOverride = -1;  // -1 = use pixel mapping, >= 0 = override
    this.volume = 0.5;

    // Character parameters (driven by Timeline)
    this.grainDurationScale = 1.0;
    this.grainOverlap = 0.5;
    this.grainAttackRelease = 0.5;
    this.fmDepthScale = 1.0;
    this.pitchQuantize = false;
    this.jitter = 0.0;
    this.droneBaseFrequency = CONFIG.DRONE_BASE_FREQ_MIN;

    // Scheduling state
    this._nextGrainTime = 0;
    this._isRunning = false;
    this._scanAngle = 0; // for spiral pattern

    // Output gain (must exist before pool, since pool panners connect here)
    this._outputGain = this._ctx.createGain();
    this._outputGain.gain.value = this.volume;
    this._outputGain.connect(this._engine.granularBus);

    // Voice pool
    this._pool = [];
    this._initPool();

    // Pre-computed envelope curves (5 shapes from percussive to pad)
    this._envelopeCurves = [];
    this._computeEnvelopeCurves();

    // Offscreen canvas for pixel sampling (256×256)
    this._sampleCanvas = document.createElement('canvas');
    this._sampleCanvas.width = CONFIG.GRAIN_SAMPLE_CANVAS_SIZE;
    this._sampleCanvas.height = CONFIG.GRAIN_SAMPLE_CANVAS_SIZE;
    this._sampleCtx = this._sampleCanvas.getContext('2d', { willReadFrequently: true });
    this._currentImageData = null;
    this._hasImageData = false;

    this._setupEvents();
  }

  _initPool() {
    for (let i = 0; i < CONFIG.GRAIN_POOL_SIZE; i++) {
      const panner = this._ctx.createStereoPanner();
      panner.connect(this._outputGain);

      this._pool.push({
        panner,
        active: false,
        endTime: 0,
        index: i,
      });
    }
  }

  /**
   * Pre-compute 5 envelope curves: attackRelease = 0, 0.25, 0.5, 0.75, 1.0
   */
  _computeEnvelopeCurves() {
    const len = CONFIG.GRAIN_ENVELOPE_RESOLUTION;
    const attackReleaseValues = [0, 0.25, 0.5, 0.75, 1.0];

    for (const ar of attackReleaseValues) {
      const curve = new Float32Array(len);
      const attackSamples = Math.floor(len * 0.02); // percussive: 2% attack

      for (let i = 0; i < len; i++) {
        // Percussive envelope (ar=0): fast attack, exponential decay
        let perc;
        if (i < attackSamples) {
          perc = i / attackSamples;
        } else {
          const t = (i - attackSamples) / (len - attackSamples);
          perc = Math.pow(1 - t, 2);
        }

        // Pad envelope (ar=1): raised cosine (Hann window)
        const pad = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (len - 1)));

        // Interpolate
        curve[i] = perc * (1 - ar) + pad * ar;
      }

      this._envelopeCurves.push(curve);
    }
  }

  /**
   * Select the nearest pre-computed envelope curve for given attackRelease value.
   */
  _getEnvelopeCurve() {
    const ar = Math.max(0, Math.min(1, this.grainAttackRelease));
    // Map 0-1 to index 0-4
    const idx = Math.round(ar * 4);
    return this._envelopeCurves[idx];
  }

  /**
   * Quantize frequency to nearest harmonic of drone base frequency.
   */
  _quantizeToHarmonicSeries(frequency) {
    const base = this.droneBaseFrequency;
    if (base <= 0) return frequency;
    const ratio = frequency / base;
    const nearestHarmonic = Math.round(ratio);
    const quantized = base * Math.max(1, nearestHarmonic);
    return Math.min(Math.max(quantized, CONFIG.GRAIN_FREQ_MIN), CONFIG.GRAIN_FREQ_MAX);
  }

  /**
   * Set a character parameter by name.
   */
  setParam(name, value) {
    if (name in this) {
      this[name] = value;
    }
  }

  /**
   * Copy the current satellite texture to the offscreen canvas for pixel reading.
   * Slow path: synchronous drawImage + getImageData on the main thread.
   * Prefer setImageData() with pre-computed ImageData to avoid clicks.
   * @param {HTMLCanvasElement|HTMLImageElement|ImageBitmap} source
   */
  updateImageSource(source) {
    if (!source) return;
    const size = CONFIG.GRAIN_SAMPLE_CANVAS_SIZE;
    try {
      this._sampleCtx.drawImage(source, 0, 0, size, size);
      this._currentImageData = this._sampleCtx.getImageData(0, 0, size, size);
      this._hasImageData = true;
    } catch (e) {
      this._hasImageData = false;
    }
  }

  /**
   * Fast path: assign pre-computed ImageData directly. Zero work at call time.
   * Used at section transitions to avoid main-thread stalls and audio clicks.
   * @param {ImageData} imageData - 256x256 ImageData produced by SatelliteLayer
   */
  setImageData(imageData) {
    if (!imageData) {
      this._hasImageData = false;
      return;
    }
    this._currentImageData = imageData;
    this._hasImageData = true;
  }

  /**
   * Sample pixel data at normalized coordinates (0-1, 0-1).
   * Returns {r, g, b, h, s, l} with values 0-1.
   */
  _samplePixelAt(x, y) {
    if (!this._hasImageData) {
      return {
        r: x, g: y, b: (x + y) * 0.5,
        h: x, s: 0.5, l: y * 0.7 + 0.15,
      };
    }

    const size = CONFIG.GRAIN_SAMPLE_CANVAS_SIZE;
    const px = Math.floor(Math.max(0, Math.min(1, x)) * (size - 1));
    const py = Math.floor(Math.max(0, Math.min(1, y)) * (size - 1));
    const idx = (py * size + px) * 4;
    const d = this._currentImageData.data;

    const r = d[idx] / 255;
    const g = d[idx + 1] / 255;
    const b = d[idx + 2] / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0, s = 0;

    if (max !== min) {
      const d2 = max - min;
      s = l > 0.5 ? d2 / (2 - max - min) : d2 / (max + min);
      if (max === r) h = ((g - b) / d2 + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d2 + 2) / 6;
      else h = ((r - g) / d2 + 4) / 6;
    }

    return { r, g, b, h, s, l };
  }

  /**
   * Find an available voice slot or steal the oldest.
   */
  _getSlot() {
    const now = this._ctx.currentTime;

    for (const slot of this._pool) {
      if (!slot.active || now >= slot.endTime) {
        slot.active = false;
        return slot;
      }
    }

    let oldest = this._pool[0];
    for (let i = 1; i < this._pool.length; i++) {
      if (this._pool[i].endTime < oldest.endTime) {
        oldest = this._pool[i];
      }
    }
    return oldest;
  }

  /**
   * Schedule a single grain using a pre-rendered AudioBuffer (click-free).
   */
  _scheduleGrain(startTime, pixel) {
    const ctx = this._ctx;
    const slot = this._getSlot();

    // --- Frequency ---
    const freqMin = CONFIG.GRAIN_FREQ_MIN;
    const freqMax = CONFIG.GRAIN_FREQ_MAX;
    let freq = freqMin * Math.pow(freqMax / freqMin, pixel.l);

    if (this.pitchQuantize) {
      freq = this._quantizeToHarmonicSeries(freq);
    }

    if (this.pitchSpread > 0) {
      const deviation = (Math.random() * 2 - 1) * this.pitchSpread;
      freq *= Math.pow(2, deviation / 1200);
    }

    // --- Pan ---
    const pan = Math.sin(pixel.h * Math.PI * 2) * -1;

    // --- Duration ---
    const baseDuration = CONFIG.GRAIN_DURATION_MIN +
      pixel.b * (CONFIG.GRAIN_DURATION_MAX - CONFIG.GRAIN_DURATION_MIN);
    const duration = Math.max(0.08, baseDuration * this.grainDurationScale);

    // --- FM depth (subtle) ---
    const fmIndex = pixel.r * CONFIG.GRAIN_FM_INDEX_MAX * this.fmDepthScale * 0.3;
    const ratioIdx = Math.floor(pixel.g * (CONFIG.GRAIN_FM_RATIOS.length - 0.01));
    const fmRatio = CONFIG.GRAIN_FM_RATIOS[ratioIdx];

    // --- Pre-render grain into AudioBuffer (envelope baked-in) ---
    // La forma dell'inviluppo segue grainAttackRelease (0 = percussivo,
    // 1 = pad Hann) tramite le curve pre-calcolate, interpolate linearmente.
    const sampleRate = ctx.sampleRate;
    const numSamples = Math.ceil(duration * sampleRate);
    const buffer = ctx.createBuffer(1, numSamples, sampleRate);
    const data = buffer.getChannelData(0);

    const envCurve = this._getEnvelopeCurve();
    const envLastIdx = envCurve.length - 1;
    const envStep = numSamples > 1 ? envLastIdx / (numSamples - 1) : 0;

    const grainAmp = 0.3;
    const twoPi = 2 * Math.PI;
    const carrierInc = twoPi * freq / sampleRate;
    const modInc = twoPi * freq * fmRatio / sampleRate;
    let carrierPhase = 0;
    let modPhase = 0;

    for (let i = 0; i < numSamples; i++) {
      // Lookup con interpolazione lineare nella curva di inviluppo
      const envPos = i * envStep;
      const envIdx = envPos | 0;
      const envFrac = envPos - envIdx;
      const envelope = envIdx >= envLastIdx
        ? envCurve[envLastIdx]
        : envCurve[envIdx] + (envCurve[envIdx + 1] - envCurve[envIdx]) * envFrac;

      // FM synthesis
      const modValue = Math.sin(modPhase) * fmIndex;
      const sample = Math.sin(carrierPhase + modValue);

      data[i] = sample * envelope * grainAmp;

      carrierPhase += carrierInc;
      modPhase += modInc;
    }

    // Bordi a zero garantiti (le curve già terminano a 0, questo è un lucchetto)
    data[0] = 0;
    data[numSamples - 1] = 0;

    // --- Play the buffer ---
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    slot.panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), startTime);
    source.connect(slot.panner);

    source.start(startTime);

    source.onended = () => {
      source.disconnect();
      slot.active = false;
    };

    slot.active = true;
    slot.endTime = startTime + duration;
  }

  /**
   * Update scan position based on pattern and speed.
   */
  _updateScanPosition(delta) {
    if (this.scanSpeed <= 0) return;

    const speed = this.scanSpeed * delta;

    switch (this.scanPattern) {
      case 'linear':
        this.scanPosition.x += speed * 0.1;
        if (this.scanPosition.x > 1) {
          this.scanPosition.x = 0;
          this.scanPosition.y += 0.05;
          if (this.scanPosition.y > 1) this.scanPosition.y = 0;
        }
        break;

      case 'spiral':
        this._scanAngle += speed * 0.5;
        const radius = 0.3 + Math.sin(this._scanAngle * 0.1) * 0.2;
        this.scanPosition.x = 0.5 + Math.cos(this._scanAngle) * radius;
        this.scanPosition.y = 0.5 + Math.sin(this._scanAngle) * radius;
        break;

      case 'random_walk':
        this.scanPosition.x += (Math.random() - 0.5) * speed * 0.3;
        this.scanPosition.y += (Math.random() - 0.5) * speed * 0.3;
        this.scanPosition.x = Math.max(0, Math.min(1, this.scanPosition.x));
        this.scanPosition.y = Math.max(0, Math.min(1, this.scanPosition.y));
        break;
    }
  }

  /**
   * Main scheduling method, call from render loop.
   * Uses overlap and jitter for character-driven scheduling.
   */
  process(delta) {
    if (!this._isRunning) return;

    this._updateScanPosition(delta);

    const now = this._ctx.currentTime;
    const lookahead = CONFIG.AUDIO_LOOKAHEAD;

    // Sample pixel at current scan position
    const pixel = this._samplePixelAt(this.scanPosition.x, this.scanPosition.y);

    // Determine grain density
    const density = this.densityOverride >= 0
      ? this.densityOverride
      : CONFIG.GRAIN_DENSITY_MIN + pixel.s * (CONFIG.GRAIN_DENSITY_MAX - CONFIG.GRAIN_DENSITY_MIN);

    // Base grain interval from density (cap to prevent excessive overlap)
    const cappedDensity = Math.min(density, 20);
    const baseInterval = 1.0 / Math.max(0.5, cappedDensity);

    // Overlap: reduce interval relative to grain duration
    // At overlap=1, grains start halfway through the previous grain
    // At overlap=0, grains start after the previous grain ends
    const avgDuration = (CONFIG.GRAIN_DURATION_MIN + CONFIG.GRAIN_DURATION_MAX) * 0.5 * this.grainDurationScale;
    const overlapReduction = this.grainOverlap * avgDuration * 0.5;
    const grainInterval = Math.max(0.01, baseInterval - overlapReduction);

    // Initialize nextGrainTime if needed
    if (this._nextGrainTime < now) {
      this._nextGrainTime = now;
    }

    // Schedule grains within lookahead window
    while (this._nextGrainTime < now + lookahead) {
      // Slight random variation in scan position per grain
      const jitterX = this.scanPosition.x + (Math.random() - 0.5) * 0.02;
      const jitterY = this.scanPosition.y + (Math.random() - 0.5) * 0.02;
      const grainPixel = this._samplePixelAt(jitterX, jitterY);

      this._scheduleGrain(this._nextGrainTime, grainPixel);

      // Apply jitter to timing
      const jitterOffset = (Math.random() * 2 - 1) * this.jitter * grainInterval;
      this._nextGrainTime += grainInterval + jitterOffset;
    }
  }

  start() {
    this._isRunning = true;
    this._nextGrainTime = this._ctx.currentTime;
  }

  stop() {
    this._isRunning = false;
  }

  /**
   * Set output volume with ramp.
   * For short transitionTime (≤ 0.2s, used by per-frame render loop calls)
   * we use setTargetAtTime to avoid zipper noise from repeated cancel + ramp.
   */
  setVolume(volume, transitionTime = 3) {
    this.volume = volume;
    const param = this._outputGain.gain;
    const now = this._ctx.currentTime;

    if (transitionTime <= 0.2) {
      param.setTargetAtTime(volume, now, Math.max(0.02, transitionTime / 3));
    } else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      param.linearRampToValueAtTime(volume, now + transitionTime);
    }
  }

  _setupEvents() {
    this._eventBus.on('audio:granularVolume', (vol) => {
      this.setVolume(vol, 3);
    });

    this._eventBus.on('state:scanPosition', ({ value }) => {
      this.scanPosition.x = value.x;
      this.scanPosition.y = value.y;
    });

    // Track drone base frequency for pitch quantize
    this._eventBus.on('audio:droneBaseFrequency', (freq) => {
      this.droneBaseFrequency = freq;
    });
  }

  dispose() {
    this.stop();
    this._outputGain.disconnect();
    for (const slot of this._pool) {
      slot.panner.disconnect();
    }
  }
}
