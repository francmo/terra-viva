import { Timeline } from '../core/Timeline.js';

/**
 * ExplorationPanel, left sidebar for Exploration Mode.
 * Shows climate data, progress bar, sliders, poetic text, section dots.
 */
export class ExplorationPanel {
  constructor(eventBus, stateManager) {
    this._eventBus = eventBus;
    this._state = stateManager;
    this._el = null;
    this._toggle = null;
    this._open = true;
    this._fullscreenBtn = null;
    this._sectionDotsStandalone = null;

    // Slider return-to-default timers
    this._densityReturnTimer = null;
    this._displacementReturnTimer = null;

    // Callbacks
    this._onSectionClick = null;
    this._onSeek = null;
    this._onSliderChange = null;
    this._onInfoClick = null;

    this._build();
    this._setupEvents();
  }

  _build() {
    // --- Panel ---
    this._el = document.createElement('div');
    this._el.className = 'exploration-panel exploration-panel--open';

    this._el.innerHTML = `
      <div class="ep__header">TERRA VIVA</div>
      <div class="ep__divider"></div>
      <div class="ep__section-name"></div>
      <div class="ep__section-years"></div>
      <div class="ep__divider"></div>
      <div class="ep__data"></div>
      <div class="ep__divider"></div>
      <div class="ep__progress-wrap">
        <div class="ep__progress-track">
          <div class="ep__progress-fill"></div>
        </div>
        <span class="ep__progress-time">0:00</span>
      </div>
      <div class="ep__divider"></div>
      <div class="ep__slider-group">
        <div>
          <div class="ep__slider-label">Densità sonora</div>
          <input type="range" class="ep__slider" data-param="density" min="0" max="1" step="0.01" value="0.5">
        </div>
      </div>
      <div class="ep__divider"></div>
      <div class="ep__text"></div>
      <div class="ep__divider"></div>
      <button class="ep__record-btn" aria-label="Registra video">Registra Video</button>
      <a class="ep__info-btn" href="/info.html" target="_blank" rel="noopener noreferrer" aria-label="Informazioni">ℹ Informazioni</a>
      <button class="ep__back-btn" aria-label="Torna all'inizio">← Inizio</button>
      <div class="ep__dots"></div>
    `;

    document.body.appendChild(this._el);

    // --- Toggle button (hamburger) ---
    this._toggle = document.createElement('button');
    this._toggle.className = 'exploration-panel__toggle';
    this._toggle.innerHTML = '<span></span><span></span><span></span>';
    this._toggle.setAttribute('aria-label', 'Toggle panel');
    document.body.appendChild(this._toggle);

    // --- Fullscreen button ---
    this._fullscreenBtn = document.createElement('button');
    this._fullscreenBtn.className = 'exploration__fullscreen-btn';
    this._fullscreenBtn.textContent = '⛶';
    this._fullscreenBtn.setAttribute('aria-label', 'Fullscreen');
    // Safari su iPhone non ha lo schermo intero per le pagine
    if (!document.documentElement.requestFullscreen) this._fullscreenBtn.style.display = 'none';
    document.body.appendChild(this._fullscreenBtn);

    // --- Help button: real <a> link (anchor clicks are never popup-blocked,
    // unlike window.open in private/strict browser modes). ---
    this._helpBtn = document.createElement('a');
    this._helpBtn.className = 'exploration__help-btn';
    this._helpBtn.textContent = '?';
    this._helpBtn.href = '/info.html#come-iniziare';
    this._helpBtn.target = '_blank';
    this._helpBtn.rel = 'noopener noreferrer';
    this._helpBtn.setAttribute('aria-label', 'Apri la guida');
    document.body.appendChild(this._helpBtn);

    // --- Standalone section dots (visible when panel closed) ---
    this._sectionDotsStandalone = document.createElement('div');
    this._sectionDotsStandalone.className = 'exploration__section-dots';
    this._sectionDotsStandalone.style.display = 'none';
    for (let i = 0; i < 5; i++) {
      const dot = document.createElement('button');
      dot.className = 'ep__dot';
      dot.dataset.section = i;
      this._sectionDotsStandalone.appendChild(dot);
    }
    document.body.appendChild(this._sectionDotsStandalone);

    // Build section dots inside panel
    const dotsContainer = this._el.querySelector('.ep__dots');
    for (let i = 0; i < 5; i++) {
      const dot = document.createElement('button');
      dot.className = 'ep__dot';
      dot.dataset.section = i;
      dotsContainer.appendChild(dot);
    }

    // Cache DOM refs
    this._refs = {
      sectionName: this._el.querySelector('.ep__section-name'),
      sectionYears: this._el.querySelector('.ep__section-years'),
      data: this._el.querySelector('.ep__data'),
      progressFill: this._el.querySelector('.ep__progress-fill'),
      progressTime: this._el.querySelector('.ep__progress-time'),
      progressTrack: this._el.querySelector('.ep__progress-track'),
      densitySlider: this._el.querySelector('[data-param="density"]'),
      text: this._el.querySelector('.ep__text'),
      recordBtn: this._el.querySelector('.ep__record-btn'),
      infoBtn: this._el.querySelector('.ep__info-btn'),
      backBtn: this._el.querySelector('.ep__back-btn'),
      dots: this._el.querySelector('.ep__dots'),
    };
  }

  _setupEvents() {
    // Toggle panel
    this._toggle.addEventListener('click', () => this.togglePanel());

    // Fullscreen
    this._fullscreenBtn.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.()?.catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    });

    // Help: native anchor navigation, no JS click handler needed.

    // Progress bar click → seek
    this._refs.progressTrack.addEventListener('click', (e) => {
      const rect = this._refs.progressTrack.getBoundingClientRect();
      const ratio = (e.clientX - rect.left) / rect.width;
      if (this._onSeek) this._onSeek(ratio);
    });

    // Sliders
    this._refs.densitySlider.addEventListener('input', (e) => {
      if (this._onSliderChange) {
        this._onSliderChange('density', parseFloat(e.target.value));
      }
    });


    // Record button
    this._refs.recordBtn.addEventListener('click', () => {
      if (this._onRecordClick) this._onRecordClick();
    });

    // Info button: native anchor navigation, no JS click handler needed.

    // Back button
    this._refs.backBtn.addEventListener('click', () => {
      if (this._onBackClick) this._onBackClick();
    });

    // Section dots (panel)
    this._refs.dots.addEventListener('click', (e) => {
      const dot = e.target.closest('.ep__dot');
      if (dot && this._onSectionClick) {
        this._onSectionClick(parseInt(dot.dataset.section));
      }
    });

    // Section dots (standalone)
    this._sectionDotsStandalone.addEventListener('click', (e) => {
      const dot = e.target.closest('.ep__dot');
      if (dot && this._onSectionClick) {
        this._onSectionClick(parseInt(dot.dataset.section));
      }
    });

    // Listen for text overlay updates
    this._offText = this._eventBus.on('text:shown', (text) => {
      const str = typeof text === 'string' ? text : text?.it || '';
      this._refs.text.textContent = str;
    });
  }

  _animateSliderReturn(slider, param) {
    const startVal = parseFloat(slider.value);
    const targetVal = 0.5; // Return to center (neutral)
    const duration = 2000;
    const startTime = performance.now();

    const animate = () => {
      const elapsed = performance.now() - startTime;
      const t = Math.min(elapsed / duration, 1);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const val = startVal + (targetVal - startVal) * eased;
      slider.value = val;
      if (this._onSliderChange) this._onSliderChange(param, val);
      if (t < 1) requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  }

  togglePanel() {
    this._open = !this._open;
    this._el.classList.toggle('exploration-panel--open', this._open);
    this._el.classList.toggle('exploration-panel--closed', !this._open);
    this._sectionDotsStandalone.style.display = this._open ? 'none' : 'flex';
    this._state.set('panelOpen', this._open);
  }

  /**
   * Update panel with current display data. Call every frame.
   */
  update(displayData) {
    const section = Timeline.SECTIONS[displayData.sectionIndex];
    if (!section) return;

    // Section info
    this._refs.sectionName.textContent = `§ ${section.name}`;
    this._refs.sectionYears.textContent =
      `${section.dataRange.yearStart} – ${section.dataRange.yearEnd}`;

    // Climate data
    const tempSign = displayData.temperature >= 0 ? '+' : '';
    this._refs.data.innerHTML =
      `${tempSign}${displayData.temperature.toFixed(2)}°C<br>` +
      `${displayData.co2.toFixed(0)} ppm CO₂<br>` +
      `${displayData.seaIce.toFixed(1)}M km² ghiacci<br>` +
      `${displayData.seaLevel >= 0 ? '+' : ''}${displayData.seaLevel.toFixed(0)} mm livello mare`;

    // Progress bar
    const totalSeconds = Math.round(displayData.globalProgress * Timeline.TOTAL_DURATION);
    const mm = String(Math.floor(totalSeconds / 60)).padStart(1, '0');
    const ss = String(totalSeconds % 60).padStart(2, '0');
    this._refs.progressFill.style.width = `${displayData.globalProgress * 100}%`;
    this._refs.progressTime.textContent = `${mm}:${ss}`;

    // Section dots (panel + standalone)
    this._updateDots(displayData.sectionIndex);
  }

  _updateDots(activeIndex) {
    // Panel dots
    const panelDots = this._refs.dots.querySelectorAll('.ep__dot');
    panelDots.forEach((dot, i) => {
      dot.classList.toggle('ep__dot--active', i === activeIndex);
    });

    // Standalone dots
    const standaloneDots = this._sectionDotsStandalone.querySelectorAll('.ep__dot');
    standaloneDots.forEach((dot, i) => {
      dot.classList.toggle('ep__dot--active', i === activeIndex);
    });
  }

  // --- Callback setters ---
  onSectionClick(fn) { this._onSectionClick = fn; }
  onSeek(fn) { this._onSeek = fn; }
  onSliderChange(fn) { this._onSliderChange = fn; }
  onInfoClick(fn) { this._onInfoClick = fn; }
  onRecordClick(fn) { this._onRecordClick = fn; }
  onHelpClick(fn) { this._onHelpClick = fn; }
  onBackClick(fn) { this._onBackClick = fn; }

  /** Update record button state with elapsed timecode. */
  setRecordingState(isRecording, elapsedSeconds) {
    if (!this._refs.recordBtn) return;
    if (isRecording) {
      const mm = String(Math.floor(elapsedSeconds / 60)).padStart(1, '0');
      const ss = String(Math.floor(elapsedSeconds) % 60).padStart(2, '0');
      this._refs.recordBtn.textContent = `⏺ Registrazione... ${mm}:${ss} / 5:00`;
      this._refs.recordBtn.classList.add('ep__record-btn--active');
    } else {
      this._refs.recordBtn.textContent = 'Registra Video';
      this._refs.recordBtn.classList.remove('ep__record-btn--active');
    }
  }

  hide() {
    if (this._el) this._el.style.display = 'none';
    if (this._toggle) this._toggle.style.display = 'none';
    if (this._fullscreenBtn) this._fullscreenBtn.style.display = 'none';
    if (this._helpBtn) this._helpBtn.style.display = 'none';
    if (this._sectionDotsStandalone) this._sectionDotsStandalone.style.display = 'none';
  }

  dispose() {
    this._offText?.();
    this._el?.remove();
    this._toggle?.remove();
    this._fullscreenBtn?.remove();
    this._helpBtn?.remove();
    this._sectionDotsStandalone?.remove();
    if (this._densityReturnTimer) clearTimeout(this._densityReturnTimer);
    if (this._displacementReturnTimer) clearTimeout(this._displacementReturnTimer);
  }
}
