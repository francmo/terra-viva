/**
 * Terra Viva, Entry point
 * Interactive audiovisual composition from Copernicus satellite imagery.
 * ESA / Università di Roma Tor Vergata, June 2026
 */

import { version } from '../package.json';
import { CONFIG } from './config.js';
import { EventBus } from './core/EventBus.js';
import { StateManager } from './core/StateManager.js';
import { PerformanceMonitor } from './core/PerformanceMonitor.js';
import { Timeline } from './core/Timeline.js';
import { SceneManager } from './visual/SceneManager.js';
import { SatelliteLayer } from './visual/SatelliteLayer.js';
import { ShaderProcessor } from './visual/ShaderProcessor.js';
import { TextOverlay } from './visual/TextOverlay.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { GranularSynth } from './audio/GranularSynth.js';
import { ResonantDrones } from './audio/ResonantDrones.js';
import { DataSonifier } from './audio/DataSonifier.js';
import { SpatialMixer } from './audio/SpatialMixer.js';
import { PulseLayer } from './audio/PulseLayer.js';
import { GeminiService } from './ai/GeminiService.js';
import { TextGenerator } from './ai/TextGenerator.js';
import { TextScheduler } from './core/TextScheduler.js';
import { WelcomeScreen } from './ui/WelcomeScreen.js';
import { PerformanceMode } from './modes/PerformanceMode.js';
import { ExplorationMode } from './modes/ExplorationMode.js';
import { AutoPerformanceMode } from './modes/AutoPerformanceMode.js';
import { SonificationMode } from './modes/SonificationMode.js';
import { DataSonificationMode } from './modes/DataSonificationMode.js';

import './styles/variables.css';
import './styles/base.css';
import './styles/welcomescreen.css';
import './styles/explorationpanel.css';
import './styles/infooverlay.css';
import './styles/tutorial.css';
import './styles/textoverlay.css';

// --- Global error handlers ---
window.onerror = (msg, src, line, col, err) => {
  console.error('[GLOBAL ERROR]', msg, `at ${src}:${line}:${col}`, err);
};
window.addEventListener('unhandledrejection', (e) => {
  console.error('[UNHANDLED REJECTION]', e.reason);
});

/**
 * Opacità della dissolvenza finale (8 s), stessa curva del CSS `ease-out`
 * (cubic-bezier 0, 0, 0.58, 1) usata fino alla 1.3.1 sull'opacità del canvas.
 * @param {number} t - tempo normalizzato 0-1
 */
function finalFade(t) {
  if (t >= 1) return 0;
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) {
    const s = (lo + hi) / 2;
    if (3 * (1 - s) * s * s * 0.58 + s * s * s < t) lo = s; else hi = s;
  }
  return 1 - (3 * (1 - lo) * lo * lo + lo * lo * lo);
}

const NOTHING_HELD = new Set();

class TerraViva {
  constructor() {
    this.eventBus = new EventBus();
    this.state = new StateManager(this.eventBus);
    this.performanceMonitor = new PerformanceMonitor(this.eventBus, this.state);
    this.climateData = null;
    this.fallbackTexts = null;

    // Core modules (initialized during pre-load)
    this.timeline = null;
    this.sceneManager = null;
    this.satelliteLayer = null;
    this.shaderProcessor = null;
    this.textOverlay = null;
    this.geminiService = null;
    this.textGenerator = null;
    this.textScheduler = null;

    // Audio modules
    this.audioEngine = null;
    this.granularSynth = null;
    this.resonantDrones = null;
    this.dataSonifier = null;
    this.spatialMixer = null;
    this.pulseLayer = null;

    // Mode controller
    this._modeController = null;

    // Completion state
    this._completionStarted = false;
    this._fadeStartTime = null;

    // Dissolve animation state
    this._dissolveInProgress = false;
    this._dissolveId = 0;

    // Return-to-welcome state
    this._confirmOverlay = null;
    this._resetting = false;
  }

  async init() {
    try {
      // Show WelcomeScreen and pre-load in parallel
      const welcomeScreen = new WelcomeScreen();
      const modePromise = welcomeScreen.show();

      // Pre-load everything in background while user reads
      await this._preload(welcomeScreen);
      welcomeScreen.setReady();
      console.log('[Terra Viva] Preload complete, waiting for mode selection');

      // Wait for mode selection
      const mode = await modePromise;
      console.log(`[Terra Viva] Mode selected: ${mode}`);
      this.state.set('mode', mode);

      // Resume AudioContext, coordinate with AudioEngine._setupUserGestureResume
      await this._ensureAudioRunning();

      // Start audio modules
      this.resonantDrones.start();
      this.granularSynth.start();
      this.spatialMixer.start();
      // PulseLayer non ha oscillatori a partire: il bus aux è già pronto

      // Apply initial section mix (section 0)
      this.spatialMixer.applySectionMix(0, 0.1);

      console.log('[Terra Viva] Audio modules started',
        `ctx=${this.audioEngine.context?.state}`,
        `masterGain=${this.audioEngine._masterGain?.gain?.value}`,
        `dronesBus=${this.audioEngine.dronesBus?.gain?.value}`,
        `granularBus=${this.audioEngine.granularBus?.gain?.value}`,
        `drones.started=${this.resonantDrones._started}`,
        `granular.running=${this.granularSynth._isRunning}`,
        `spatial.started=${this.spatialMixer._started}`
      );

      // Initialize chosen mode
      if (mode === 'performance') {
        this._modeController = new PerformanceMode(this);
      } else if (mode === 'auto') {
        this._modeController = new AutoPerformanceMode(this);
      } else if (mode === 'sonification') {
        this._modeController = new SonificationMode(this);
      } else if (mode === 'datasonification') {
        this._modeController = new DataSonificationMode(this);
      } else {
        this._modeController = new ExplorationMode(this);
      }
      await this._modeController.init();
      console.log(`[Terra Viva] ${mode} mode initialized`);
      console.log(`[Terra Viva] Timeline: isPlaying=${this.timeline.isPlaying}, time=${this.timeline.currentTime}`);

      // Setup resize
      this._setupResize();

      // Start render loop
      this._frameCount = 0;
      this._renderErrors = 0;
      this.sceneManager.startRenderLoop((elapsed, delta) => this._render(elapsed, delta));

      console.log(`[Terra Viva] Initialized, ${mode} mode, render loop started`);

      // Delayed audio verification (3 seconds after start)
      setTimeout(() => {
        const audioCtx = this.audioEngine?.context;
        const amp = this.audioEngine?.getAmplitude() ?? 0;
        console.log(
          '[Terra Viva] Audio check @3s:',
          `ctx.state=${audioCtx?.state}`,
          `ctx.currentTime=${audioCtx?.currentTime?.toFixed(1)}`,
          `masterGain=${this.audioEngine?._masterGain?.gain?.value?.toFixed(3)}`,
          `amplitude=${amp.toFixed(4)}`,
          `dronesBus=${this.audioEngine?.dronesBus?.gain?.value?.toFixed(3)}`,
          `granularBus=${this.audioEngine?.granularBus?.gain?.value?.toFixed(3)}`,
          `granular.running=${this.granularSynth?._isRunning}`,
          `frames=${this._frameCount}`,
          amp < 0.001 ? '⚠️ NO AUDIO OUTPUT DETECTED' : '✓ Audio output OK'
        );
      }, 3000);
    } catch (error) {
      console.error('[Terra Viva] Initialization failed:', error);
    }
  }

  /**
   * Ensure AudioContext is running and master gain is ramping.
   * Handles the race condition with AudioEngine._setupUserGestureResume:
   * the gesture handler may have already resumed the context on the button click.
   */
  async _ensureAudioRunning() {
    const ctx = this.audioEngine?.context;
    if (!ctx) return;

    console.log(`[Terra Viva] AudioContext state: ${ctx.state}, _started: ${this.audioEngine._started}`);

    // Resume if the gesture handler hasn't done it yet
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
        console.log(`[Terra Viva] AudioContext resumed explicitly, state: ${ctx.state}`);
      } catch (e) {
        console.warn('[Terra Viva] AudioContext.resume() failed:', e);
      }
    }

    // Ensure master gain ramp is in progress
    // (gesture handler may have already set this, but be safe)
    if (!this.audioEngine._started) {
      this.audioEngine._started = true;
      const now = ctx.currentTime;
      this.audioEngine._masterGain.gain.cancelScheduledValues(now);
      this.audioEngine._masterGain.gain.setValueAtTime(0, now);
      this.audioEngine._masterGain.gain.linearRampToValueAtTime(1.0, now + 2.0);
      console.log('[Terra Viva] Master gain ramp started (fallback)');
    }

    this.eventBus.emit('audio:started');
    console.log(`[Terra Viva] Audio running, ctx.state: ${ctx.state}, masterGain: ${this.audioEngine._masterGain.gain.value}`);
  }

  // ─── Pre-loading ──────────────────────────────────────────

  async _preload(welcomeScreen) {
    // Data
    welcomeScreen?.setProgress(0.1, 'Caricamento dati climatici...');
    await this._loadData();

    // Satellite images (real Copernicus images, fallback to procedural placeholders)
    welcomeScreen?.setProgress(0.3, 'Caricamento immagini satellitari...');
    this.satelliteLayer = new SatelliteLayer(this.eventBus);
    await this.satelliteLayer.loadRealImages();

    // Three.js scene
    welcomeScreen?.setProgress(0.5, 'Inizializzazione motore visivo...');
    this.sceneManager = new SceneManager(this.eventBus);
    this.sceneManager.mount(document.getElementById('app'));

    // Pre-warm GPU: force texture upload now so first dissolve doesn't stall
    // the main thread (which would cause an audio click).
    welcomeScreen?.setProgress(0.55, 'Caricamento texture GPU...');
    // Solo i set delle prime due sezioni: gli altri al cambio sezione
    this._prewarmTextures([
      Timeline.SECTIONS[0].imageSet,
      Timeline.SECTIONS[1].imageSet,
    ]);

    // Shader pipeline
    welcomeScreen?.setProgress(0.6, 'Preparazione shader...');
    this.shaderProcessor = new ShaderProcessor(
      this.sceneManager,
      this.satelliteLayer,
      this.eventBus
    );

    // Audio engine (context created in suspended state)
    welcomeScreen?.setProgress(0.75, 'Inizializzazione motore audio...');
    await this._initAudio();

    // Timeline
    welcomeScreen?.setProgress(0.85, 'Preparazione composizione...');
    this.timeline = new Timeline(this.eventBus, this.climateData);
    this._setupTimelineEvents();

    // Text system
    welcomeScreen?.setProgress(0.95, 'Pronto');
    this.textOverlay = new TextOverlay(this.eventBus);
    this.geminiService = new GeminiService(this.fallbackTexts);
    this.textGenerator = new TextGenerator(this.geminiService);
    this.textScheduler = new TextScheduler(
      this.eventBus, this.textGenerator, this.textOverlay,
      this.timeline, this.state
    );

    // Feed initial image to granular synth
    this._updateGranularImageSource();
  }

  async _loadData() {
    try {
      const [climateRes, textsRes] = await Promise.all([
        fetch(`/data/climate-data.json?v=${version}`),
        fetch(`/data/fallback-texts.json?v=${version}`),
      ]);
      this.climateData = await climateRes.json();
      this.fallbackTexts = await textsRes.json();
    } catch (e) {
      console.warn('[Terra Viva] Failed to load data, using defaults:', e);
      this.climateData = null;
      this.fallbackTexts = null;
    }
  }

  // ─── Audio ──────────────────────────────────────────────────

  async _initAudio() {
    this.audioEngine = new AudioEngine(this.eventBus);
    await this.audioEngine.init();

    this.resonantDrones = new ResonantDrones(this.audioEngine, this.eventBus);
    this.granularSynth = new GranularSynth(this.audioEngine, this.eventBus);
    this.dataSonifier = new DataSonifier(this.audioEngine, this.eventBus, this.climateData);
    this.spatialMixer = new SpatialMixer(this.audioEngine, this.eventBus);
    this.pulseLayer = new PulseLayer(this.audioEngine, this.eventBus);

    this.eventBus.on('satellite:transitionComplete', () => {
      this._updateGranularImageSource();
    });
  }

  _updateGranularImageSource() {
    if (!this.granularSynth) return;
    const texture = this.satelliteLayer.getCurrentTexture();
    if (!texture) return;

    const pixelData = this.satelliteLayer.getPixelData(texture);
    if (pixelData) {
      this.granularSynth.setImageData(pixelData);
    } else if (texture.image) {
      this.granularSynth.updateImageSource(texture.image);
    }
  }

  /**
   * Pre-warm GPU di un sottoinsieme di set di texture.
   * Caricare in GPU tutte le 20+ texture 2048×2048 in un colpo solo (~400 MB)
   * esponeva Safari al reload per pressione di memoria: ora si scaldano solo
   * il set corrente e il successivo, e i set futuri vengono scaldati al
   * cambio sezione (60+ s di anticipo sul loro uso).
   * @param {string[]|null} setNames - set da scaldare, null = tutti (legacy)
   */
  _prewarmTextures(setNames = null) {
    const renderer = this.sceneManager?.renderer;
    if (!renderer || !this.satelliteLayer) return;
    if (!this._warmedTextures) this._warmedTextures = new Set();

    const textures = setNames
      ? setNames.flatMap((name) => this.satelliteLayer.getTexturesForSet(name))
      : this.satelliteLayer.getAllTextures();

    let warmed = 0;
    for (const texture of textures) {
      if (this._warmedTextures.has(texture)) continue;
      try {
        renderer.initTexture(texture);
        this._warmedTextures.add(texture);
        warmed++;
      } catch (e) {
        console.warn('[Terra Viva] initTexture failed:', e.message);
      }
    }
    if (warmed > 0) {
      console.log(`[Terra Viva] Pre-warmed ${warmed} GPU textures (${setNames ? setNames.join('+') : 'all'})`);
    }
  }

  // ─── Timeline events ──────────────────────────────────────

  _setupTimelineEvents() {
    // Pre-dissolve: start dissolve 2s before section change
    this.eventBus.on('timeline:preTransition', ({ toSection, dissolveDirection }) => {
      this._dissolveTo(Timeline.SECTIONS[toSection].imageSet, dissolveDirection);
    });

    this.eventBus.on('timeline:sectionChange', ({ fromSection, toSection, dissolveDirection }) => {
      const section = Timeline.SECTIONS[toSection];
      console.log(`[Terra Viva] Section ${toSection + 1}: ${section.name}`);

      // Already running if the pre-dissolve started it (manual jumps start it here)
      this._dissolveTo(section.imageSet, dissolveDirection);
      this.spatialMixer.applySectionMix(toSection, 5);
      this._applyPulsePattern(toSection);

      // Scalda in GPU il set della sezione successiva (60+ s di anticipo)
      const next = Timeline.SECTIONS[toSection + 1];
      if (next) this._prewarmTextures([section.imageSet, next.imageSet]);
    });

    // Primo pattern al via dell'audio (gesture utente)
    this.eventBus.on('audio:started', () => {
      this._applyPulsePattern(this.timeline?.sectionIndex ?? 0);
    });
  }

  /**
   * Attiva il pattern del PulseLayer per la sezione corrente.
   * Solo nei modi automatici: in Performance Mode i pattern sono manuali.
   * I pattern per sezione sono definiti in PulseLayer.PATTERNS; volume e BPM
   * arrivano dal character della Timeline nel render loop.
   */
  _applyPulsePattern(sectionIndex) {
    const mode = this.state.get('mode');
    if (!this.pulseLayer || (mode !== 'auto' && mode !== 'exploration')) return;
    const patternIds = ['equilibrium', 'signals', 'acceleration', 'crisis', 'listening'];
    const id = patternIds[sectionIndex];
    if (id) this.pulseLayer.setPattern(id);
  }

  // ─── Render loop ──────────────────────────────────────────

  _render(elapsed, delta) {
    try {
      this._frameCount++;

      // Periodic diagnostics (every 60 frames ≈ 1 second)
      if (this._frameCount % 60 === 1) {
        const ctx = this.audioEngine?.context;
        console.log(
          `[Frame ${this._frameCount}]`,
          `elapsed=${elapsed.toFixed(2)}s`,
          `delta=${(delta * 1000).toFixed(1)}ms`,
          `ctx=${ctx?.state}`,
          `playing=${this.timeline?.isPlaying}`,
          `time=${this.timeline?.currentTime?.toFixed(1)}s`,
          `section=${this.timeline?.sectionIndex}`,
          `masterGain=${this.audioEngine?._masterGain?.gain?.value?.toFixed(3)}`,
          `granular=${this.granularSynth?._isRunning}`
        );
      }

      this.performanceMonitor.tick();

      // --- Update Timeline ---
      this.timeline.update(delta);

      // --- Get interpolated character params ---
      const character = this.timeline.getCurrentCharacter();

      // --- Apply character to visual shaders ---
      let displacementVal = character.displacementIntensity;
      let colorShiftVal = character.colorShiftIntensity;

      if (this._completionStarted && this._fadeStartTime) {
        const fadeProgress = Math.min((performance.now() - this._fadeStartTime) / 6000, 1);
        const fadeMult = 1 - fadeProgress;
        displacementVal *= fadeMult;
        colorShiftVal *= fadeMult;
      }

      this.shaderProcessor.mainUniforms.uDisplacementIntensity.value = displacementVal;
      this.shaderProcessor.mainUniforms.uColorShiftIntensity.value = colorShiftVal;

      // Dissolvenza finale dentro il canvas, così entra anche nel video registrato
      this.shaderProcessor.compositeUniforms.uFade.value = this._fadeStartTime
        ? finalFade((performance.now() - this._fadeStartTime) / 8000)
        : 1;

      // --- Ken Burns: slow zoom + pan per section ---
      this._updateKenBurns(elapsed);

      // --- Apply character to audio modules ---
      // Mode controller can override density and volume via _densityOverride.
      // In Performance Live i parametri presi in mano dal controller MIDI
      // (held) restano al performer.
      const held = this._modeController?.held ?? NOTHING_HELD;
      const modeHasDensityOverride = this._modeController?._densityOverride !== undefined && this._modeController._densityOverride !== null;
      if (this.granularSynth) {
        if (!held.has('pitchSpread')) this.granularSynth.pitchSpread = character.pitchSpread;
        if (!modeHasDensityOverride) {
          if (!held.has('density')) this.granularSynth.densityOverride = character.granularDensityScale * 40;
          if (!held.has('mix')) this.granularSynth.setVolume(character.granularVolume, 0.1);
        }
        this.granularSynth.grainDurationScale = character.grainDurationScale;
        this.granularSynth.grainOverlap = character.grainOverlap;
        this.granularSynth.grainAttackRelease = character.grainAttackRelease;
        this.granularSynth.fmDepthScale = character.fmDepthScale;
        // DIAGNOSTIC: force pitchQuantize off in section 5
        this.granularSynth.pitchQuantize = (this.timeline.sectionIndex === 4)
          ? false
          : character.pitchQuantize;
        this.granularSynth.jitter = character.jitter;
      }

      if (this.resonantDrones && !held.has('mix')) {
        this.resonantDrones.setVolume(character.droneVolume, 0.1);
      }

      // Pulse: volume e BPM seguono il character solo nei modi automatici
      // (in Performance Mode pattern, volume e BPM sono controllati a mano)
      const currentMode = this.state.get('mode');
      if (this.pulseLayer && !this._completionStarted &&
          (currentMode === 'auto' || currentMode === 'exploration')) {
        this.pulseLayer.setVolume(character.pulseVolume ?? 0, 0.1);
        if (typeof character.pulseBpm === 'number') {
          this.pulseLayer.setBpm(character.pulseBpm);
        }
      }

      if (this.audioEngine && !held.has('reverb')) {
        this.audioEngine.setReverbMix(character.reverbWet, 1.0 - character.reverbWet, 0.1);
      }

      // --- Check for composition end ---
      if (!this.timeline.isPlaying && !this._completionStarted) {
        const globalProgress = this.timeline.currentTime / Timeline.TOTAL_DURATION;
        if (globalProgress >= 1.0) {
          this._handleCompletion();
        }
      }

      // --- Climate data → audio ---
      const climateData = this.timeline.getCurrentClimateData();
      if (climateData && this.dataSonifier) {
        this.dataSonifier.held = held;
        this.dataSonifier.updateByYear(climateData.year);
      }

      // --- Climate data → visual shaders ---
      if (climateData) {
        const co2Normalized = Math.max(0, Math.min(1, (climateData.co2 - 315) / (427 - 315)));
        const iceNormalized = Math.max(0, Math.min(1, (climateData.ice - 3.0) / (7.05 - 3.0)));
        this.shaderProcessor.updateClimateData({
          temperatureAnomaly: climateData.temp,
          co2Level: co2Normalized,
          iceExtent: iceNormalized,
        });
      }

      // --- Audio → Visual feedback ---
      if (this.audioEngine) {
        const fftData = this.audioEngine.getFrequencyData();
        this.shaderProcessor.updateFFTData(fftData);

        const amplitude = this.audioEngine.getAmplitude();
        this.shaderProcessor.mainUniforms.uAmplitude.value = amplitude;

        if (this.granularSynth) {
          this.granularSynth.process(delta);
        }
        if (this.pulseLayer) {
          this.pulseLayer.process();
        }
      }

      // --- Text scheduler (skip in auto mode, texts are scheduled manually) ---
      const mode = this.state.get('mode');
      if (this.textScheduler && !this._completionStarted && mode !== 'auto') {
        this.textScheduler.update(elapsed);
      }

      // --- Mode-specific update ---
      if (this._modeController?.update) {
        const displayData = this.timeline.getDisplayData();
        this._modeController.update(elapsed, delta, character, displayData);
      }

      // --- Render shaders ---
      this.shaderProcessor.render(elapsed);
    } catch (err) {
      this._renderErrors++;
      if (this._renderErrors <= 5) {
        console.error(`[Terra Viva] Render error (frame ${this._frameCount}):`, err);
      }
      // Still render shaders to keep visual output alive
      try {
        this.shaderProcessor.render(elapsed);
      } catch (_) { /* last resort */ }
    }
  }

  // ─── Ken Burns (zoom + pan animation) ──────────────────

  /**
   * Ken Burns patterns per section.
   * Each section defines a start/end zoom and pan trajectory.
   */
  static KEN_BURNS = [
    // S1 Equilibrio: lento zoom in verso il centro
    { zoomStart: 1.0, zoomEnd: 1.15, panXStart: 0, panYStart: 0, panXEnd: 0.02, panYEnd: 0.01 },
    // S2 Segnali: zoom in + pan verso destra
    { zoomStart: 1.05, zoomEnd: 1.20, panXStart: -0.03, panYStart: 0, panXEnd: 0.04, panYEnd: -0.02 },
    // S3 Accelerazione: zoom più marcato + pan circolare lento
    { zoomStart: 1.10, zoomEnd: 1.30, panXStart: 0.03, panYStart: -0.02, panXEnd: -0.03, panYEnd: 0.03 },
    // S4 Crisi: zoom in stretto + micro-movimenti
    { zoomStart: 1.15, zoomEnd: 1.40, panXStart: -0.02, panYStart: 0.02, panXEnd: 0.02, panYEnd: -0.01 },
    // S5 Ascolto: zoom out lento, ritorno a vista ampia
    { zoomStart: 1.25, zoomEnd: 1.0, panXStart: 0.01, panYStart: 0.01, panXEnd: 0, panYEnd: 0 },
  ];

  _updateKenBurns(elapsed) {
    if (!this.timeline || !this.shaderProcessor) return;

    const sectionIndex = this.timeline.sectionIndex;
    const sectionProgress = this.timeline._sectionProgress || 0;
    const kb = TerraViva.KEN_BURNS[sectionIndex] || TerraViva.KEN_BURNS[0];

    // Smooth easing
    const t = sectionProgress;
    const eased = t * t * (3 - 2 * t); // smoothstep

    // Interpolate zoom
    const zoom = kb.zoomStart + (kb.zoomEnd - kb.zoomStart) * eased;

    // Interpolate pan with subtle organic oscillation
    const breathX = Math.sin(elapsed * 0.15) * 0.005;
    const breathY = Math.cos(elapsed * 0.11) * 0.004;
    const panX = kb.panXStart + (kb.panXEnd - kb.panXStart) * eased + breathX;
    const panY = kb.panYStart + (kb.panYEnd - kb.panYStart) * eased + breathY;

    this.shaderProcessor.mainUniforms.uZoom.value = zoom;
    this.shaderProcessor.mainUniforms.uPanOffset.value.set(panX, panY);
  }

  // ─── Visual transitions ────────────────────────────────

  /**
   * Dissolvenza verso un set di immagini. Se ne corre già una verso un altro
   * set (due salti ravvicinati), prima di metà cambia destinazione, dopo si
   * conclude e parte quella nuova.
   */
  _dissolveTo(imageSet, direction) {
    const uniforms = this.shaderProcessor.mainUniforms;
    if (this._dissolveInProgress) {
      if (this.satelliteLayer.targetSet === imageSet) return;
      if (uniforms.uDissolveProgress.value >= 0.5) {
        this.satelliteLayer.completeTransition();
        this._stopDissolve();
      }
    }
    this.satelliteLayer.switchToSet(imageSet);
    if (!this._dissolveInProgress) {
      if (direction !== undefined) uniforms.uDissolveDirection.value = direction;
      this._animateDissolve();
    }
  }

  /** Ferma l'animazione in corso, l'immagine corrente resta a schermo. */
  _stopDissolve() {
    this._dissolveId++;
    this._dissolveInProgress = false;
    this.shaderProcessor.mainUniforms.uDissolveProgress.value = 0;
  }

  _animateDissolve() {
    if (this._dissolveInProgress) return;
    this._dissolveInProgress = true;

    const id = ++this._dissolveId;
    const startTime = performance.now();
    const duration = 10000;

    const animate = () => {
      if (id !== this._dissolveId) return; // annullata dal ritorno alla schermata iniziale
      const progress = Math.min((performance.now() - startTime) / duration, 1);
      this.shaderProcessor.mainUniforms.uDissolveProgress.value = progress;

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        this.satelliteLayer.completeTransition();
        this.shaderProcessor.mainUniforms.uDissolveProgress.value = 0;
        this._dissolveInProgress = false;
      }
    };
    animate();
  }

  // ─── Resize ──────────────────────────────────────────────

  _setupResize() {
    window.addEventListener('resize', () => {
      this.sceneManager.onResize();
      this.shaderProcessor.onResize();
    });
  }

  // ─── Audio control (shared by both modes) ────────────────

  _toggleAudio() {
    if (!this.audioEngine) return;
    const ctx = this.audioEngine.context;
    if (!ctx) return;

    if (ctx.state === 'running') {
      this._muteAudio();
    } else if (ctx.state === 'suspended') {
      this._unmuteAudio();
    }
  }

  _muteAudio() {
    if (!this.audioEngine) return;
    const ctx = this.audioEngine.context;
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    this.audioEngine._masterGain.gain.cancelScheduledValues(now);
    this.audioEngine._masterGain.gain.setValueAtTime(this.audioEngine._masterGain.gain.value, now);
    this.audioEngine._masterGain.gain.linearRampToValueAtTime(0, now + 0.5);
    setTimeout(() => ctx.suspend(), 600);
  }

  _unmuteAudio() {
    if (!this.audioEngine) return;
    const ctx = this.audioEngine.context;
    if (!ctx || ctx.state !== 'suspended') return;

    ctx.resume().then(() => {
      const now = ctx.currentTime;
      this.audioEngine._masterGain.gain.setValueAtTime(0, now);
      this.audioEngine._masterGain.gain.linearRampToValueAtTime(1.0, now + 0.5);
    });
  }

  // ─── Completion ──────────────────────────────────────────

  _handleCompletion() {
    if (this._completionStarted) return;
    this._completionStarted = true;
    this._dismissConfirmOverlay(); // il finale chiude una domanda di uscita rimasta aperta
    console.log('[Terra Viva] Composition complete, starting fade out');

    // Timer registrati per poterli annullare in resetToWelcome
    this._completionTimers = [];

    const ctx = this.audioEngine?.context;
    if (ctx && ctx.state === 'running') {
      const now = ctx.currentTime;

      if (this.granularSynth) this.granularSynth.setVolume(0, 6);
      if (this.pulseLayer) {
        this.pulseLayer.setVolume(0, 4);
        this.pulseLayer.setPattern(null);
      }

      this.audioEngine.setReverbMix(0.9, 0.1, 3);
      this._completionTimers.push(setTimeout(() => {
        if (ctx.state === 'running') {
          this.audioEngine.setReverbMix(0, 1, 5);
        }
      }, 3000));

      if (this.resonantDrones) this.resonantDrones.setVolume(0, 8);

      this.audioEngine._masterGain.gain.cancelScheduledValues(now);
      this.audioEngine._masterGain.gain.setValueAtTime(this.audioEngine._masterGain.gain.value, now);
      this.audioEngine._masterGain.gain.linearRampToValueAtTime(0, now + 8);
    }

    // Visual fade out (uFade nel render loop)
    this._fadeStartTime = performance.now();

    // Hide mode-specific UI
    if (this._modeController?.dispose) this._modeController.dispose();

    // Credits after 11s
    this._completionTimers.push(setTimeout(() => this._showCredits(), 11000));
  }

  // ─── Return to WelcomeScreen ──────────────────────────────

  showReturnConfirmation() {
    if (this._confirmOverlay || this._resetting) return;

    const overlay = document.createElement('div');
    overlay.style.cssText = `
      position: fixed; inset: 0; z-index: 300;
      display: flex; align-items: center; justify-content: center;
      background: rgba(10, 10, 15, 0.7);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      opacity: 0; transition: opacity 300ms ease;
    `;
    overlay.innerHTML = `
      <div style="text-align: center;">
        <p style="font-family: var(--font-ui); font-size: 1.1rem; color: var(--color-text-primary); margin-bottom: 8px;">
          Tornare alla schermata iniziale?
        </p>
        <p style="font-family: var(--font-ui); font-size: 0.95rem; color: var(--color-text-primary); opacity: 0.85; margin-bottom: 24px;">
          Return to the start screen?
        </p>
        <div style="display: flex; gap: 16px; justify-content: center;">
          <button data-action="yes" style="
            background: none; border: 1px solid var(--color-atmosphere);
            color: var(--color-text-primary); padding: 10px 32px;
            font-family: var(--font-ui); font-size: 0.9rem;
            letter-spacing: 0.04em; cursor: pointer;
            transition: background 300ms ease;
          ">Sì / Yes</button>
          <button data-action="no" style="
            background: none; border: 1px solid var(--color-atmosphere);
            color: var(--color-text-primary); padding: 10px 32px;
            font-family: var(--font-ui); font-size: 0.9rem;
            letter-spacing: 0.04em; cursor: pointer;
            transition: background 300ms ease;
          ">No</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    requestAnimationFrame(() => { overlay.style.opacity = '1'; });
    this._confirmOverlay = overlay;

    overlay.querySelector('[data-action="yes"]').addEventListener('click', () => {
      this._dismissConfirmOverlay();
      this.resetToWelcome();
    });
    overlay.querySelector('[data-action="no"]').addEventListener('click', () => {
      this._dismissConfirmOverlay();
    });
  }

  _dismissConfirmOverlay() {
    if (!this._confirmOverlay) return;
    this._confirmOverlay.style.opacity = '0';
    const el = this._confirmOverlay;
    this._confirmOverlay = null;
    el.style.pointerEvents = 'none';
    el.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    setTimeout(() => el.remove(), 400);
  }

  /** Toglie la didascalia in corso, a schermo e nel pannello di Esplora. */
  _clearCaption() {
    const overlay = this.textOverlay;
    if (!overlay) return;
    clearTimeout(overlay._hideTimeout);
    clearTimeout(overlay._removeTimeout);
    overlay._currentElement?.remove();
    overlay._currentElement = null;
    overlay._isShowing = false;
    this.eventBus.emit('text:shown', '');
  }

  /** Prima immagine dell'opera, subito e senza dissolvenza. */
  _showFirstImage() {
    this._stopDissolve();
    this.shaderProcessor.mainUniforms.uDissolveDirection.value = 0;
    this.shaderProcessor.mainUniforms.uTransitionStyle.value = 0;
    this.satelliteLayer.cancelTransition();
    this.satelliteLayer.switchToSet('ice', 0);
    this.satelliteLayer.completeTransition();
    this._updateGranularImageSource();
  }

  /**
   * Suoni allo stato d'apertura (1950), con rampe di mezzo secondo, o subito
   * se l'audio è sospeso (silenziato), perché lì le rampe resterebbero ferme.
   * La cache del DataSonifier riceve i valori del drone appena impostati: se
   * restasse vuota, il primo fotogramma sostituirebbe queste rampe con le sue
   * da 4 secondi e l'esecuzione dopo ripartirebbe con un glissando.
   */
  _resetSound() {
    this.pulseLayer?.setPattern(null);
    this.pulseLayer?.setIntensity(0.6);

    const ramp = this.audioEngine?.context?.state === 'running' ? 0.5 : 0;
    this.resonantDrones?.setBaseFrequency(CONFIG.DRONE_BASE_FREQ_MIN, ramp);
    this.resonantDrones?.setActiveHarmonics(2, ramp);
    this.resonantDrones?.setFilterCutoff(800, ramp);
    if (this.dataSonifier) {
      const last = this.dataSonifier._lastValues;
      for (const k of Object.keys(last)) last[k] = -1;
      last.droneBaseFrequency = CONFIG.DRONE_BASE_FREQ_MIN;
      last.droneHarmonics = 2;
    }

    if (this.granularSynth) {
      this.granularSynth.droneBaseFrequency = CONFIG.DRONE_BASE_FREQ_MIN;
      this.granularSynth.scanSpeed = 0;
      this.granularSynth.scanPattern = 'linear';
      this.granularSynth._scanAngle = 0;
      this.granularSynth.scanPosition.x = 0.5;
      this.granularSynth.scanPosition.y = 0.5;
    }
  }

  /**
   * Riporta l'opera al primo istante, per una registrazione intera. La
   * timeline riparte quando i suoni sono arrivati allo stato d'apertura.
   * @returns {Promise<boolean>} false se nel frattempo si è usciti o si è scelto
   *   un altro punto dell'opera
   */
  async restartComposition() {
    const mode = this._modeController;
    this.timeline.reset();
    this._clearCaption();
    this._showFirstImage();
    this._resetSound();
    this.spatialMixer.applySectionMix(0, 0.5);

    await new Promise((r) => setTimeout(r, 600));
    if (this._resetting || this._modeController !== mode) return false;
    if (this.timeline.isPlaying || this.timeline.currentTime > 0) return false;

    this._applyPulsePattern(0);
    this.textScheduler.reset(this.sceneManager.clock.elapsedTime);
    this.timeline.play();
    return true;
  }

  async resetToWelcome() {
    if (this._resetting) return;
    this._resetting = true;

    // Azzerare SUBITO la timeline (non dopo la scelta del modo): il render
    // loop continua a girare durante tutto il reset e, con la timeline ancora
    // alla fine, (a) il check di completamento rifarebbe scattare
    // _handleCompletion appena _completionStarted torna false (crediti
    // fantasma 11 s dopo, canvas in fade sopra la nuova esecuzione),
    // (b) il DataSonifier riporterebbe il drone ai valori del 2025
    // disfacendo il reset, con glissando discendente udibile alla ripartenza.
    this.timeline.reset();

    // Annullare i timer pendenti del completamento (crediti, coda riverbero)
    (this._completionTimers || []).forEach((t) => clearTimeout(t));
    this._completionTimers = [];

    // Il decay del singolo onset continua dentro l'AudioBuffer ed è già click-free.
    this.pulseLayer?.setVolume(0, 0.5);
    this._resetSound();

    // Fade out audio (1s)
    const ctx = this.audioEngine?.context;
    if (ctx && ctx.state === 'running') {
      const now = ctx.currentTime;
      this.audioEngine._masterGain.gain.cancelScheduledValues(now);
      this.audioEngine._masterGain.gain.setValueAtTime(
        this.audioEngine._masterGain.gain.value, now
      );
      this.audioEngine._masterGain.gain.linearRampToValueAtTime(0, now + 1);
    }

    // Dispose current mode
    if (this._modeController?.dispose) this._modeController.dispose();
    this._modeController = null;

    // Exit fullscreen
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    // Reset visual state
    this._stopDissolve();
    this._completionStarted = false;
    document.body.classList.remove('performance-mode', 'performance-mode--bilingual');

    // Remove credits overlay and any lingering overlays
    document.querySelectorAll('[style*="z-index: 100"]').forEach(el => el.remove());

    this._clearCaption();

    // Wait for audio fade
    await new Promise(r => setTimeout(r, 1100));

    // Suspend AudioContext while on welcome screen
    if (ctx?.state === 'running') {
      await ctx.suspend();
    }

    // Defensive cleanup: any leftover welcome screen from a half-completed
    // previous reset would show double overlays and confuse mode selection.
    const stale = document.querySelectorAll('.welcome-screen');
    if (stale.length > 0) {
      console.warn(`[Terra Viva] Removing ${stale.length} stale welcome screen(s) before restart`);
      stale.forEach(el => el.remove());
    }

    // Show WelcomeScreen (resources already loaded)
    const welcomeScreen = new WelcomeScreen({ skipLoading: true });
    const choice = welcomeScreen.show();

    // Dietro la schermata iniziale il canvas torna alla prima immagine
    this._fadeStartTime = null;
    this._showFirstImage();

    const mode = await choice;
    this.state.set('mode', mode);

    // Resume AudioContext and restore gain
    // (la timeline è già stata azzerata in testa al reset; l'evento
    // audio:started riattiva anche il pattern pulse della sezione 0)
    this.audioEngine._started = false; // allow _ensureAudioRunning to ramp gain
    await this._ensureAudioRunning();

    // Re-apply initial section mix and volumes (oscillators already started)
    this.spatialMixer.applySectionMix(0, 0.1);
    if (this.resonantDrones) {
      this.resonantDrones.setVolume(0.8, 0.5);
    }

    // Ensure granular synth is running
    if (!this.granularSynth._isRunning) {
      this.granularSynth.start();
    }
    this.granularSynth._nextGrainTime = this.audioEngine.context.currentTime;
    this.granularSynth.setVolume(0.08, 0.5);

    this.textScheduler.reset(this.sceneManager.clock.elapsedTime);
    this.state.set('interactionLevel', 0);

    // Initialize chosen mode
    if (mode === 'performance') {
      this._modeController = new PerformanceMode(this);
    } else if (mode === 'auto') {
      this._modeController = new AutoPerformanceMode(this);
    } else if (mode === 'sonification') {
      this._modeController = new SonificationMode(this);
    } else if (mode === 'datasonification') {
      this._modeController = new DataSonificationMode(this);
    } else {
      this._modeController = new ExplorationMode(this);
    }
    try {
      await this._modeController.init();
    } finally {
      this._resetting = false;
    }
    console.log(`[Terra Viva] Restarted, ${mode} mode`);
  }

  _showCredits() {
    const credits = document.createElement('div');
    credits.style.cssText = `
      position: fixed; inset: 0; z-index: 100;
      display: flex; flex-direction: column;
      align-items: center; justify-content: center;
      background: var(--color-void);
      opacity: 0; transition: opacity 2s ease-in;
      font-family: var(--font-display);
      color: var(--color-ice);
      text-align: center;
    `;
    credits.innerHTML = `
      <h1 style="font-size: 57.6px; font-weight: 400; letter-spacing: 0.15em; margin-bottom: 24px;">TERRA VIVA</h1>
      <p style="font-size: 19.2px; opacity: 0.6; margin-bottom: 12px;">ESA Copernicus &middot; Università di Roma Tor Vergata</p>
      <p style="font-size: 16.8px; opacity: 0.4; margin-bottom: 40px;">Francesco Mariano &middot; 2026</p>
      <button style="
        background: none; border: 1px solid rgba(168, 197, 214, 0.3);
        color: var(--color-text-secondary, #6a7a88); padding: 10px 32px;
        font-family: var(--font-ui, sans-serif); font-size: 0.85rem;
        letter-spacing: 0.06em; cursor: pointer; opacity: 0;
        transition: opacity 2s ease 3s, background 300ms ease;
      " onmouseover="this.style.background='rgba(26,35,50,0.5)'"
         onmouseout="this.style.background='none'"
         id="credits-restart">Ricomincia / Restart</button>
    `;
    document.body.appendChild(credits);

    requestAnimationFrame(() => {
      credits.style.opacity = '1';
      const restartBtn = document.getElementById('credits-restart');
      if (restartBtn) {
        restartBtn.style.opacity = '1';
        restartBtn.addEventListener('click', () => this.resetToWelcome());
      }
    });
    // Also allow click anywhere on credits to restart
    credits.addEventListener('click', (e) => {
      if (e.target.id !== 'credits-restart') {
        this.resetToWelcome();
      }
    });
    credits.style.cursor = 'pointer';
    console.log('[Terra Viva] Credits shown');
  }
}

// --- Boot ---
const app = new TerraViva();
app.init();

// Expose to console for diagnostics in dev mode (e.g. app.timeline.goToSection(4))
if (import.meta.env?.DEV) {
  window.app = app;
}

// --- Service Worker: registrazione con aggiornamento controllato ---
// Tre livelli di garanzia che chi ha il link veda sempre l'ultima versione:
// 1. index.html e sw.js viaggiano con no-cache (vercel.json) e la navigazione
//    è network-first nel SW: a ogni apertura l'index è fresco.
// 2. Script e stili hanno l'hash nel nome e i dati la versione nell'indirizzo:
//    un codice nuovo non riceve mai file della versione prima.
// 3. Se un aggiornamento arriva mentre la pagina è aperta: in welcome si
//    applica da solo (reload trasparente), durante la performance compare un
//    invito discreto e il reload avviene solo su click. Ricontrollo ogni
//    30 minuti e quando il tab torna visibile.
if ('serviceWorker' in navigator) {
  let reloadingForUpdate = false;

  // Schermata iniziale aperta e modalità ancora da scegliere: nulla da interrompere
  const isChoosing = () => !!document.querySelector('.welcome-screen:not(.welcome-screen--hidden)');

  const reload = () => {
    if (reloadingForUpdate) return;
    reloadingForUpdate = true;
    location.reload();
  };

  const applyUpdate = (reg, { accepted }) => {
    if (!reg.waiting) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Se nel frattempo è partita un'esecuzione, il ricaricamento aspetta un clic
      if (accepted || isChoosing()) reload();
      else showUpdateToast(reload);
    }, { once: true });
    reg.waiting.postMessage({ type: 'SKIP_WAITING' });
  };

  const showUpdateToast = (onAccept) => {
    if (document.getElementById('tv-update-toast')) return;
    const toast = document.createElement('button');
    toast.id = 'tv-update-toast';
    toast.innerHTML = 'Nuova versione disponibile &middot; clicca per aggiornare<br>New version available &middot; click to update';
    toast.style.cssText = `
      position: fixed; right: 20px; bottom: 20px; z-index: 400;
      background: rgba(10, 14, 20, 0.92); color: rgba(255, 255, 255, 0.92);
      border: 1px solid rgba(168, 197, 214, 0.4); border-radius: 4px;
      padding: 12px 18px; font-family: var(--font-ui, sans-serif);
      font-size: 0.8rem; line-height: 1.5; letter-spacing: 0.03em;
      cursor: pointer; text-align: left;
    `;
    toast.addEventListener('click', () => {
      toast.remove();
      onAccept();
    });
    document.body.appendChild(toast);
  };

  const onUpdateReady = (reg) => {
    if (isChoosing()) {
      applyUpdate(reg, { accepted: false });
    } else {
      showUpdateToast(() => applyUpdate(reg, { accepted: true }));
    }
  };

  // Prima visita: i caratteri arrivano prima che il service worker prenda il
  // controllo. Si richiedono una volta, così restano disponibili senza rete.
  if (!navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      performance.getEntriesByType('resource')
        .map((e) => e.name)
        .filter((url) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url))
        .forEach((url) => fetch(url, { mode: 'cors' }).catch(() => {}));
    }, { once: true });
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(reg => {
        console.log('[SW] Registered:', reg.scope);

        // Update già in waiting da una visita precedente
        if (reg.waiting && navigator.serviceWorker.controller) {
          onUpdateReady(reg);
        }

        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            // 'installed' con un controller già attivo = aggiornamento pronto
            // (senza controller è la prima installazione: nulla da fare)
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              onUpdateReady(reg);
            }
          });
        });

        setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => {});
          }
        });
      })
      .catch(err => console.warn('[SW] Registration failed:', err));
  });
}
