/**
 * PulseLayer, strato di transienti ritmici.
 *
 * Pensato per affiancare GranularSynth e ResonantDrones aggiungendo accenti
 * percussivi senza produrre click. Ogni transient è un AudioBuffer pre-renderizzato
 * a sample 0 = 0 e sample N-1 = 0, con attack raised-cosine (5-12 ms) e decay
 * esponenziale. Lo scheduling avviene sempre a ctx.currentTime + 0.02s minimo.
 *
 * Tre tipi di colpo:
 *   sub  , 50-100 Hz sinusoide pura + low decay (200-400 ms), corpo di un kick
 *   mid  , 200-600 Hz sinusoide + pizzico di FM, decay 80-180 ms
 *   high , 1.5-4 kHz noise filtrato passa-alto, decay 30-80 ms, accento
 *
 * Parametri timbrici derivabili dal pixel sotto il puntatore (luminosità → freq,
 * hue → pan, saturazione → decay), così il colpo "suona" la regione esplorata.
 *
 * Tutti gli onset vengono routati su audioEngine.auxBus, che già passa per
 * compressor + reverb + analyser. Nessuna modifica al motore esistente.
 */
export class PulseLayer {
  constructor(audioEngine, eventBus) {
    this._engine = audioEngine;
    this._eventBus = eventBus;
    this._ctx = audioEngine.context;

    this._outputGain = this._ctx.createGain();
    this._outputGain.gain.value = 0;
    this._outputGain.connect(this._engine.auxBus);

    this._poolSize = 24;
    this._pool = [];
    this._poolIndex = 0;
    this._initPool();

    // Sequencer interno
    this._bpm = 72;
    this._patternId = null;
    this._patternStep = 0;
    this._nextStepTime = 0;
    this._stepsPerBeat = 4;
    this._lookahead = 0.12;

    // Stato dell'esplorazione: chi vuole derivare il timbro dal pixel sotto il
    // cursore può aggiornare questi due valori dal mode controller.
    this._pixel = { r: 0.5, g: 0.5, b: 0.5, h: 0.5, s: 0.5, l: 0.5 };
    this._intensity = 0.6;

    this._patterns = PulseLayer.PATTERNS;
  }

  _initPool() {
    for (let i = 0; i < this._poolSize; i++) {
      const panner = this._ctx.createStereoPanner();
      panner.connect(this._outputGain);
      this._pool.push({ panner, busy: false, endTime: 0 });
    }
  }

  _getSlot() {
    const now = this._ctx.currentTime;
    for (let i = 0; i < this._poolSize; i++) {
      const slot = this._pool[(this._poolIndex + i) % this._poolSize];
      if (!slot.busy || slot.endTime <= now) {
        this._poolIndex = (this._poolIndex + i + 1) % this._poolSize;
        return slot;
      }
    }
    return this._pool[this._poolIndex];
  }

  /**
   * Render di un singolo transient in un AudioBuffer.
   * @param {'sub'|'mid'|'high'} type
   * @param {{freq?: number, decay?: number, amp?: number, fmIndex?: number, fmRatio?: number}} opts
   */
  _renderTransient(type, opts = {}) {
    const ctx = this._ctx;
    const sr = ctx.sampleRate;

    let freq, decay, baseAmp, fmIndex, fmRatio, noiseMix;

    if (type === 'sub') {
      freq = opts.freq ?? 60;
      decay = opts.decay ?? 0.32;
      baseAmp = opts.amp ?? 0.65;
      fmIndex = 0;
      fmRatio = 1;
      noiseMix = 0;
    } else if (type === 'mid') {
      freq = opts.freq ?? 320;
      decay = opts.decay ?? 0.12;
      baseAmp = opts.amp ?? 0.40;
      fmIndex = opts.fmIndex ?? 1.2;
      fmRatio = opts.fmRatio ?? 1.5;
      noiseMix = 0;
    } else {
      // high
      freq = opts.freq ?? 2400;
      decay = opts.decay ?? 0.06;
      baseAmp = opts.amp ?? 0.32;
      fmIndex = 0;
      fmRatio = 1;
      noiseMix = 0.7;
    }

    const totalDur = Math.max(0.04, decay + 0.02);
    const numSamples = Math.ceil(totalDur * sr);
    const buf = ctx.createBuffer(1, numSamples, sr);
    const data = buf.getChannelData(0);

    // Attack raised-cosine: 6 ms per sub/mid, 3 ms per high
    const attackMs = type === 'high' ? 3 : 6;
    const attackSamples = Math.max(8, Math.floor((attackMs / 1000) * sr));
    const decayConst = decay; // tau ≈ decay

    const twoPi = 2 * Math.PI;
    const carrierInc = (twoPi * freq) / sr;
    const modInc = (twoPi * freq * fmRatio) / sr;
    let cPhase = 0;
    let mPhase = 0;

    // Pitch envelope per sub: scende rapidamente di un quinto.
    // Per mid: scende leggermente. Per high: pitch fisso.
    const pitchEnvDepth = type === 'sub' ? 0.5 : (type === 'mid' ? 0.12 : 0);
    const pitchEnvTau = type === 'sub' ? 0.045 : 0.025;

    for (let i = 0; i < numSamples; i++) {
      const t = i / sr;

      // Attack (raised-cosine 0..1)
      let env;
      if (i < attackSamples) {
        env = 0.5 * (1 - Math.cos((Math.PI * i) / attackSamples));
      } else {
        const tDecay = (i - attackSamples) / sr;
        env = Math.exp(-tDecay / decayConst);
      }

      // Pitch envelope (esponenziale)
      const pitchMul = 1 + pitchEnvDepth * Math.exp(-t / pitchEnvTau);

      // FM modulator (sub: nessuna; mid: leggera)
      let modVal = 0;
      if (fmIndex > 0) {
        modVal = Math.sin(mPhase) * fmIndex * Math.exp(-t / 0.04);
        mPhase += modInc * pitchMul;
      }

      // Carrier
      let sample = Math.sin(cPhase + modVal);
      cPhase += carrierInc * pitchMul;

      // Noise per high
      if (noiseMix > 0) {
        const noise = Math.random() * 2 - 1;
        sample = sample * (1 - noiseMix) + noise * noiseMix;
      }

      data[i] = sample * env * baseAmp;
    }

    // Garanzia: forza l'ultimo sample a 0 per evitare qualsiasi tail discontinua
    // (matematicamente è già ~0, ma rendiamolo esatto).
    if (numSamples > 0) data[numSamples - 1] = 0;

    return { buffer: buf, duration: totalDur };
  }

  /**
   * Trigger immediato di un colpo.
   * @param {'sub'|'mid'|'high'} type
   * @param {{
   *   when?: number,        // ctx time assoluto; se omesso, now + 0.02
   *   freq?: number,
   *   decay?: number,
   *   amp?: number,
   *   pan?: number,         // -1..1
   *   fmIndex?: number,
   *   fmRatio?: number,
   * }} opts
   */
  trigger(type = 'mid', opts = {}) {
    if (!this._ctx) return;
    const now = this._ctx.currentTime;
    const when = Math.max(opts.when ?? (now + 0.02), now + 0.005);
    const pan = Math.max(-1, Math.min(1, opts.pan ?? 0));

    const { buffer, duration } = this._renderTransient(type, opts);

    const slot = this._getSlot();
    slot.panner.pan.setValueAtTime(pan, when);

    const src = this._ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(slot.panner);
    src.start(when);

    slot.busy = true;
    slot.endTime = when + duration;
    src.onended = () => {
      try { src.disconnect(); } catch (_) { /* noop */ }
      slot.busy = false;
    };
  }

  /**
   * Derive parametri timbrici dal pixel corrente e fa trigger.
   * Pensato per gli onset da gesto utente nella Performance Live.
   * @param {'sub'|'mid'|'high'} type
   * @param {{pan?: number, ampScale?: number}} opts
   */
  triggerFromPixel(type = 'mid', opts = {}) {
    const p = this._pixel;
    let freq, decay, amp, pan;

    if (type === 'sub') {
      // Luminosità sub → 40-90 Hz
      freq = 40 + p.l * 50;
      decay = 0.22 + p.s * 0.30;
      amp = 0.55 + this._intensity * 0.25;
    } else if (type === 'mid') {
      // Luminosità → 180-720 Hz (log)
      freq = 180 * Math.pow(720 / 180, p.l);
      decay = 0.07 + p.s * 0.12;
      amp = 0.35 + this._intensity * 0.25;
    } else {
      // Saturazione → 1.5-4.5 kHz
      freq = 1500 + p.s * 3000;
      decay = 0.03 + (1 - p.s) * 0.05;
      amp = 0.25 + this._intensity * 0.20;
    }

    pan = opts.pan ?? (Math.sin(p.h * Math.PI * 2) * -1);
    amp *= opts.ampScale ?? 1.0;

    this.trigger(type, { freq, decay, amp, pan });
  }

  /**
   * Aggiorna il pixel corrente (chiamato dal mode controller).
   */
  setPixel(pixel) {
    if (!pixel) return;
    this._pixel = pixel;
  }

  /**
   * Intensità complessiva degli onset da gesto (0..1).
   * Influenza l'ampiezza dei colpi triggerFromPixel.
   */
  setIntensity(v) {
    this._intensity = Math.max(0, Math.min(1, v));
  }

  // ─── Sequencer (pattern automatici) ─────────────────────

  static PATTERNS = {
    // Equilibrio: tick sub rado, 1 ogni 8 beat
    equilibrium: {
      length: 32,
      steps: [
        { step: 0, type: 'sub', amp: 0.45 },
      ],
    },
    // Segnali: pulse 4/4 sub + accento mid ogni 4
    signals: {
      length: 16,
      steps: [
        { step: 0, type: 'sub', amp: 0.55 },
        { step: 0, type: 'mid', amp: 0.30, pan: 0.2 },
        { step: 4, type: 'sub', amp: 0.40 },
        { step: 8, type: 'sub', amp: 0.55 },
        { step: 8, type: 'high', amp: 0.20, pan: -0.3 },
        { step: 12, type: 'sub', amp: 0.40 },
      ],
    },
    // Accelerazione: poliritmia 3:4
    acceleration: {
      length: 24,
      steps: [
        { step: 0, type: 'sub', amp: 0.60 },
        { step: 3, type: 'mid', amp: 0.35, pan: 0.3 },
        { step: 6, type: 'sub', amp: 0.50 },
        { step: 8, type: 'high', amp: 0.30, pan: -0.4 },
        { step: 9, type: 'mid', amp: 0.30 },
        { step: 12, type: 'sub', amp: 0.60 },
        { step: 15, type: 'mid', amp: 0.40, pan: 0.4 },
        { step: 16, type: 'high', amp: 0.22, pan: -0.2 },
        { step: 18, type: 'sub', amp: 0.45 },
        { step: 21, type: 'mid', amp: 0.32 },
      ],
    },
    // Crisi: pattern denso a 100 BPM
    crisis: {
      length: 16,
      steps: [
        { step: 0, type: 'sub', amp: 0.70 },
        { step: 0, type: 'high', amp: 0.40, pan: 0.4 },
        { step: 2, type: 'mid', amp: 0.45, pan: -0.3 },
        { step: 3, type: 'high', amp: 0.30, pan: 0.5 },
        { step: 4, type: 'sub', amp: 0.55 },
        { step: 6, type: 'mid', amp: 0.50, pan: 0.2 },
        { step: 7, type: 'high', amp: 0.35, pan: -0.4 },
        { step: 8, type: 'sub', amp: 0.70 },
        { step: 10, type: 'mid', amp: 0.45 },
        { step: 11, type: 'high', amp: 0.32, pan: 0.3 },
        { step: 12, type: 'sub', amp: 0.55 },
        { step: 13, type: 'high', amp: 0.28, pan: -0.5 },
        { step: 14, type: 'mid', amp: 0.50, pan: 0.4 },
        { step: 15, type: 'high', amp: 0.30 },
      ],
    },
    // Ascolto: tick rado lungo, 1 ogni 48 step
    listening: {
      length: 48,
      steps: [
        { step: 0, type: 'sub', amp: 0.30 },
      ],
    },
    // Quattro pattern utente liberi (Performance Live)
    user1: {
      length: 16,
      steps: [
        { step: 0, type: 'sub', amp: 0.55 },
        { step: 4, type: 'sub', amp: 0.40 },
        { step: 8, type: 'sub', amp: 0.55 },
        { step: 12, type: 'sub', amp: 0.40 },
      ],
    },
    user2: {
      length: 16,
      steps: [
        { step: 0, type: 'sub', amp: 0.55 },
        { step: 2, type: 'high', amp: 0.30, pan: 0.4 },
        { step: 4, type: 'mid', amp: 0.40 },
        { step: 6, type: 'high', amp: 0.28, pan: -0.4 },
        { step: 8, type: 'sub', amp: 0.55 },
        { step: 10, type: 'high', amp: 0.30, pan: 0.4 },
        { step: 12, type: 'mid', amp: 0.40 },
        { step: 14, type: 'high', amp: 0.28, pan: -0.4 },
      ],
    },
    user3: {
      length: 12,
      steps: [
        { step: 0, type: 'sub', amp: 0.60 },
        { step: 3, type: 'mid', amp: 0.40, pan: 0.3 },
        { step: 6, type: 'sub', amp: 0.45 },
        { step: 9, type: 'mid', amp: 0.40, pan: -0.3 },
      ],
    },
    user4: {
      length: 16,
      steps: [
        { step: 0, type: 'sub', amp: 0.65 },
        { step: 3, type: 'high', amp: 0.35, pan: 0.3 },
        { step: 5, type: 'mid', amp: 0.45 },
        { step: 6, type: 'high', amp: 0.30, pan: -0.4 },
        { step: 7, type: 'mid', amp: 0.40, pan: 0.2 },
        { step: 8, type: 'sub', amp: 0.55 },
        { step: 11, type: 'mid', amp: 0.45 },
        { step: 13, type: 'high', amp: 0.30, pan: 0.5 },
        { step: 14, type: 'mid', amp: 0.40, pan: -0.2 },
      ],
    },
  };

  /**
   * Attiva un pattern. Passare null per fermare.
   * @param {string|null} patternId
   * @param {number} bpm
   */
  setPattern(patternId, bpm) {
    if (typeof bpm === 'number' && bpm > 0) this._bpm = bpm;

    if (!patternId || !this._patterns[patternId]) {
      this._patternId = null;
      return;
    }

    this._patternId = patternId;
    this._patternStep = 0;
    this._nextStepTime = this._ctx.currentTime + 0.05;
  }

  setBpm(bpm) {
    if (bpm > 20 && bpm < 240) this._bpm = bpm;
  }

  getBpm() {
    return this._bpm;
  }

  getPatternId() {
    return this._patternId;
  }

  /**
   * Tick del sequencer. Chiamare ogni frame dal render loop.
   */
  process() {
    if (!this._patternId) return;
    const pattern = this._patterns[this._patternId];
    if (!pattern) return;

    const ctx = this._ctx;
    const now = ctx.currentTime;
    const stepDur = 60 / (this._bpm * this._stepsPerBeat);

    while (this._nextStepTime < now + this._lookahead) {
      // Trigger tutti gli onset al passo corrente
      const currentStep = this._patternStep % pattern.length;
      for (const ev of pattern.steps) {
        if (ev.step === currentStep) {
          const freq = ev.freq;
          const decay = ev.decay;
          const amp = (ev.amp ?? 0.5) * (0.6 + this._intensity * 0.4);
          const pan = ev.pan ?? 0;
          this.trigger(ev.type || 'mid', {
            when: this._nextStepTime,
            freq, decay, amp, pan,
          });
        }
      }
      this._nextStepTime += stepDur;
      this._patternStep = (this._patternStep + 1) % pattern.length;
    }
  }

  /**
   * Volume del bus pulse.
   * @param {number} v 0..1
   * @param {number} transitionTime sec
   */
  setVolume(v, transitionTime = 0.5) {
    const param = this._outputGain.gain;
    const now = this._ctx.currentTime;
    if (transitionTime <= 0.2) {
      param.setTargetAtTime(v, now, Math.max(0.02, transitionTime / 3));
    } else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      param.linearRampToValueAtTime(v, now + transitionTime);
    }
  }

  dispose() {
    this._patternId = null;
    for (const slot of this._pool) {
      try { slot.panner.disconnect(); } catch (_) { /* noop */ }
    }
    try { this._outputGain.disconnect(); } catch (_) { /* noop */ }
  }
}
