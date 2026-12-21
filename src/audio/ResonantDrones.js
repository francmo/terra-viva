import { CONFIG } from '../config.js';

/**
 * Continuous drone layer, the "breath" of the composition.
 *
 * 8 parziali sulla serie armonica (più una sub-ottava), ciascuno (tranne il
 * sub) con 3 voci in unison detunate di pochi cents e distribuite nello
 * stereo: i battimenti interni e la larghezza dell'immagine nascono qui,
 * non da effetti a valle.
 *
 * Per parziale: vibrato microtonale lento via detune (LFO a frequenze
 * irrazionali fra loro, condiviso dalle voci così gli offset di unison si
 * conservano) e un respiro di ampiezza (AM lenta indipendente). La somma
 * passa da una saturazione tanh leggera (armoniche che poi il filtro
 * modella) e da un lowpass il cui cutoff, pilotato dalla temperatura,
 * respira con un LFO proprio.
 *
 * I parziali si attivano per tier: setActiveHarmonics(count 1-4) accende i
 * parziali con tier <= count (la CO2 pilota count via DataSonifier, come
 * nella versione precedente: più CO2 = spettro più denso).
 */
export class ResonantDrones {
  constructor(audioEngine, eventBus) {
    this._engine = audioEngine;
    this._eventBus = eventBus;
    this._ctx = audioEngine.context;

    this._partials = [];
    this._filter = null;
    this._filterLfo = null;
    this._filterLfoGain = null;
    this._satInput = null;
    this._saturator = null;
    this._satOutput = null;
    this._outputGain = null;
    this._baseFreq = CONFIG.DRONE_BASE_FREQ_MIN;
    this._filterBaseCutoff = 800;
    this._activeLevel = 2; // tier iniziale, poi pilotato dal DataSonifier
    this._started = false;

    this._build();
    this._setupEvents();
  }

  _build() {
    const ctx = this._ctx;

    // Output gain
    this._outputGain = ctx.createGain();
    this._outputGain.gain.value = CONFIG.DRONE_VOLUME_DEFAULT;
    this._outputGain.connect(this._engine.dronesBus);

    // Lowpass + LFO che lo fa respirare (depth proporzionale al cutoff base)
    this._filter = ctx.createBiquadFilter();
    this._filter.type = 'lowpass';
    this._filter.frequency.value = this._filterBaseCutoff;
    this._filter.Q.value = CONFIG.DRONE_FILTER_Q;
    this._filter.connect(this._outputGain);

    this._filterLfo = ctx.createOscillator();
    this._filterLfo.type = 'sine';
    this._filterLfo.frequency.value = CONFIG.DRONE_FILTER_LFO.freq;
    this._filterLfoGain = ctx.createGain();
    this._filterLfoGain.gain.value = this._filterBaseCutoff * CONFIG.DRONE_FILTER_LFO.depthRatio;
    this._filterLfo.connect(this._filterLfoGain);
    this._filterLfoGain.connect(this._filter.frequency);

    // Saturazione leggera pre-filtro: preGain → tanh → compensazione 1/preGain.
    // tanh'(0) = 1, quindi a basso livello la catena è trasparente.
    const drive = CONFIG.DRONE_SATURATION_DRIVE;
    this._satInput = ctx.createGain();
    this._satInput.gain.value = drive;
    this._saturator = ctx.createWaveShaper();
    this._saturator.curve = this._buildTanhCurve();
    this._saturator.oversample = '2x';
    this._satOutput = ctx.createGain();
    this._satOutput.gain.value = 1 / drive;
    this._satInput.connect(this._saturator);
    this._saturator.connect(this._satOutput);
    this._satOutput.connect(this._filter);

    const { voices, detuneCents, panSpread } = CONFIG.DRONE_UNISON;

    for (let p = 0; p < CONFIG.DRONE_PARTIALS.length; p++) {
      const partial = CONFIG.DRONE_PARTIALS[p];
      const lfoConfig = CONFIG.DRONE_LFO[p % CONFIG.DRONE_LFO.length];
      const baseGainLinear = Math.pow(10, partial.gainDB / 20);
      const active = partial.tier <= this._activeLevel;

      // Gain di gruppo del parziale: attivazione tier + base per l'AM
      const groupGain = ctx.createGain();
      groupGain.gain.value = active ? baseGainLinear : 0;
      groupGain.connect(this._satInput);

      // Respiro di ampiezza: LFO → amGain → groupGain.gain (±depth·base).
      // amGain segue l'attivazione del parziale (0 quando spento).
      const amLfo = ctx.createOscillator();
      amLfo.type = 'sine';
      amLfo.frequency.value = CONFIG.DRONE_AM.freqs[p % CONFIG.DRONE_AM.freqs.length];
      const amGain = ctx.createGain();
      amGain.gain.value = active ? baseGainLinear * CONFIG.DRONE_AM.depth : 0;
      amLfo.connect(amGain);
      amGain.connect(groupGain.gain);

      // Vibrato microtonale condiviso dalle voci del parziale (in cents,
      // via detune: indipendente dalla frequenza, niente ricalcoli).
      // Leggero scarto di frequenza per parziale per decorrelare i cicli.
      const vibratoLfo = ctx.createOscillator();
      vibratoLfo.type = 'sine';
      vibratoLfo.frequency.value = lfoConfig.freq * (1 + p * 0.07);
      const vibratoGain = ctx.createGain();
      vibratoGain.gain.value = lfoConfig.cents;
      vibratoLfo.connect(vibratoGain);

      // Voci in unison: offset simmetrici di detune e pan, gain 1/nVoci
      // così la somma resta al livello del parziale singolo.
      const oscillators = [];
      const nVoices = partial.unison ? voices : 1;
      for (let v = 0; v < nVoices; v++) {
        const spread = nVoices > 1 ? (v / (nVoices - 1)) * 2 - 1 : 0;

        const osc = ctx.createOscillator();
        osc.type = partial.type;
        osc.frequency.value = this._baseFreq * partial.ratio;
        osc.detune.value = spread * detuneCents;
        vibratoGain.connect(osc.detune);

        const voiceGain = ctx.createGain();
        voiceGain.gain.value = 1 / nVoices;

        const panner = ctx.createStereoPanner();
        panner.pan.value = spread * panSpread;

        osc.connect(voiceGain);
        voiceGain.connect(panner);
        panner.connect(groupGain);
        oscillators.push(osc);
      }

      this._partials.push({
        config: partial,
        baseGainLinear,
        oscillators,
        groupGain,
        amLfo,
        amGain,
        vibratoLfo,
        vibratoGain,
      });
    }
  }

  /**
   * Curva tanh pura (non normalizzata: il massimo tanh(1) ≈ 0.76 fa da
   * soffitto). Con preGain <= 0.45 la somma dei parziali resta nel dominio
   * [-1, 1] del WaveShaper.
   */
  _buildTanhCurve() {
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x);
    }
    return curve;
  }

  /**
   * Start all oscillators and LFOs. Safe to call multiple times.
   */
  start() {
    if (this._started) return;
    this._started = true;
    const now = this._ctx.currentTime;
    this._filterLfo.start(now);
    for (const p of this._partials) {
      p.amLfo.start(now);
      p.vibratoLfo.start(now);
      for (const osc of p.oscillators) osc.start(now);
    }
  }

  /**
   * Set base frequency with exponential ramp.
   * Il detune (unison + vibrato) è in cents e non dipende dalla frequenza:
   * basta rampare le frequenze degli oscillatori.
   * @param {number} freq - Target frequency in Hz
   * @param {number} transitionTime - Ramp duration in seconds
   */
  setBaseFrequency(freq, transitionTime = 4) {
    this._baseFreq = freq;
    const now = this._ctx.currentTime;

    for (const p of this._partials) {
      const targetFreq = Math.max(freq * p.config.ratio, 0.01);
      for (const osc of p.oscillators) {
        osc.frequency.cancelScheduledValues(now);
        osc.frequency.setValueAtTime(osc.frequency.value, now);
        osc.frequency.exponentialRampToValueAtTime(targetFreq, now + transitionTime);
      }
    }
  }

  /**
   * Set spectral density tier (1-4): accende i parziali con tier <= count.
   * Fades partials in/out smoothly (gain di gruppo + depth dell'AM).
   * @param {number} count - Tier level (1-4)
   * @param {number} transitionTime - Ramp duration in seconds
   */
  setActiveHarmonics(count, transitionTime = 4) {
    count = Math.max(1, Math.min(4, Math.round(count)));
    this._activeLevel = count;
    const now = this._ctx.currentTime;

    for (const p of this._partials) {
      const active = p.config.tier <= count;
      const gainTarget = active ? p.baseGainLinear : 0;
      const amTarget = active ? p.baseGainLinear * CONFIG.DRONE_AM.depth : 0;

      p.groupGain.gain.cancelScheduledValues(now);
      p.groupGain.gain.setValueAtTime(p.groupGain.gain.value, now);
      p.groupGain.gain.linearRampToValueAtTime(gainTarget, now + transitionTime);

      p.amGain.gain.cancelScheduledValues(now);
      p.amGain.gain.setValueAtTime(p.amGain.gain.value, now);
      p.amGain.gain.linearRampToValueAtTime(amTarget, now + transitionTime);
    }
  }

  /**
   * Set lowpass filter cutoff with ramp.
   * La depth dell'LFO del filtro segue il nuovo cutoff (proporzionale).
   * @param {number} freq - Cutoff frequency in Hz
   * @param {number} transitionTime - Ramp duration in seconds
   */
  setFilterCutoff(freq, transitionTime = 3) {
    const now = this._ctx.currentTime;
    const target = Math.max(freq, 20);
    this._filterBaseCutoff = target;

    this._filter.frequency.cancelScheduledValues(now);
    this._filter.frequency.setValueAtTime(this._filter.frequency.value, now);
    this._filter.frequency.exponentialRampToValueAtTime(target, now + transitionTime);

    const depthTarget = target * CONFIG.DRONE_FILTER_LFO.depthRatio;
    this._filterLfoGain.gain.cancelScheduledValues(now);
    this._filterLfoGain.gain.setValueAtTime(this._filterLfoGain.gain.value, now);
    this._filterLfoGain.gain.linearRampToValueAtTime(depthTarget, now + transitionTime);
  }

  /**
   * Set output volume with ramp.
   * Short transitionTime (≤ 0.2s) uses setTargetAtTime to avoid zipper noise
   * when called every render frame.
   */
  setVolume(volume, transitionTime = 3) {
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
    this._eventBus.on('audio:droneBaseFrequency', (freq) => {
      this.setBaseFrequency(freq, 4);
    });

    this._eventBus.on('audio:droneHarmonics', (count) => {
      this.setActiveHarmonics(count, 4);
    });

    this._eventBus.on('audio:droneFilterCutoff', (freq) => {
      this.setFilterCutoff(freq, 3);
    });

    this._eventBus.on('audio:droneVolume', (vol) => {
      this.setVolume(vol, 3);
    });
  }

  dispose() {
    const stop = (node) => {
      try { node.stop(); } catch (e) { /* already stopped */ }
      node.disconnect();
    };
    for (const p of this._partials) {
      for (const osc of p.oscillators) stop(osc);
      stop(p.amLfo);
      stop(p.vibratoLfo);
      p.vibratoGain.disconnect();
      p.amGain.disconnect();
      p.groupGain.disconnect();
    }
    stop(this._filterLfo);
    this._filterLfoGain.disconnect();
    this._satInput.disconnect();
    this._saturator.disconnect();
    this._satOutput.disconnect();
    this._filter.disconnect();
    this._outputGain.disconnect();
  }
}
