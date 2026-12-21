/**
 * ClimateHUD, overlay with climate data, always visible.
 * Black background, white text, top-left corner.
 * Shared across all modes.
 */
export class ClimateHUD {
  constructor() {
    this._el = document.createElement('div');
    this._el.style.cssText = `
      position: fixed; top: 20px; left: 20px; z-index: 56;
      background: rgba(0, 0, 0, 0.85);
      padding: 14px 18px;
      border-radius: 4px;
      font-family: var(--font-data, monospace);
      font-size: 0.75rem;
      line-height: 1.8;
      color: rgba(255, 255, 255, 0.85);
      pointer-events: none;
      min-width: 170px;
    `;
    document.body.appendChild(this._el);
  }

  update(displayData) {
    if (!displayData || !this._el) return;
    const sign = displayData.temperature >= 0 ? '+' : '';
    const sectionName = displayData.sectionName || '';
    const sectionNameEn = displayData.sectionNameEn || '';
    const sectionLabel = sectionNameEn && sectionNameEn !== sectionName
      ? `${sectionName} \u00b7 ${sectionNameEn}`
      : sectionName;
    const year = displayData.year || '';
    this._el.innerHTML =
      (sectionLabel ? `<div style="font-size: 0.6rem; color: rgba(255,255,255,0.4); text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 4px;">${sectionLabel}</div>` : '') +
      (year ? `<div style="font-size: 1.1rem; color: rgba(255,255,255,0.7); margin-bottom: 6px;">${Math.floor(year)}</div>` : '') +
      `${sign}${displayData.temperature.toFixed(2)}\u00b0C<br>` +
      `${displayData.co2.toFixed(0)} ppm CO\u2082<br>` +
      `${displayData.seaIce.toFixed(1)}M km\u00b2 ghiacci \u00b7 sea ice<br>` +
      `${displayData.seaLevel >= 0 ? '+' : ''}${displayData.seaLevel.toFixed(0)} mm livello mare \u00b7 sea level`;
  }

  setCustomHTML(html) {
    if (this._el) this._el.innerHTML = html;
  }

  dispose() {
    if (this._el) this._el.remove();
    this._el = null;
  }
}
