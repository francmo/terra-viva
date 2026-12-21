import { CONFIG } from '../config.js';

/**
 * Master audio bus with professional routing:
 * Sources → buses (+ panner inseriti dallo SpatialMixer) → merge → HPF →
 * masterGain → [dry + wet(Convolver IR con damping)] → DynamicsCompressor →
 * trim → soft clip (tanh) → AnalyserNode → Destination
 *
 * Provides FFT data (normalized Float32Array) for visual shader feedback
 * and RMS amplitude for UI/text triggers.
 */
export class AudioEngine {
  constructor(eventBus) {
    this._eventBus = eventBus;
    this._ctx = null;
    this._started = false;
    this._masterGain = null;
    this._compressor = null;
    this._convolver = null;
    this._dryGain = null;
    this._wetGain = null;
    this._analyser = null;
    this._highpass = null;
    this._outputTrim = null;
    this._softClip = null;

    // Pre-allocated buffers for FFT data (zero allocation in render loop)
    this._rawFFTData = null;
    this._normalizedFFTData = null;
    this._timeDomainData = null;

    // Bus gain nodes for each source
    this.granularBus = null;
    this.dronesBus = null;
    this.auxBus = null;

    // Punto di somma post-bus: lo SpatialMixer inserisce i suoi panner
    // tra i bus sorgente e questo nodo.
    this.mergeBus = null;
  }

  /**
   * Initialize AudioContext and routing graph.
   * Must be called BEFORE any audio module connects.
   */
  async init() {
    this._ctx = new AudioContext({ sampleRate: CONFIG.SAMPLE_RATE });

    // Suspend immediately, will resume on user gesture
    if (this._ctx.state === 'running') {
      await this._ctx.suspend();
    }

    this._buildGraph();
    this._setupUserGestureResume();

    console.log(`[AudioEngine] Initialized, sampleRate: ${this._ctx.sampleRate}, state: ${this._ctx.state}`);
  }

  _buildGraph() {
    const ctx = this._ctx;

    // --- Source buses ---
    this.granularBus = ctx.createGain();
    this.dronesBus = ctx.createGain();
    this.auxBus = ctx.createGain();
    this.granularBus.gain.value = 0.5;
    this.dronesBus.gain.value = CONFIG.DRONE_VOLUME_DEFAULT;
    this.auxBus.gain.value = 0.5;

    // --- Merge bus (lo SpatialMixer inserisce qui i panner per-bus) ---
    this.mergeBus = ctx.createGain();

    // --- Protezione subsonica ---
    this._highpass = ctx.createBiquadFilter();
    this._highpass.type = 'highpass';
    this._highpass.frequency.value = CONFIG.MASTER_HPF_FREQ;
    this._highpass.Q.value = 0.5;

    // --- Master gain (for fade in/out) ---
    this._masterGain = ctx.createGain();
    this._masterGain.gain.value = 0; // starts silent, fades in on start

    // --- Reverb (convolver, IR sintetica con damping in frequenza) ---
    this._convolver = ctx.createConvolver();
    this._convolver.buffer = this._generateImpulseResponse();

    // --- Wet/Dry mix ---
    this._dryGain = ctx.createGain();
    this._wetGain = ctx.createGain();
    this._dryGain.gain.value = CONFIG.REVERB_DRY_DEFAULT;
    this._wetGain.gain.value = CONFIG.REVERB_WET_DEFAULT;

    // --- Compressor (glue post-riverbero: incolla dry+wet, niente pumping) ---
    this._compressor = ctx.createDynamicsCompressor();
    this._compressor.threshold.value = CONFIG.COMP_THRESHOLD;
    this._compressor.ratio.value = CONFIG.COMP_RATIO;
    this._compressor.knee.value = CONFIG.COMP_KNEE;
    this._compressor.attack.value = CONFIG.COMP_ATTACK;
    this._compressor.release.value = CONFIG.COMP_RELEASE;

    // --- Trim + soft clip (soffitto morbido ~ -2 dBFS, vedi config) ---
    this._outputTrim = ctx.createGain();
    this._outputTrim.gain.value = CONFIG.MASTER_TRIM;
    this._softClip = ctx.createWaveShaper();
    this._softClip.curve = this._generateSoftClipCurve();
    this._softClip.oversample = '2x';

    // --- Analyser ---
    this._analyser = ctx.createAnalyser();
    this._analyser.fftSize = CONFIG.FFT_SIZE;
    this._analyser.smoothingTimeConstant = CONFIG.FFT_SMOOTHING;

    // Pre-allocate FFT buffers
    const binCount = this._analyser.frequencyBinCount;
    this._rawFFTData = new Float32Array(binCount);
    this._normalizedFFTData = new Float32Array(binCount);
    this._timeDomainData = new Float32Array(this._analyser.fftSize);

    // --- Routing ---
    // Sources → merge (lo SpatialMixer può reindirizzare bus → panner → merge)
    this.granularBus.connect(this.mergeBus);
    this.dronesBus.connect(this.mergeBus);
    this.auxBus.connect(this.mergeBus);

    this.mergeBus.connect(this._highpass);
    this._highpass.connect(this._masterGain);

    // Master → dry path + wet path (parallel)
    this._masterGain.connect(this._dryGain);
    this._masterGain.connect(this._convolver);
    this._convolver.connect(this._wetGain);

    // Dry + wet → compressor → trim → soft clip → analyser → destination
    this._dryGain.connect(this._compressor);
    this._wetGain.connect(this._compressor);
    this._compressor.connect(this._outputTrim);
    this._outputTrim.connect(this._softClip);
    this._softClip.connect(this._analyser);
    this._analyser.connect(ctx.destination);
  }

  /**
   * IR stereo sintetica con carattere da sala:
   * pre-delay, early reflections discrete, tail di rumore decorrelato con
   * damping dipendente dalla frequenza (gli acuti decadono prima dei bassi)
   * e normalizzazione dell'energia per mantenere calibrato il range del wet.
   */
  _generateImpulseResponse() {
    const ctx = this._ctx;
    const sampleRate = ctx.sampleRate;
    const preDelaySamples = Math.floor(sampleRate * CONFIG.REVERB_PREDELAY);
    const decay = CONFIG.REVERB_DECAY;
    const tailLength = Math.floor(sampleRate * decay);
    const length = preDelaySamples + tailLength;
    const impulse = ctx.createBuffer(2, length, sampleRate);

    // Early reflections: tempo (s dopo il pre-delay), gain L/R alternati
    const ER_TAPS = [
      { t: 0.0,   gL: 0.85,  gR: 0.80 },
      { t: 0.011, gL: 0.55,  gR: -0.18 },
      { t: 0.019, gL: -0.22, gR: 0.50 },
      { t: 0.027, gL: 0.40,  gR: 0.28 },
      { t: 0.041, gL: -0.26, gR: -0.36 },
      { t: 0.053, gL: 0.24,  gR: 0.19 },
      { t: 0.067, gL: -0.15, gR: 0.21 },
    ];

    // -60 dB sull'arco di `decay` secondi (per la banda che passa il damping)
    const decayRate = Math.log(1000) / decay;
    const twoPiOverSr = (2 * Math.PI) / sampleRate;

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);

      // Tail diffuso: rumore indipendente per canale (decorrelazione) filtrato
      // da un one-pole lowpass il cui cutoff scende nel tempo (damping).
      let lpState = 0;
      // Lieve asimmetria L/R del decadimento per allargare il tail
      const chDecayRate = decayRate * (ch === 0 ? 1.0 : 1.03);

      for (let i = 0; i < tailLength; i++) {
        const t = i / sampleRate;
        const env = Math.exp(-t * chDecayRate);
        // Diffusione che monta nei primi 40 ms (lascia emergere le ER)
        const buildUp = Math.min(1, t / 0.04);
        // Cutoff che plana da DAMP_START verso DAMP_END
        const cutoff = CONFIG.REVERB_DAMP_END +
          (CONFIG.REVERB_DAMP_START - CONFIG.REVERB_DAMP_END) * Math.exp(-t * 3 / decay);
        const alpha = 1 - Math.exp(-twoPiOverSr * cutoff);
        lpState += alpha * ((Math.random() * 2 - 1) - lpState);
        data[preDelaySamples + i] = lpState * env * buildUp;
      }

      // Early reflections sopra il tail
      for (const tap of ER_TAPS) {
        const idx = preDelaySamples + Math.floor(tap.t * sampleRate);
        if (idx < length) {
          data[idx] += ch === 0 ? tap.gL : tap.gR;
        }
      }
    }

    // Normalizzazione dell'energia totale al valore della vecchia IR
    // (rumore bianco pieno con decay esponenziale ≈ sampleRate * 0.17),
    // così i default e gli automatismi del wet restano calibrati.
    let energy = 0;
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) energy += data[i] * data[i];
    }
    const targetEnergy = sampleRate * 0.17;
    const scale = energy > 0 ? Math.sqrt(targetEnergy / energy) : 1;
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) data[i] *= scale;
    }

    return impulse;
  }

  /**
   * Curva tanh normalizzata a 1 sul fondo scala: ai livelli normali è
   * trasparente (il MASTER_TRIM a monte compensa il gain a basso livello),
   * sopra fa da soffitto morbido contro i picchi.
   */
  _generateSoftClipCurve() {
    const n = 4096;
    const curve = new Float32Array(n);
    const drive = CONFIG.SOFTCLIP_DRIVE;
    const norm = Math.tanh(drive);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * drive) / norm;
    }
    return curve;
  }

  /**
   * Resume AudioContext on first user gesture (click/touch/key).
   */
  _setupUserGestureResume() {
    const resume = async () => {
      try {
        if (this._ctx.state === 'suspended') {
          await this._ctx.resume();
          console.log('[AudioEngine] AudioContext resumed via user gesture');
        }
        if (!this._started) {
          this._started = true;
          // Fade in master
          const now = this._ctx.currentTime;
          this._masterGain.gain.cancelScheduledValues(now);
          this._masterGain.gain.setValueAtTime(0, now);
          this._masterGain.gain.linearRampToValueAtTime(1.0, now + CONFIG.MASTER_FADE_TIME);
          this._eventBus.emit('audio:started');
        }
        console.log(`[AudioEngine] After gesture: state=${this._ctx.state}, started=${this._started}`);
      } catch (e) {
        console.error('[AudioEngine] Gesture resume failed:', e);
      }
    };

    const events = ['click', 'touchstart', 'keydown'];
    const handler = () => {
      resume();
      events.forEach((e) => document.removeEventListener(e, handler));
    };
    events.forEach((e) => document.addEventListener(e, handler, { once: false }));
  }

  /**
   * Get AudioContext reference (for audio modules that need it).
   */
  get context() {
    return this._ctx;
  }

  /**
   * Get current audio time.
   */
  get currentTime() {
    return this._ctx.currentTime;
  }

  /**
   * Get FFT frequency data as Float32Array normalized to 0-1 range.
   * Call once per render frame from the main render loop.
   */
  getFrequencyData() {
    if (!this._analyser) return this._normalizedFFTData;

    this._analyser.getFloatFrequencyData(this._rawFFTData);

    // Normalize: raw data is in dB (-100 to 0 roughly), map to 0-1
    const len = this._rawFFTData.length;
    for (let i = 0; i < len; i++) {
      // Map -100dB..0dB → 0..1
      this._normalizedFFTData[i] = Math.max(0, Math.min(1, (this._rawFFTData[i] + 100) / 100));
    }

    return this._normalizedFFTData;
  }

  /**
   * Get current RMS amplitude (0-1).
   */
  getAmplitude() {
    if (!this._analyser) return 0;

    this._analyser.getFloatTimeDomainData(this._timeDomainData);

    let sum = 0;
    const len = this._timeDomainData.length;
    for (let i = 0; i < len; i++) {
      const v = this._timeDomainData[i];
      sum += v * v;
    }

    return Math.sqrt(sum / len);
  }

  /**
   * Set reverb wet/dry mix with smooth transition.
   * Short transitionTime (≤ 0.2s) uses setTargetAtTime to avoid zipper noise
   * when called every render frame.
   */
  setReverbMix(wet, dry, transitionTime = 3) {
    const now = this._ctx.currentTime;

    if (transitionTime <= 0.2) {
      const tau = Math.max(0.02, transitionTime / 3);
      this._wetGain.gain.setTargetAtTime(wet, now, tau);
      this._dryGain.gain.setTargetAtTime(dry, now, tau);
    } else {
      this._wetGain.gain.cancelScheduledValues(now);
      this._wetGain.gain.setValueAtTime(this._wetGain.gain.value, now);
      this._wetGain.gain.linearRampToValueAtTime(wet, now + transitionTime);
      this._dryGain.gain.cancelScheduledValues(now);
      this._dryGain.gain.setValueAtTime(this._dryGain.gain.value, now);
      this._dryGain.gain.linearRampToValueAtTime(dry, now + transitionTime);
    }
  }

  /**
   * Get a MediaStreamDestination for video export.
   * Tappa la FINE della catena (post riverbero/compressore/clipper), così
   * l'audio esportato è identico a quello in uscita. Il vecchio tap su
   * masterGain esportava il segnale dry e non processato.
   */
  getMediaStreamDestination() {
    if (!this._mediaStreamDest) {
      this._mediaStreamDest = this._ctx.createMediaStreamDestination();
      this._softClip.connect(this._mediaStreamDest);
    }
    return this._mediaStreamDest;
  }

  /**
   * Fade out and stop.
   */
  async stop() {
    if (!this._ctx) return;
    const now = this._ctx.currentTime;
    this._masterGain.gain.linearRampToValueAtTime(0, now + CONFIG.MASTER_FADE_TIME);
    // Wait for fade, then suspend
    await new Promise((r) => setTimeout(r, CONFIG.MASTER_FADE_TIME * 1000 + 100));
    await this._ctx.suspend();
  }

  dispose() {
    if (this._ctx) {
      this._ctx.close();
      this._ctx = null;
    }
  }
}
