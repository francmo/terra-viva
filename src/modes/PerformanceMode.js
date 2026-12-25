import { MIDIController } from '../core/MIDIController.js';
import { ClimateHUD } from '../ui/ClimateHUD.js';
import { PerformanceHUD } from '../ui/PerformanceHUD.js';
import { VideoExporter } from '../ui/VideoExporter.js';
import { Timeline } from '../core/Timeline.js';

/**
 * Performance Live, modalità interattiva mouse/touch/tastiera con ritmica.
 *
 * Parte in pausa su Equilibrio. Il performer cambia sezione con i tasti 1-5:
 * ogni sezione si svolge per la sua durata e poi resta lì, in attesa del
 * prossimo salto o del finale (Esc).
 * L'esplorazione lenta dell'immagine (Ken Burns automatico, già attivo in main.js)
 * fa da scenografia visiva. L'utente con mouse/touch innesca eventi ritmici
 * sul PulseLayer, derivati dal pixel sotto il cursore.
 *
 * Reazioni immediate: ogni click o tap genera un onset audio entro ~30 ms.
 *
 * MIDI resta supportato (controller esterno opzionale), ma non è più obbligatorio
 * per la modalità.
 */
export class PerformanceMode {
  constructor(app) {
    this._app = app;
    this._eventBus = app.eventBus;
    this._midi = null;
    this._hud = null;
    this._videoExporter = null;

    // Cursore: posizione corrente in coord normalizzate (0..1)
    this._cursorX = 0.5;
    this._cursorY = 0.5;
    this._cursorVisible = false;
    this._cursorEl = null;

    // Granular scan position (allineata al cursore quando l'utente interagisce)
    this._scanX = 0.5;
    this._scanY = 0.5;

    // Pulse layer / pattern
    this._bpm = 72;
    this._activePattern = null; // 'user1'..'user4'
    this._patternPlaying = false;
    this._intensity = 0.6;

    // Drag tracking per onset density
    this._lastPointerTime = 0;
    this._dragOnsetAccumulator = 0;

    // Displacement override (Z/X)
    this._displacementOverride = null;

    // Parametri presi in mano dal controller MIDI (CC 3, 5, 7, 11): 'density',
    // 'pitchSpread', 'mix', 'reverb'. Da quel momento la sezione e i dati
    // climatici li lasciano al performer, fino all'uscita dalla modalità.
    this.held = new Set();
    this._midiUnsubscribe = [];

    this._keyHandler = null;
    this._wheelHandler = null;
    this._pointerAbort = null;
  }

  async init() {
    const app = this._app;

    // Timeline in pausa: il performer comanda i cambi sezione
    app.timeline.pause();
    app.timeline.holdSection = true;

    // Niente fullscreen forzato (creava attriti su Safari/Firefox)
    document.body.classList.add('performance-mode');

    // HUD discreto in basso a sinistra (tasto H), sotto il pannello climatico
    this._hud = new PerformanceHUD(this._eventBus);
    this._hud.toggle(); // visibile di default

    // MIDI opzionale. La modalità parte senza aspettare la risposta alla
    // richiesta di permesso del browser; il nome arriva all'HUD via evento.
    this._setupMIDI();
    this._midi = new MIDIController(this._eventBus);
    this._midi.init();

    // HUD climate in basso (come Esplora)
    this._climateHud = new ClimateHUD();

    // Indicatore cursore visivo sull'immagine
    this._buildCursor();

    // Suggerimento iniziale (toast)
    this._showHintToast();

    // Bottone uscita verso WelcomeScreen
    this._buildBackButton();

    // Video exporter (R)
    this._videoExporter = new VideoExporter(app.sceneManager.canvas, app.audioEngine);

    // Inizializza pulseLayer volume bus
    if (app.pulseLayer) {
      app.pulseLayer.setVolume(0.5, 0.3);
      app.pulseLayer.setIntensity(this._intensity);
    }

    this._setupPointer();
    this._setupKeyboard();
    this._setupWheel();

    console.log('[PerformanceMode] Live mode (interactive) initialized');
  }

  // ─── Cursor indicator ────────────────────────────────────

  _buildCursor() {
    const el = document.createElement('div');
    el.className = 'pl-cursor';
    el.style.cssText = `
      position: fixed; left: 50%; top: 50%; z-index: 70;
      width: 28px; height: 28px; margin: -14px 0 0 -14px;
      border: 1px solid rgba(220, 235, 250, 0.55);
      border-radius: 50%;
      pointer-events: none;
      opacity: 0;
      transition: opacity 200ms ease, transform 80ms ease-out;
      box-shadow: 0 0 12px rgba(220, 235, 250, 0.18);
      mix-blend-mode: screen;
    `;
    document.body.appendChild(el);
    this._cursorEl = el;
  }

  _updateCursorPos(clientX, clientY) {
    if (!this._cursorEl) return;
    if (!this._cursorVisible) {
      this._cursorEl.style.opacity = '1';
      this._cursorVisible = true;
    }
    this._cursorEl.style.left = `${clientX}px`;
    this._cursorEl.style.top = `${clientY}px`;
  }

  _flashCursor() {
    if (!this._cursorEl) return;
    this._cursorEl.style.transform = 'scale(1.8)';
    this._cursorEl.style.background = 'rgba(220, 235, 250, 0.22)';
    setTimeout(() => {
      if (!this._cursorEl) return;
      this._cursorEl.style.transform = 'scale(1)';
      this._cursorEl.style.background = 'transparent';
    }, 120);
  }

  // ─── Hint toast ─────────────────────────────────────────

  _showHintToast() {
    const toast = document.createElement('div');
    toast.className = 'hint-toast hint-toast--visible';
    toast.style.cssText = `
      position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%);
      z-index: 90; max-width: 540px;
      background: rgba(10, 12, 18, 0.78);
      color: rgba(220, 235, 250, 0.88);
      padding: 10px 18px; border-radius: 6px;
      font-family: var(--font-ui, sans-serif); font-size: 12.5px;
      letter-spacing: 0.02em; line-height: 1.5;
      backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
      pointer-events: none;
      transition: opacity 600ms ease;
    `;
    toast.textContent =
      "Click/tap per innescare l'audio. A/S/D/F: pattern ritmici. Spazio: play/pausa. 1-5: sezione. Wheel: BPM. H: HUD. M: esci.";
    document.body.appendChild(toast);
    setTimeout(() => { toast.style.opacity = '0'; }, 9000);
    setTimeout(() => toast.remove(), 9700);
  }

  _buildBackButton() {
    const btn = document.createElement('button');
    btn.textContent = '✕';
    btn.style.cssText = `
      position: fixed; top: 16px; right: 16px; z-index: 80;
      background: none; border: none; color: rgba(168,197,214,0.25);
      font-size: 1.4rem; cursor: pointer; padding: 8px;
      transition: color 300ms ease;
    `;
    btn.addEventListener('mouseenter', () => { btn.style.color = 'rgba(168,197,214,0.7)'; });
    btn.addEventListener('mouseleave', () => { btn.style.color = 'rgba(168,197,214,0.25)'; });
    btn.addEventListener('click', () => this._app.showReturnConfirmation());
    document.body.appendChild(btn);
    this._backBtn = btn;
  }

  // ─── Pointer (mouse + touch) ─────────────────────────────

  _setupPointer() {
    const app = this._app;
    const canvas = app.sceneManager.canvas;
    this._pointerAbort = new AbortController();
    const { signal } = this._pointerAbort;

    const updateFromClient = (clientX, clientY) => {
      const x = Math.max(0, Math.min(1, clientX / window.innerWidth));
      const y = Math.max(0, Math.min(1, clientY / window.innerHeight));
      this._cursorX = x;
      this._cursorY = y;
      this._scanX += (x - this._scanX) * 0.35;
      this._scanY += (y - this._scanY) * 0.35;

      if (app.granularSynth) {
        app.granularSynth.scanPosition.x = this._scanX;
        app.granularSynth.scanPosition.y = this._scanY;
      }
      this._updateCursorPos(clientX, clientY);

      // Aggiorna pixel sul pulse layer
      this._syncPixelToPulse();
    };

    canvas.addEventListener('mousemove', (e) => {
      updateFromClient(e.clientX, e.clientY);

      // Onset di drag su movimenti rapidi (mid hits leggeri)
      const now = performance.now();
      const dt = now - (this._lastPointerTime || now);
      this._lastPointerTime = now;
      if (dt > 0 && dt < 60) {
        const speed = 1 / (dt / 1000); // pixel-istanti/sec
        this._dragOnsetAccumulator += speed * 0.001;
        if (this._dragOnsetAccumulator >= 1.0) {
          this._dragOnsetAccumulator = 0;
          if (app.pulseLayer) app.pulseLayer.triggerFromPixel('high', { ampScale: 0.6 });
        }
      }
    }, { signal });

    canvas.addEventListener('mousedown', (e) => {
      updateFromClient(e.clientX, e.clientY);
      this._onHit(e.button === 2 ? 'sub' : 'mid');
    }, { signal });

    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const t = e.touches[0];
      if (t) updateFromClient(t.clientX, t.clientY);
    }, { passive: false, signal });

    canvas.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      if (t) {
        updateFromClient(t.clientX, t.clientY);
        this._onHit(e.touches.length >= 2 ? 'sub' : 'mid');
      }
    }, { passive: true, signal });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  }

  _syncPixelToPulse() {
    const app = this._app;
    if (!app.pulseLayer || !app.granularSynth) return;
    // Riusa il sampler del granulare: stesso ImageData già caricato.
    const px = app.granularSynth._samplePixelAt(this._scanX, this._scanY);
    app.pulseLayer.setPixel(px);
  }

  _onHit(type = 'mid') {
    const app = this._app;
    if (app.pulseLayer) {
      this._syncPixelToPulse();
      app.pulseLayer.triggerFromPixel(type, {});
    }
    this._flashCursor();
  }

  // ─── Keyboard ───────────────────────────────────────────

  _setupKeyboard() {
    const app = this._app;

    this._keyHandler = (e) => {
      // Cambio sezione 1-5
      if (e.key >= '1' && e.key <= '5') {
        app.timeline.goToSection(parseInt(e.key, 10) - 1);
        return;
      }

      switch (e.key) {
        // Pattern A/S/D/F (toggle)
        case 'a': case 'A': this._togglePattern('user1'); break;
        case 's': case 'S': this._togglePattern('user2'); break;
        case 'd': case 'D': this._togglePattern('user3'); break;
        case 'f': case 'F': this._togglePattern('user4'); break;

        // Play/pause pattern attivo
        case ' ':
          e.preventDefault();
          this._togglePatternPlay();
          break;

        // BPM con Q/W (down/up di 4)
        case 'q': case 'Q': this._setBpm(this._bpm - 4); break;
        case 'w': case 'W': this._setBpm(this._bpm + 4); break;

        // Intensità ritmica con [ ]
        case '[':
          this._intensity = Math.max(0, this._intensity - 0.1);
          if (app.pulseLayer) app.pulseLayer.setIntensity(this._intensity);
          break;
        case ']':
          this._intensity = Math.min(1, this._intensity + 0.1);
          if (app.pulseLayer) app.pulseLayer.setIntensity(this._intensity);
          break;

        // Displacement override Z/X
        case 'z': case 'Z': {
          const current = this._displacementOverride ?? app.shaderProcessor.mainUniforms.uDisplacementIntensity.value;
          this._displacementOverride = Math.max(0, current - 0.1);
          break;
        }
        case 'x': case 'X': {
          const current = this._displacementOverride ?? app.shaderProcessor.mainUniforms.uDisplacementIntensity.value;
          this._displacementOverride = Math.min(3.0, current + 0.1);
          break;
        }

        // Trigger immediato di un hit (anche da tastiera)
        case 'g': case 'G': this._onHit('sub'); break;
        case 'h': case 'H': this._hud?.toggle(); break;

        // Dissolve manuale
        case 'v': case 'V':
          app.satelliteLayer.switchToSet(
            Timeline.SECTIONS[app.timeline.sectionIndex].imageSet
          );
          app._animateDissolve();
          break;

        // Text trigger
        case 't': case 'T':
          if (app.textScheduler) app.textScheduler.triggerNext();
          break;

        // Record
        case 'r': case 'R':
          if (this._videoExporter) {
            if (this._videoExporter.isRecording) this._videoExporter.stopRecording();
            else this._videoExporter.startRecording();
          }
          break;

        // Mute master
        case 'b': case 'B':
          app._toggleAudio();
          break;

        // Fade-out finale
        case 'Escape':
          app._handleCompletion();
          break;

        // Esci verso WelcomeScreen
        case 'm': case 'M':
          app.showReturnConfirmation();
          break;
      }
    };
    window.addEventListener('keydown', this._keyHandler);
  }

  _togglePattern(patternId) {
    const app = this._app;
    if (!app.pulseLayer) return;

    if (this._activePattern === patternId && this._patternPlaying) {
      // Stesso pattern → stop
      app.pulseLayer.setPattern(null);
      this._activePattern = null;
      this._patternPlaying = false;
    } else {
      app.pulseLayer.setPattern(patternId, this._bpm);
      this._activePattern = patternId;
      this._patternPlaying = true;
    }
  }

  _togglePatternPlay() {
    const app = this._app;
    if (!app.pulseLayer) return;

    if (this._patternPlaying) {
      app.pulseLayer.setPattern(null);
      this._patternPlaying = false;
    } else if (this._activePattern) {
      app.pulseLayer.setPattern(this._activePattern, this._bpm);
      this._patternPlaying = true;
    }
  }

  _setBpm(v) {
    const bpm = Math.max(40, Math.min(140, Math.round(v)));
    this._bpm = bpm;
    if (this._app.pulseLayer && this._patternPlaying && this._activePattern) {
      this._app.pulseLayer.setBpm(bpm);
    }
  }

  // ─── Wheel: BPM ─────────────────────────────────────────

  _setupWheel() {
    this._wheelHandler = (e) => {
      // wheelDeltaY positivo = scroll up → BPM up
      const step = e.deltaY < 0 ? 2 : -2;
      this._setBpm(this._bpm + step);
    };
    window.addEventListener('wheel', this._wheelHandler, { passive: true });
  }

  // ─── MIDI (compat con controller esterno opzionale) ──────

  _setupMIDI() {
    const app = this._app;
    const { held } = this;
    const on = (event, cb) => this._midiUnsubscribe.push(this._eventBus.on(event, cb));

    on('midi:cc:scanX', (v) => {
      this._scanX = v;
      if (app.granularSynth) app.granularSynth.scanPosition.x = v;
    });
    on('midi:cc:scanY', (v) => {
      this._scanY = v;
      if (app.granularSynth) app.granularSynth.scanPosition.y = v;
    });
    on('midi:cc:grainDensity', (v) => {
      held.add('density');
      if (app.granularSynth) app.granularSynth.densityOverride = v * 40;
    });
    on('midi:cc:displacementIntensity', (v) => {
      this._displacementOverride = v * 3.0;
    });
    on('midi:cc:pitchSpread', (v) => {
      held.add('pitchSpread');
      if (app.granularSynth) app.granularSynth.pitchSpread = v * 1200;
    });
    on('midi:cc:droneMix', (v) => {
      held.add('mix');
      if (app.resonantDrones) app.resonantDrones.setVolume(1 - v, 0.5);
      if (app.granularSynth) app.granularSynth.setVolume(v, 0.5);
    });
    on('midi:cc:reverbMix', (v) => {
      held.add('reverb');
      if (app.audioEngine) app.audioEngine.setReverbMix(v, 1 - v, 0.5);
    });
    on('midi:cc:filterCutoff', (v) => {
      if (app.resonantDrones) app.resonantDrones.setFilterCutoff(200 + v * 5800, 0.5);
    });

    for (let i = 1; i <= 5; i++) {
      on(`midi:trigger:section${i}`, () => app.timeline.goToSection(i - 1));
    }
    on('midi:trigger:dissolveNext', () => {
      app.satelliteLayer.switchToSet(Timeline.SECTIONS[app.timeline.sectionIndex].imageSet);
      app._animateDissolve();
    });
    on('midi:trigger:toggleText', () => {
      if (app.textScheduler) app.textScheduler.triggerNext();
    });
    on('midi:trigger:triggerFadeOut', () => app._handleCompletion());
  }

  // ─── Frame update ───────────────────────────────────────

  update(elapsed, delta, character, displayData) {
    const app = this._app;

    // Displacement override
    if (this._displacementOverride !== null) {
      app.shaderProcessor.mainUniforms.uDisplacementIntensity.value = this._displacementOverride;
    }

    // Climate HUD
    if (this._climateHud) this._climateHud.update(displayData);

    // HUD principale
    if (this._hud) {
      this._hud.update({
        ...displayData,
        sectionProgress: app.timeline._sectionProgress,
        fps: app.performanceMonitor?._fps || '--',
        scanX: this._scanX,
        scanY: this._scanY,
        density: app.granularSynth?.densityOverride ?? 0,
        pitchSpread: app.granularSynth?.pitchSpread ?? 0,
        isRecording: this._videoExporter?.isRecording || false,
        bpm: this._bpm,
        pattern: this._activePattern,
        patternPlaying: this._patternPlaying,
        intensity: this._intensity,
      });
    }
  }

  // ─── Cleanup ────────────────────────────────────────────

  dispose() {
    if (this._keyHandler) window.removeEventListener('keydown', this._keyHandler);
    if (this._wheelHandler) window.removeEventListener('wheel', this._wheelHandler);
    if (this._pointerAbort) this._pointerAbort.abort();
    if (this._app.pulseLayer) {
      this._app.pulseLayer.setPattern(null);
      this._app.pulseLayer.setVolume(0, 0.4);
    }
    if (this._hud) this._hud.dispose();
    if (this._climateHud) this._climateHud.dispose();
    this._videoExporter?.close(this._app._completionStarted);
    this._midiUnsubscribe.forEach((off) => off());
    this._midiUnsubscribe = [];
    this._midi?.dispose();
    if (this._cursorEl) this._cursorEl.remove();
    if (this._backBtn) this._backBtn.remove();
    // Nel finale la didascalia in corso resta in italiano, la classe la toglie il ritorno all'inizio
    if (!this._app._completionStarted) document.body.classList.remove('performance-mode');
  }
}
