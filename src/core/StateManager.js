/**
 * Reactive global state with Observer pattern.
 * Emits 'state:<key>' events on changes via EventBus.
 */
export class StateManager {
  constructor(eventBus) {
    this._eventBus = eventBus;
    this._state = {
      // App state
      mode: 'exploration',       // 'performance' | 'exploration'
      currentSection: 0,         // 0-4
      sectionProgress: 0,        // 0-1 within current section
      globalProgress: 0,         // 0-1 across entire composition
      isLoading: true,
      isPlaying: false,

      // Visual parameters
      displacementIntensity: 0.3,
      dissolveProgress: 0,
      grainIntensity: 0.04,

      // Climate data (normalized for shaders)
      temperatureAnomaly: 0,     // raw anomaly value
      co2Level: 0,               // 0-1 normalized
      iceExtent: 1,              // 0-1 normalized
      seaLevel: 0,               // 0-1 normalized

      // Interaction
      scanPosition: { x: 0.5, y: 0.5 },
      interactionLevel: 0,       // 0-1, how much the user is interacting

      // Audio (Phase 2)
      audioLevel: 0,
      grainDensity: 10,

      // Performance
      fps: 60,
      reducedQuality: false,
    };
  }

  get(key) {
    return this._state[key];
  }

  set(key, value) {
    const old = this._state[key];
    if (old === value) return;
    this._state[key] = value;
    this._eventBus.emit(`state:${key}`, { value, old });
  }

  /**
   * Update multiple keys at once, emitting events for each change.
   */
  update(changes) {
    for (const [key, value] of Object.entries(changes)) {
      this.set(key, value);
    }
  }

  getAll() {
    return { ...this._state };
  }
}
