import { CONFIG } from '../config.js';

/**
 * Spatial mixer with slow auto-panning per bus and section-based volume management.
 *
 * Applies independent, very slow LFO panning to each audio bus
 * (frequencies < 0.02Hz, imperceptible as modulation, perceived as spatial drift).
 *
 * Manages relative volumes between drones and granular per composition section.
 */
export class SpatialMixer {
  constructor(audioEngine, eventBus) {
    this._engine = audioEngine;
    this._eventBus = eventBus;
    this._ctx = audioEngine.context;

    this._panners = [];
    this._panLFOs = [];
    this._panLFOGains = [];
    this._started = false;

    this._build();
    this._setupEvents();
  }

  _build() {
    const ctx = this._ctx;

    // Auto-panning for each bus: granular, drones, aux
    const buses = [
      { bus: this._engine.granularBus, lfoFreq: 0.013, depth: 0.4 },
      { bus: this._engine.dronesBus, lfoFreq: 0.008, depth: 0.2 },
      { bus: this._engine.auxBus, lfoFreq: 0.019, depth: 0.3 },
    ];

    for (const { bus, lfoFreq, depth } of buses) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = 0;

      // Inserimento reale nella catena: il bus era collegato direttamente
      // al mergeBus dell'engine; lo si reinstrada bus → panner → merge.
      // Toccare solo le USCITE del bus lascia intatti gli ingressi
      // (i moduli sorgente restano collegati al bus).
      bus.disconnect();
      bus.connect(panner);
      panner.connect(this._engine.mergeBus);

      // LFO for auto-panning
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = lfoFreq;

      const lfoGain = ctx.createGain();
      lfoGain.gain.value = depth;

      lfo.connect(lfoGain);
      lfoGain.connect(panner.pan);

      this._panners.push(panner);
      this._panLFOs.push(lfo);
      this._panLFOGains.push(lfoGain);
    }
  }

  /**
   * Start LFO oscillators. Safe to call multiple times.
   * Must be called after AudioContext is running.
   */
  start() {
    if (this._started) return;
    this._started = true;
    const now = this._ctx.currentTime;
    for (const lfo of this._panLFOs) {
      lfo.start(now);
    }
  }

  /**
   * Apply section mix volumes.
   * @param {number} sectionIndex - 0-4
   * @param {number} transitionTime - seconds
   */
  applySectionMix(sectionIndex, transitionTime = 4) {
    const mix = CONFIG.SECTION_MIX[sectionIndex];
    if (!mix) return;

    const now = this._ctx.currentTime;

    // Granular bus volume
    this._engine.granularBus.gain.cancelScheduledValues(now);
    this._engine.granularBus.gain.setValueAtTime(this._engine.granularBus.gain.value, now);
    this._engine.granularBus.gain.linearRampToValueAtTime(mix.granular, now + transitionTime);

    // Drones bus volume
    this._engine.dronesBus.gain.cancelScheduledValues(now);
    this._engine.dronesBus.gain.setValueAtTime(this._engine.dronesBus.gain.value, now);
    this._engine.dronesBus.gain.linearRampToValueAtTime(mix.drones, now + transitionTime);
  }

  _setupEvents() {
    // Listen for section changes
    this._eventBus.on('state:currentSection', ({ value }) => {
      this.applySectionMix(value, 4);
    });

    // Listen for granular bus volume from DataSonifier
    this._eventBus.on('audio:granularBusVolume', (vol) => {
      const now = this._ctx.currentTime;
      this._engine.granularBus.gain.cancelScheduledValues(now);
      this._engine.granularBus.gain.setValueAtTime(this._engine.granularBus.gain.value, now);
      this._engine.granularBus.gain.linearRampToValueAtTime(vol, now + 3);
    });
  }

  dispose() {
    for (const lfo of this._panLFOs) {
      try { lfo.stop(); } catch (e) { /* already stopped */ }
      lfo.disconnect();
    }
    for (const g of this._panLFOGains) g.disconnect();
    for (const p of this._panners) p.disconnect();
  }
}
