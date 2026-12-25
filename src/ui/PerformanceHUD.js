import { Timeline } from '../core/Timeline.js';

/**
 * Debug HUD for Performance Mode, visible only when toggled (H key).
 * Shows section, FPS, MIDI, scan position, audio params.
 */
export class PerformanceHUD {
  constructor(eventBus) {
    this._eventBus = eventBus;
    this._el = null;
    this._visible = false;
    this._midiDevice = 'No MIDI';

    this._build();

    this._unsubscribe = [
      this._eventBus.on('midi:connected', (name) => { this._midiDevice = name; }),
      this._eventBus.on('midi:disconnected', () => { this._midiDevice = 'No MIDI'; }),
    ];
  }

  _build() {
    this._el = document.createElement('pre');
    this._el.style.cssText = `
      position: fixed; bottom: 16px; left: 16px; z-index: 80;
      max-width: calc(100vw - 32px); white-space: pre-wrap;
      font-family: var(--font-data); font-size: 11px;
      color: var(--color-data); opacity: 0;
      pointer-events: none; line-height: 1.6;
      text-shadow: 0 0 6px rgba(0,0,0,0.6);
      background: rgba(10, 10, 15, 0.6);
      padding: 12px 16px; border-radius: 8px;
      backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
      transition: opacity 300ms ease;
    `;
    document.body.appendChild(this._el);
  }

  toggle() {
    this._visible = !this._visible;
    this._el.style.opacity = this._visible ? '0.75' : '0';
  }

  update(data) {
    if (!this._visible) return;

    const section = Timeline.SECTIONS[data.sectionIndex];
    const sectionTime = Math.floor(data.sectionProgress * section.duration);
    const sectionDur = section.duration;
    const mm = String(Math.floor(sectionTime / 60)).padStart(2, '0');
    const ss = String(sectionTime % 60).padStart(2, '0');
    const dm = String(Math.floor(sectionDur / 60)).padStart(2, '0');
    const ds = String(sectionDur % 60).padStart(2, '0');

    const recLabel = data.isRecording ? '  ⏺ REC' : '';

    const bpm = data.bpm != null ? Math.round(data.bpm) : null;
    const pat = data.pattern || '-';
    const patState = data.patternPlaying ? '▶' : '■';
    const intLabel = data.intensity != null ? `Int: ${(data.intensity * 100).toFixed(0)}%` : null;

    const pulseLine = bpm != null
      ? `\nBPM: ${bpm}  |  Pattern: ${pat} ${patState}  |  ${intLabel || ''}`
      : '';

    this._el.textContent =
      `S${data.sectionIndex + 1} ${section.name.toUpperCase()}  ${mm}:${ss} / ${dm}:${ds}${recLabel}\n` +
      `FPS: ${data.fps || '--'}  |  MIDI: ${this._midiDevice}\n` +
      `Scan: ${data.scanX?.toFixed(2) || '--'}, ${data.scanY?.toFixed(2) || '--'}  |  ` +
      `Density: ${data.density?.toFixed(1) || '--'}/s  |  Spread: ${data.pitchSpread?.toFixed(0) || '--'}¢` +
      pulseLine;
  }

  dispose() {
    this._unsubscribe.forEach((off) => off());
    this._el?.remove();
  }
}
