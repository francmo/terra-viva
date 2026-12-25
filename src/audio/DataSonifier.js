import { CONFIG } from '../config.js';

/**
 * Sonification of climate data as compositional macro-form.
 *
 * Does NOT generate sound directly, modulates parameters of other modules
 * via EventBus based on climate data for the current section.
 *
 * Mapping:
 *   Temperature anomaly → drone base frequency (55-220Hz)
 *   CO₂ concentration   → drone harmonics count (2-4 active oscillators)
 *   Sea ice extent      → granular volume (inverted: less ice = louder)
 *   Sea level           → reverb wet/dry mix (higher = more submerged)
 *
 * All transitions use slow ramps (3-5 seconds) for smooth changes.
 */
export class DataSonifier {
  constructor(audioEngine, eventBus, climateData) {
    this._engine = audioEngine;
    this._eventBus = eventBus;
    this._climateData = climateData;

    // Parametri che il performer tiene dal controller MIDI (Performance Live)
    this.held = new Set();

    // Cache last emitted values to avoid redundant events
    this._lastValues = {
      droneBaseFrequency: -1,
      droneHarmonics: -1,
      granularVolume: -1,
      reverbWet: -1,
      reverbDry: -1,
      droneVolume: -1,
      granularBusVolume: -1,
    };
  }

  /**
   * Update audio parameters based on climate data for current section and progress.
   * Legacy method, prefer updateByYear() with Timeline integration.
   *
   * @param {number} sectionIndex - Current section (0-4)
   * @param {number} progress - Progress within section (0-1)
   */
  update(sectionIndex, progress) {
    if (!this._climateData) return;

    const section = CONFIG.SECTIONS[sectionIndex];
    const [yearStart, yearEnd] = section.yearRange;
    const currentYear = yearStart + (yearEnd - yearStart) * progress;
    this._updateForYear(currentYear, sectionIndex);
  }

  /**
   * Update audio parameters from a pre-computed year (from Timeline).
   * Handles climate→audio mapping without section volume management
   * (volumes come from Timeline character params instead).
   *
   * @param {number} year - Interpolated climate year
   */
  updateByYear(year) {
    if (!this._climateData) return;
    this._updateForYear(year, -1);
  }

  _updateForYear(currentYear, sectionIndex) {
    // --- Temperature → drone base frequency ---
    // Scala della mappatura: -0,17 °C → 55 Hz, +1,48 °C → 220 Hz. Con GISTEMP v4 il
    // valore più alto della serie è +1,28 °C (2024), cioè 200 Hz.
    const temp = this._interpolate(this._climateData.temperature.yearly, currentYear);
    const tempNorm = Math.max(0, Math.min(1, (temp - (-0.17)) / (1.48 - (-0.17))));
    const droneFreq = CONFIG.DRONE_BASE_FREQ_MIN +
      tempNorm * (CONFIG.DRONE_BASE_FREQ_MAX - CONFIG.DRONE_BASE_FREQ_MIN);
    this._emit('audio:droneBaseFrequency', 'droneBaseFrequency', droneFreq, 1);

    // --- CO₂ → drone harmonics count ---
    // 315ppm → 2 harmonics, 427ppm → 4 harmonics (all 4 oscillators)
    const co2 = this._interpolate(this._climateData.co2.yearly, currentYear);
    const co2Norm = Math.max(0, Math.min(1, (co2 - 315) / (427 - 315)));
    const harmonics = 2 + co2Norm * 2; // 2 to 4
    this._emit('audio:droneHarmonics', 'droneHarmonics', Math.round(harmonics), 0.5);

    // --- Sea ice → granular volume (inverted) ---
    // Media di settembre: 7.05 M km² → volume 0.1 (quiet), 3.0 M km² → volume 1.0 (loud)
    const ice = this._interpolate(this._climateData.seaIce.september_mean, currentYear);
    const iceNorm = Math.max(0, Math.min(1, (ice - 3.0) / (7.05 - 3.0)));
    const granVol = 0.1 + (1 - iceNorm) * 0.9;
    if (!this.held.has('mix')) this._emit('audio:granularVolume', 'granularVolume', granVol, 2);

    // --- Sea level → reverb wet/dry ---
    // 0mm → dry 0.8 / wet 0.2, 110mm → dry 0.3 / wet 0.7
    const seaLevel = this._interpolate(this._climateData.seaLevel.yearly, currentYear);
    const seaNorm = Math.max(0, Math.min(1, seaLevel / 110));
    const wet = 0.2 + seaNorm * 0.5;
    const dry = 0.8 - seaNorm * 0.5;
    if (!this.held.has('reverb')) this._emitReverbMix(wet, dry);

    // --- Temperature → filter cutoff (cold=dark, warm=bright) ---
    // -0.17 → 300Hz (dark), 1.48 → 4000Hz (bright)
    const filterCutoff = 300 * Math.pow(4000 / 300, tempNorm);
    this._emit('audio:droneFilterCutoff', 'droneFilterCutoff', filterCutoff, 1);

    // --- Section mix (drone/granular balance) --- only for legacy update()
    if (sectionIndex >= 0) {
      const mix = CONFIG.SECTION_MIX[sectionIndex];
      if (mix) {
        this._emit('audio:droneVolume', 'droneVolume', mix.drones * CONFIG.DRONE_VOLUME_DEFAULT, 2);
        this._emit('audio:granularBusVolume', 'granularBusVolume', mix.granular, 2);
      }
    }
  }

  /**
   * Emit event only if value changed meaningfully (threshold to reduce bus noise).
   */
  _emit(event, cacheKey, value, threshold) {
    const last = this._lastValues[cacheKey];
    if (last === -1 || Math.abs(value - last) > threshold * 0.01) {
      this._lastValues[cacheKey] = value;
      this._eventBus.emit(event, value);
    }
  }

  _emitReverbMix(wet, dry) {
    const lastWet = this._lastValues.reverbWet;
    if (lastWet === -1 || Math.abs(wet - lastWet) > 0.005) {
      this._lastValues.reverbWet = wet;
      this._lastValues.reverbDry = dry;
      this._engine.setReverbMix(wet, dry, 4);
    }
  }

  /**
   * Linear interpolation of yearly data.
   */
  _interpolate(dataArray, targetYear) {
    if (!dataArray || dataArray.length === 0) return 0;

    let before = dataArray[0];
    let after = dataArray[dataArray.length - 1];

    if (targetYear <= before.year) return before.value;
    if (targetYear >= after.year) return after.value;

    for (let i = 0; i < dataArray.length - 1; i++) {
      if (dataArray[i].year <= targetYear && dataArray[i + 1].year >= targetYear) {
        before = dataArray[i];
        after = dataArray[i + 1];
        break;
      }
    }

    if (before.year === after.year) return before.value;
    const t = (targetYear - before.year) / (after.year - before.year);
    return before.value + (after.value - before.value) * t;
  }
}
