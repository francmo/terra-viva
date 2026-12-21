/**
 * DataHUD, minimal climate data overlay.
 *
 * Shows current year, temperature anomaly, CO₂, sea ice extent,
 * and a 5-dot section indicator.
 */
export class DataHUD {
  constructor(eventBus) {
    this._eventBus = eventBus;
    this._visible = true;
    this._onSectionClick = null;

    this._buildDOM();
  }

  _buildDOM() {
    // Data panel (bottom-left)
    this._container = document.createElement('div');
    this._container.className = 'data-hud';

    this._yearEl = document.createElement('div');
    this._yearEl.className = 'data-hud__year';
    this._yearEl.textContent = '1950';

    this._valuesEl = document.createElement('div');
    this._valuesEl.className = 'data-hud__values';
    this._valuesEl.innerHTML = [
      '<div class="data-hud__value" data-key="temp">+0.00°C</div>',
      '<div class="data-hud__value" data-key="co2">315 ppm CO₂</div>',
      '<div class="data-hud__value" data-key="ice">7.0M km² ghiacci</div>',
      '<div class="data-hud__value" data-key="sea">0 mm livello mare</div>',
    ].join('');

    this._container.appendChild(this._yearEl);
    this._container.appendChild(this._valuesEl);
    document.body.appendChild(this._container);

    // Section dots (bottom-right)
    this._dotsContainer = document.createElement('div');
    this._dotsContainer.className = 'data-hud__sections';

    for (let i = 0; i < 5; i++) {
      const dot = document.createElement('button');
      dot.className = 'data-hud__dot';
      dot.dataset.section = i;
      dot.setAttribute('aria-label', `Sezione ${i + 1}`);
      dot.addEventListener('click', () => {
        if (this._onSectionClick) this._onSectionClick(i);
      });
      this._dotsContainer.appendChild(dot);
    }

    document.body.appendChild(this._dotsContainer);

    // Cache value elements
    this._tempEl = this._valuesEl.querySelector('[data-key="temp"]');
    this._co2El = this._valuesEl.querySelector('[data-key="co2"]');
    this._iceEl = this._valuesEl.querySelector('[data-key="ice"]');
    this._seaEl = this._valuesEl.querySelector('[data-key="sea"]');
  }

  /**
   * Register callback for section dot clicks.
   */
  onSectionClick(callback) {
    this._onSectionClick = callback;
  }

  /**
   * Update display with data from Timeline.getDisplayData().
   */
  update(data) {
    if (!data) return;

    this._yearEl.textContent = data.year;

    const sign = data.temperature >= 0 ? '+' : '';
    this._tempEl.textContent = `${sign}${data.temperature.toFixed(2)}°C`;
    this._co2El.textContent = `${Math.round(data.co2)} ppm CO₂`;
    this._iceEl.textContent = `${data.seaIce.toFixed(1)}M km² ghiacci`;
    this._seaEl.textContent = `${Math.round(data.seaLevel)} mm livello mare`;

    // Update dots
    const dots = this._dotsContainer.children;
    for (let i = 0; i < dots.length; i++) {
      dots[i].classList.toggle('data-hud__dot--active', i === data.sectionIndex);
    }
  }

  toggle() {
    this._visible = !this._visible;
    this._container.classList.toggle('data-hud--hidden', !this._visible);
    this._dotsContainer.classList.toggle('data-hud--hidden', !this._visible);
  }

  show() {
    this._visible = true;
    this._container.classList.remove('data-hud--hidden');
    this._dotsContainer.classList.remove('data-hud--hidden');
  }

  hide() {
    this._visible = false;
    this._container.classList.add('data-hud--hidden');
    this._dotsContainer.classList.add('data-hud--hidden');
  }
}
