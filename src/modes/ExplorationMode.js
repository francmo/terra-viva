import { ExplorationPanel } from '../ui/ExplorationPanel.js';
import { ClimateHUD } from '../ui/ClimateHUD.js';
import { InfoOverlay } from '../ui/InfoOverlay.js';
import { VideoExporter } from '../ui/VideoExporter.js';
import { Timeline } from '../core/Timeline.js';

/**
 * Exploration Mode, guided web experience.
 * Auto-timeline, mouse/touch interaction, sidebar panel, tutorial.
 */
export class ExplorationMode {
  constructor(app) {
    this._app = app;
    this._eventBus = app.eventBus;
    this._panel = null;
    this._infoOverlay = null;
    this._videoExporter = null;
    this._recordStartTime = 0;

    // Auto-scan state
    this._lastInteractionTime = 0;
    this._isAutoScanning = false;

    // Slider override (null = no override, use timeline value)
    this._densityOverride = null;

    // Cleanup controller for canvas listeners
    this._interactionAbort = null;
  }

  async init() {
    const app = this._app;

    // First-visit hint as a non-blocking toast (replaces full-screen overlay
    // that had iOS scroll issues). The full guide is in /info.html, opened
    // by the help button.
    const tutorialSeen = sessionStorage.getItem('tv_tutorial_seen');
    if (!tutorialSeen) {
      this._showHintToast();
      sessionStorage.setItem('tv_tutorial_seen', '1');
    }

    // Timeline plays automatically
    app.timeline.play();

    // Info overlay
    this._infoOverlay = new InfoOverlay();

    // Exploration panel
    this._panel = new ExplorationPanel(this._eventBus, app.state);

    this._panel.onSectionClick((index) => {
      app.timeline.goToSection(index);
    });

    this._panel.onSeek((ratio) => {
      const targetTime = ratio * Timeline.TOTAL_DURATION;
      const delta = targetTime - app.timeline.currentTime;
      app.timeline.seek(delta);
    });

    this._panel.onSliderChange((param, value) => {
      if (param === 'density') {
        this._densityOverride = value * 40;
        if (app.granularSynth) {
          app.granularSynth.densityOverride = this._densityOverride;
          app.granularSynth.setVolume(Math.max(0.15, value * 0.8), 0.5);
        }
      }
    });

    // Info link is a real <a target="_blank"> in ExplorationPanel.

    // Video export
    this._videoExporter = new VideoExporter(app.sceneManager.canvas, app.audioEngine);
    this._panel.onRecordClick(() => this._handleRecord());

    // Help button is now a real <a target="_blank"> in ExplorationPanel,
    // no JS callback needed.

    // Back button → return to welcome screen
    this._panel.onBackClick(() => app.showReturnConfirmation());

    // Mouse/touch interaction on canvas
    this._setupInteraction();

    // Keyboard (space for mute)
    this._setupKeyboard();

    // Set initial auto-scan time
    this._lastInteractionTime = performance.now() / 1000;

    // Climate data HUD
    this._climateHud = new ClimateHUD();

    console.log('[ExplorationMode] Initialized');
  }

  /**
   * Help button → opens the static info/guide page in a new tab.
   * Native scrolling, no overlay/flexbox/SW issues on iOS.
   */
  _showTutorial() {
    window.open('/info.html#come-iniziare', '_blank', 'noopener');
  }

  /**
   * First-visit hint as a small bottom toast (8s, then fades out).
   * No full-screen overlay, no scroll needed, never blocks the UI.
   */
  _showHintToast() {
    const isMobile = window.innerWidth < 768;
    const toast = document.createElement('div');
    toast.className = 'hint-toast';
    toast.textContent = isMobile
      ? 'Tocca e trascina per esplorare. Premi ? per la guida.'
      : 'Muovi il mouse per esplorare. Premi ? per la guida.';
    document.body.appendChild(toast);
    requestAnimationFrame(() => { toast.classList.add('hint-toast--visible'); });
    setTimeout(() => {
      toast.classList.remove('hint-toast--visible');
      setTimeout(() => toast.remove(), 600);
    }, 8000);
  }

  _setupInteraction() {
    const app = this._app;
    const canvas = app.sceneManager.canvas;
    this._interactionAbort = new AbortController();
    const { signal } = this._interactionAbort;

    const handlePointer = (clientX, clientY) => {
      const x = clientX / window.innerWidth;
      const y = clientY / window.innerHeight;

      this._lastInteractionTime = performance.now() / 1000;

      // Subito, altrimenti la spirale coprirebbe un gesto breve
      if (this._isAutoScanning) this._stopAutoScan();

      if (app.granularSynth) {
        app.granularSynth.scanPosition.x = x;
        app.granularSynth.scanPosition.y = y;
      }

      app.state.set('scanPosition', { x, y });

      const dx = x - 0.5;
      const dy = y - 0.5;
      const dist = Math.sqrt(dx * dx + dy * dy) * 2;
      app.state.set('interactionLevel', Math.min(1, dist * 1.5));
    };

    canvas.addEventListener('mousemove', (e) => {
      handlePointer(e.clientX, e.clientY);
    }, { signal });

    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (e.touches[0]) {
        handlePointer(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: false, signal });

    // Scroll → displacement intensity
    canvas.addEventListener('wheel', (e) => {
      this._lastInteractionTime = performance.now() / 1000;
      const current = app.shaderProcessor.mainUniforms.uDisplacementIntensity.value;
      app.shaderProcessor.mainUniforms.uDisplacementIntensity.value =
        Math.max(0, Math.min(1, current + e.deltaY * 0.001));
    }, { passive: true, signal });
  }

  _setupKeyboard() {
    const app = this._app;

    this._keyHandler = (e) => {
      switch (e.key) {
        case ' ':
          e.preventDefault();
          app._toggleAudio();
          break;
        case 'm': case 'M':
        case 'Escape':
          app.showReturnConfirmation();
          break;
      }
    };
    window.addEventListener('keydown', this._keyHandler);
  }

  async _handleRecord() {
    const app = this._app;
    if (this._recordPending) return;

    if (this._videoExporter.isRecording) {
      this._videoExporter.stopRecording();
      return;
    }

    if (!confirm('La registrazione catturerà l\'intera composizione di 5 minuti. Il video verrà scaricato al termine. Procedere?')) {
      return;
    }

    // Dal primo istante dell'opera, a stato d'apertura raggiunto
    this._recordPending = true;
    this._stopAutoScan();
    this._lastInteractionTime = performance.now() / 1000;
    const ready = await app.restartComposition();
    this._recordPending = false;
    if (!ready) return;

    this._recordStartTime = performance.now();
    this._videoExporter.startRecording();

    // Il finale chiude la modalità, e dispose() lascia registrare la dissolvenza
    this._videoExporter.onStop(() => {
      this._panel?.setRecordingState(false, 0);
    });
  }

  /**
   * Called every frame from render loop.
   */
  update(elapsed, delta, character, displayData) {
    // Auto-scan
    this._updateAutoScan(character);

    // Apply slider override (after render loop has set character values)
    if (this._densityOverride !== null && this._app.granularSynth) {
      this._app.granularSynth.densityOverride = this._densityOverride;
    }

    // Climate HUD
    if (this._climateHud) this._climateHud.update(displayData);

    // Panel update
    if (this._panel) {
      this._panel.update(displayData);

      // Update recording timecode
      if (this._videoExporter?.isRecording) {
        const recElapsed = (performance.now() - this._recordStartTime) / 1000;
        this._panel.setRecordingState(true, recElapsed);
      }
    }
  }

  _updateAutoScan(character) {
    const app = this._app;
    if (!app.granularSynth) return;

    const idleTime = performance.now() / 1000 - this._lastInteractionTime;

    if (idleTime > 5.0) {
      if (!this._isAutoScanning) {
        this._isAutoScanning = true;
        app.granularSynth.scanPattern = 'spiral';
      }
      app.granularSynth.scanSpeed = character.scanSpeed;
    } else if (this._isAutoScanning) {
      this._stopAutoScan();
    }
  }

  _stopAutoScan() {
    this._isAutoScanning = false;
    if (this._app.granularSynth) this._app.granularSynth.scanSpeed = 0;
  }

  dispose() {
    if (this._keyHandler) {
      window.removeEventListener('keydown', this._keyHandler);
    }
    if (this._interactionAbort) this._interactionAbort.abort();
    this._videoExporter?.close(this._app._completionStarted);
    this._panel?.dispose();
    this._infoOverlay?.dispose();
    if (this._climateHud) this._climateHud.dispose();
  }
}
