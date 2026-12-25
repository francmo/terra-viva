/**
 * Compositional timeline for Terra Viva.
 *
 * Manages the 5-section structure, interpolates character parameters
 * with easeInOutCubic during transitions, tracks climate data year,
 * and emits events for all modules to consume.
 */

const SECTIONS = [
  {
    id: 'equilibrium',
    name: 'Equilibrio',
    nameEn: 'Equilibrium',
    duration: 60,
    imageSet: 'ice',
    dataRange: { yearStart: 1950, yearEnd: 1979 },
    dissolveDirection: 0,  // bottom-up
    character: {
      // Audio, granulare
      granularDensityScale: 0.05,
      granularVolume: 0.08,
      pitchSpread: 20,
      grainDurationScale: 3.5,
      grainOverlap: 0.8,
      grainAttackRelease: 0.9,
      fmDepthScale: 0.0,
      pitchQuantize: true,
      jitter: 0.8,
      // Audio, droni e mix
      droneVolume: 0.8,
      reverbWet: 0.25,
      // Audio, pulse (tick sub rado, quasi impercettibile)
      pulseVolume: 0.1,
      pulseBpm: 48,
      // Visual
      displacementIntensity: 0.08,
      colorShiftIntensity: 0.0,
      dissolveSpeed: 0.0,
      textFrequency: 25,
      scanSpeed: 0.15,
    },
  },
  {
    id: 'signals',
    name: 'Segnali',
    nameEn: 'Signals',
    duration: 60,
    imageSet: 'forests',
    dataRange: { yearStart: 1980, yearEnd: 1999 },
    dissolveDirection: 1,  // radial
    character: {
      granularDensityScale: 0.2,
      granularVolume: 0.3,
      pitchSpread: 100,
      grainDurationScale: 2.0,
      grainOverlap: 0.6,
      grainAttackRelease: 0.7,
      fmDepthScale: 0.3,
      pitchQuantize: true,
      jitter: 0.6,
      droneVolume: 0.6,
      reverbWet: 0.3,
      pulseVolume: 0.3,
      pulseBpm: 72,
      displacementIntensity: 0.2,
      colorShiftIntensity: 0.2,
      dissolveSpeed: 0.0,
      textFrequency: 20,
      scanSpeed: 0.3,
    },
  },
  {
    id: 'acceleration',
    name: 'Accelerazione',
    nameEn: 'Acceleration',
    duration: 75,
    imageSet: 'oceans',
    dataRange: { yearStart: 2000, yearEnd: 2019 },
    dissolveDirection: 2,  // chaotic
    character: {
      granularDensityScale: 0.55,
      granularVolume: 0.65,
      pitchSpread: 400,
      grainDurationScale: 1.0,
      grainOverlap: 0.4,
      grainAttackRelease: 0.4,
      fmDepthScale: 0.8,
      pitchQuantize: false,
      jitter: 0.3,
      droneVolume: 0.5,
      reverbWet: 0.45,
      pulseVolume: 0.4,
      pulseBpm: 84,
      displacementIntensity: 0.45,
      colorShiftIntensity: 0.5,
      dissolveSpeed: 0.3,
      textFrequency: 15,
      scanSpeed: 0.55,
    },
  },
  {
    id: 'crisis',
    name: 'Crisi',
    nameEn: 'Crisis',
    duration: 60,
    imageSet: 'cities',
    dataRange: { yearStart: 2020, yearEnd: 2025 },
    dissolveDirection: 2,  // chaotic
    character: {
      granularDensityScale: 1.0,
      granularVolume: 1.0,
      pitchSpread: 1000,
      grainDurationScale: 0.4,
      grainOverlap: 0.15,
      grainAttackRelease: 0.1,
      fmDepthScale: 1.8,
      pitchQuantize: false,
      jitter: 0.1,
      droneVolume: 0.4,
      reverbWet: 0.55,
      pulseVolume: 0.55,
      pulseBpm: 100,
      displacementIntensity: 0.85,
      colorShiftIntensity: 0.8,
      dissolveSpeed: 0.6,
      textFrequency: 10,
      scanSpeed: 0.85,
    },
  },
  {
    id: 'listening',
    name: 'Ascolto',
    nameEn: 'Listening',
    duration: 45,
    imageSet: 'atmosphere',
    dataRange: { yearStart: 2025, yearEnd: 2025 },
    dissolveDirection: 3,  // top-down
    character: {
      granularDensityScale: 0.03,
      granularVolume: 0.15,
      pitchSpread: 10,
      grainDurationScale: 4.0,
      grainOverlap: 0.9,
      grainAttackRelease: 1.0,
      fmDepthScale: 0.0,
      pitchQuantize: true,
      jitter: 1.0,
      droneVolume: 0.3,
      reverbWet: 0.7,
      pulseVolume: 0.08,
      pulseBpm: 40,
      displacementIntensity: 0.12,
      colorShiftIntensity: 0.3,
      dissolveSpeed: 0.0,
      textFrequency: 30,
      scanSpeed: 0.1,
    },
  },
];

const TOTAL_DURATION = SECTIONS.reduce((sum, s) => sum + s.duration, 0);
const TRANSITION_DURATION = 5.0; // seconds for parameter crossfade

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class Timeline {
  constructor(eventBus, climateData) {
    this._eventBus = eventBus;
    this._climateData = climateData;

    // Playback state
    this._currentTime = 0;
    this._isPlaying = true;
    this._sectionIndex = 0;
    this._sectionProgress = 0;

    // Transition state
    this._isTransitioning = false;
    this._transitionElapsed = 0;
    this._fromCharacter = null;
    this._toCharacter = null;

    // Current interpolated character (the output)
    this._currentCharacter = { ...SECTIONS[0].character };

    // Pitch spread overshoot state (timbric crossfade arc)
    this._pitchSpreadArc = 0;

    // Pre-dissolve flag (fires 2s before section end)
    this._preTransitionEmitted = false;

    // Performance Live: la sezione scelta si svolge fino in fondo e poi resta
    // lì, il passaggio alla successiva lo decide il performer.
    this.holdSection = false;
  }

  static get SECTIONS() { return SECTIONS; }
  static get TOTAL_DURATION() { return TOTAL_DURATION; }

  /**
   * Update timeline by deltaTime seconds. Call every frame.
   */
  update(deltaTime) {
    if (!this._isPlaying) return;

    this._currentTime += deltaTime;
    let held = false;
    if (this.holdSection) {
      const end = this._sectionStart(this._sectionIndex) + SECTIONS[this._sectionIndex].duration;
      held = this._currentTime >= end - 0.001;
      if (held) this._currentTime = end - 0.001;
    }
    if (this._currentTime > TOTAL_DURATION) {
      this._currentTime = TOTAL_DURATION;
      this._isPlaying = false;
    }

    // Determine section
    let accumulated = 0;
    let newSection = 0;
    let sectionLocalTime = 0;

    for (let i = 0; i < SECTIONS.length; i++) {
      if (this._currentTime < accumulated + SECTIONS[i].duration) {
        newSection = i;
        sectionLocalTime = this._currentTime - accumulated;
        break;
      }
      accumulated += SECTIONS[i].duration;
      if (i === SECTIONS.length - 1) {
        newSection = i;
        sectionLocalTime = SECTIONS[i].duration;
      }
    }

    this._sectionProgress = held ? 1 : Math.min(sectionLocalTime / SECTIONS[newSection].duration, 1);

    // Pre-dissolve: emit 2s before section end for early visual transition
    if (!this.holdSection && newSection === this._sectionIndex && this._sectionIndex < SECTIONS.length - 1) {
      const timeToEnd = SECTIONS[this._sectionIndex].duration - sectionLocalTime;
      if (timeToEnd <= 2.0 && !this._preTransitionEmitted) {
        this._preTransitionEmitted = true;
        const nextIndex = this._sectionIndex + 1;
        this._eventBus.emit('timeline:preTransition', {
          toSection: nextIndex,
          dissolveDirection: SECTIONS[nextIndex].dissolveDirection,
        });
      }
    }

    // Section change?
    if (newSection !== this._sectionIndex) {
      this._preTransitionEmitted = false;
      const from = this._sectionIndex;
      this._sectionIndex = newSection;
      this._startTransition(from, newSection);
    }

    // Update transition interpolation
    if (this._isTransitioning) {
      this._transitionElapsed += deltaTime;
      const t = Math.min(this._transitionElapsed / TRANSITION_DURATION, 1);
      const eased = easeInOutCubic(t);
      this._interpolateCharacter(eased);

      // Pitch spread overshoot arc: rises 50% above target at t=0.3, then settles
      const arcT = t;
      const overshoot = Math.sin(arcT * Math.PI) * 0.5;
      this._pitchSpreadArc = overshoot;

      if (t >= 1) {
        this._isTransitioning = false;
        this._pitchSpreadArc = 0;
      }
    }

    // Compute current climate year
    const section = SECTIONS[this._sectionIndex];
    const { yearStart, yearEnd } = section.dataRange;
    const currentYear = yearStart === yearEnd
      ? yearStart
      : yearStart + (yearEnd - yearStart) * this._sectionProgress;

    // Emit update
    this._eventBus.emit('timeline:update', {
      currentTime: this._currentTime,
      sectionIndex: this._sectionIndex,
      sectionProgress: this._sectionProgress,
      globalProgress: this._currentTime / TOTAL_DURATION,
      currentYear,
      section,
    });
  }

  _startTransition(fromIndex, toIndex) {
    this._isTransitioning = true;
    this._transitionElapsed = 0;
    this._fromCharacter = { ...this._currentCharacter };
    this._toCharacter = { ...SECTIONS[toIndex].character };

    this._eventBus.emit('timeline:sectionChange', {
      fromSection: fromIndex,
      toSection: toIndex,
      dissolveDirection: SECTIONS[toIndex].dissolveDirection,
    });
  }

  _interpolateCharacter(t) {
    const from = this._fromCharacter;
    const to = this._toCharacter;
    const ch = this._currentCharacter;

    for (const key of Object.keys(to)) {
      if (typeof to[key] === 'number' && typeof from[key] === 'number') {
        ch[key] = from[key] + (to[key] - from[key]) * t;
      } else if (typeof to[key] === 'boolean') {
        // Booleans snap to target at midpoint of transition
        ch[key] = t >= 0.5 ? to[key] : from[key];
      }
    }
  }

  /**
   * Get current interpolated character parameters.
   */
  getCurrentCharacter() {
    const ch = { ...this._currentCharacter };
    // Apply pitch spread arc overshoot
    if (this._pitchSpreadArc > 0) {
      ch.pitchSpread *= (1 + this._pitchSpreadArc);
    }
    return ch;
  }

  /**
   * Get current interpolated climate data values.
   */
  getCurrentClimateData() {
    if (!this._climateData) return null;

    const section = SECTIONS[this._sectionIndex];
    const { yearStart, yearEnd } = section.dataRange;
    const year = yearStart === yearEnd
      ? yearStart
      : yearStart + (yearEnd - yearStart) * this._sectionProgress;

    const temp = this._interpolate(this._climateData.temperature.yearly, year);
    const co2 = this._interpolate(this._climateData.co2.yearly, year);
    const ice = this._interpolate(this._climateData.seaIce.september_mean, year);
    const sea = this._interpolate(this._climateData.seaLevel.yearly, year);

    return { year, temp, co2, ice, sea };
  }

  /**
   * Get formatted data for DataHUD display.
   */
  getDisplayData() {
    const climate = this.getCurrentClimateData();
    const section = SECTIONS[this._sectionIndex];
    return {
      sectionIndex: this._sectionIndex,
      sectionName: section.name,
      sectionNameEn: section.nameEn || '',
      sectionId: section.id,
      year: climate ? Math.round(climate.year) : 0,
      temperature: climate ? climate.temp : 0,
      co2: climate ? climate.co2 : 0,
      seaIce: climate ? climate.ice : 0,
      seaLevel: climate ? climate.sea : 0,
      globalProgress: this._currentTime / TOTAL_DURATION,
      isPlaying: this._isPlaying,
    };
  }

  // ─── Playback control ──────────────────────────────────────────

  play() {
    this._isPlaying = true;
  }

  pause() {
    this._isPlaying = false;
  }

  togglePlayPause() {
    this._isPlaying = !this._isPlaying;
    return this._isPlaying;
  }

  /**
   * Jump to a section. Triggers transition from current state.
   */
  goToSection(index) {
    if (index < 0 || index >= SECTIONS.length) return;
    if (index === this._sectionIndex && !this._isTransitioning) return;

    this._currentTime = this._sectionStart(index);
    this._sectionProgress = 0;
    this._preTransitionEmitted = false;

    const from = this._sectionIndex;
    this._sectionIndex = index;
    this._startTransition(from, index);
    this._isPlaying = true;
  }

  /**
   * Back to the first instant, paused, with no transition pending.
   */
  reset() {
    this._isPlaying = false;
    this._currentTime = 0;
    this._sectionIndex = 0;
    this._sectionProgress = 0;
    this._isTransitioning = false;
    this._transitionElapsed = 0;
    this._pitchSpreadArc = 0;
    this._preTransitionEmitted = false;
    this.holdSection = false;
    this._currentCharacter = { ...SECTIONS[0].character };
  }

  /**
   * Seek by delta seconds (positive or negative).
   */
  seek(deltaSeconds) {
    this._currentTime = Math.max(0, Math.min(TOTAL_DURATION, this._currentTime + deltaSeconds));
    this._preTransitionEmitted = false;

    // Recalculate section from new time
    let accumulated = 0;
    for (let i = 0; i < SECTIONS.length; i++) {
      if (this._currentTime < accumulated + SECTIONS[i].duration) {
        if (i !== this._sectionIndex) {
          const from = this._sectionIndex;
          this._sectionIndex = i;
          this._startTransition(from, i);
        }
        this._sectionProgress = (this._currentTime - accumulated) / SECTIONS[i].duration;
        break;
      }
      accumulated += SECTIONS[i].duration;
    }
  }

  get currentTime() { return this._currentTime; }
  get sectionIndex() { return this._sectionIndex; }
  get isPlaying() { return this._isPlaying; }

  // ─── Helpers ───────────────────────────────────────────────────

  /** Absolute start time (s) of a section. */
  _sectionStart(index) {
    return SECTIONS.slice(0, index).reduce((sum, s) => sum + s.duration, 0);
  }

  _interpolate(dataArray, targetYear) {
    if (!dataArray || dataArray.length === 0) return 0;

    if (targetYear <= dataArray[0].year) return dataArray[0].value;
    if (targetYear >= dataArray[dataArray.length - 1].year) return dataArray[dataArray.length - 1].value;

    for (let i = 0; i < dataArray.length - 1; i++) {
      if (dataArray[i].year <= targetYear && dataArray[i + 1].year >= targetYear) {
        const t = (targetYear - dataArray[i].year) / (dataArray[i + 1].year - dataArray[i].year);
        return dataArray[i].value + (dataArray[i + 1].value - dataArray[i].value) * t;
      }
    }
    return dataArray[dataArray.length - 1].value;
  }
}
