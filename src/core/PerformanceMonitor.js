import { CONFIG } from '../config.js';

/**
 * Tracks FPS with rolling average. Triggers quality reduction on sustained
 * low performance and restores quality when FPS recovers.
 */
export class PerformanceMonitor {
  constructor(eventBus, stateManager) {
    this._eventBus = eventBus;
    this._state = stateManager;
    this._frames = 0;
    this._lastTime = performance.now();
    this._fps = 60;

    // Rolling average (last 30 samples)
    this._fpsHistory = [];
    this._historySize = 30;

    // Watchdog
    this._lowFpsStart = 0;
    this._highFpsStart = 0;
  }

  tick() {
    this._frames++;
    const now = performance.now();
    const elapsed = now - this._lastTime;

    if (elapsed >= 1000) {
      this._fps = Math.round((this._frames * 1000) / elapsed);
      this._frames = 0;
      this._lastTime = now;

      // Rolling average
      this._fpsHistory.push(this._fps);
      if (this._fpsHistory.length > this._historySize) {
        this._fpsHistory.shift();
      }
      const avgFps = this._fpsHistory.reduce((a, b) => a + b, 0) / this._fpsHistory.length;
      this._state.set('fps', Math.round(avgFps));

      // Watchdog: sustained low FPS → reduce quality
      if (avgFps < 25) {
        if (!this._lowFpsStart) this._lowFpsStart = now;
        if (now - this._lowFpsStart > 3000 && !this._state.get('reducedQuality')) {
          this._state.set('reducedQuality', true);
          this._eventBus.emit('performance:reduce-quality');
          console.warn('[PerformanceMonitor] FPS < 25 for 3s, reducing quality');
        }
        this._highFpsStart = 0;
      } else {
        this._lowFpsStart = 0;

        // Watchdog: sustained high FPS → restore quality
        if (this._state.get('reducedQuality') && avgFps > 40) {
          if (!this._highFpsStart) this._highFpsStart = now;
          if (now - this._highFpsStart > 5000) {
            this._state.set('reducedQuality', false);
            this._eventBus.emit('performance:restore-quality');
            console.log('[PerformanceMonitor] FPS > 40 for 5s, restoring quality');
            this._highFpsStart = 0;
          }
        } else {
          this._highFpsStart = 0;
        }
      }
    }
  }

  get fps() {
    return this._fps;
  }
}
