import { ClimateHUD } from '../ui/ClimateHUD.js';

/**
 * Auto-Performance Mode, unattended playback for concerts/exhibitions.
 * Fixed image order, synced texts, large climate HUD, Earth finale.
 */
export class AutoPerformanceMode {
  constructor(app) {
    this._app = app;
    this._eventBus = app.eventBus;
    this._elapsed = 0;
    this._scanX = 0.5;
    this._scanY = 0.5;
    this._sectionStartTime = 0;
    this._currentSection = -1;
    this._climateHud = null;
    this._backBtn = null;
    this._overlay = null;
    this._finaleStarted = false;
  }

  /**
   * Fixed image index per section (deterministic).
   * ice: 0=Drygalski, 1=Brunt, 2=Gunnbjorn
   * forests: 0=Amazzonia, 1=Bolivia, 2=Estuario, 3=Laos
   * oceans: 0=SharkBay, 1=Faial, 2=Maldive, 3=Belize
   * cities: 0=Guimaraes, 1=Siviglia, 2=StarCities, 3=Tokyo, 4=EuropaNotte
   * atmosphere: 0=TerraIntera, 1=Temperature, 2=NO2, 3=EuropaMosaico
   */
  /**
   * Image sequence: two images per section (dissolve halfway through).
   * [setName, imageIndex] pairs.
   */
  static IMAGE_SEQUENCE = [
    // Sezione 1 Equilibrio (60s): due immagini di ghiaccio
    { set: 'ice', index: 0, switchAt: 0.5 },      // ice-01 Drygalski
    { set: 'ice', index: 2 },                       // ice-04 Gunnbjorn

    // Sezione 2 Segnali (60s): due immagini di foreste
    { set: 'forests', index: 0, switchAt: 0.5 },   // forests-01 Amazzonia
    { set: 'forests', index: 2 },                    // forests-03 Estuario

    // Sezione 3 Accelerazione (75s): due immagini oceani
    { set: 'oceans', index: 2, switchAt: 0.5 },    // oceans-03 Maldive
    { set: 'oceans', index: 3 },                     // oceans-04 Belize

    // Sezione 4 Crisi (60s): due immagini città
    { set: 'cities', index: 3, switchAt: 0.5 },    // cities-04 Tokyo
    { set: 'cities', index: 4 },                     // cities-05 Europa notte

    // Sezione 5 Ascolto (45s): atmosfera → Terra (finale)
    { set: 'atmosphere', index: 2, switchAt: 0.6 }, // atmosphere-03 NO2 Sudafrica
    { set: 'atmosphere', index: 0 },                  // atmosphere-01 Terra intera (ULTIMA)
  ];

  /**
   * Synced texts: two texts per section (one per image).
   * First text at 6s, second after image switch.
   */
  static SECTION_TEXTS = [
    // Sezione 1 Equilibrio
    {
      it: "Drygalski Mountains, Antartide. Mezzanotte estiva: il sole non tramonta mai. Le ombre dei ghiacciai si estendono per chilometri.",
      en: "Drygalski Mountains, Antarctica. Summer midnight: the sun never sets. Glacier shadows stretch for kilometres."
    },
    {
      it: "Gunnbjorn Fjeld, Groenlandia. La vetta più alta dell'Artico. Un nunatak circondato da ghiaccio, la sua ombra si estende per 3 km.",
      en: "Gunnbjorn Fjeld, Greenland. The highest peak in the Arctic. A nunatak surrounded by ice, its shadow stretches 3 km."
    },

    // Sezione 2 Segnali
    {
      it: "Foresta amazzonica, Brasile. I meandri del fiume disegnano curve nell'oceano verde. Le zone rossastre ai margini: deforestazione.",
      en: "Amazon rainforest, Brazil. River meanders draw curves in the green ocean. Reddish zones at the edges: deforestation."
    },
    {
      it: "Estuario del Rio delle Amazzoni, Sentinel-3. I sedimenti marroni si espandono nell'oceano. La foresta perde terra, il mare la riceve.",
      en: "Amazon River estuary, Sentinel-3. Brown sediments spread into the ocean. The forest loses soil, the sea receives it."
    },

    // Sezione 3 Accelerazione
    {
      it: "Maldive, Oceano Indiano. Atolli corallini e acque cristalline. Tra le prime nazioni che l'innalzamento del mare sommergerà.",
      en: "Maldives, Indian Ocean. Coral atolls and crystal waters. Among the first nations that rising seas will submerge."
    },
    {
      it: "Lighthouse Reef, Belize. Il Great Blue Hole: una dolina marina visibile dallo spazio. Le barriere coralline sbiancano con l'acqua più calda.",
      en: "Lighthouse Reef, Belize. The Great Blue Hole: an underwater sinkhole visible from space. Coral reefs bleach in warmer water."
    },

    // Sezione 4 Crisi
    {
      it: "Tokyo, 37,2 milioni di abitanti. La città più grande del mondo. Il 68% dell'umanità vivrà in aree urbane entro il 2050.",
      en: "Tokyo, 37.2 million inhabitants. The largest city in the world. 68% of humanity will live in urban areas by 2050."
    },
    {
      it: "Europa di notte. Le luci urbane disegnano la rete delle città. Il contrasto tra zone illuminate e buie rivela il consumo energetico.",
      en: "Europe at night. Urban lights draw the network of cities. The contrast between lit and dark zones reveals energy consumption."
    },

    // Sezione 5 Ascolto
    {
      it: "NO\u2082 sopra Johannesburg, Sentinel-5P. Dalla centrale a carbone ai polmoni della città. L'inquinamento reso visibile dallo spazio.",
      en: "NO\u2082 over Johannesburg, Sentinel-5P. From the coal power station to the city's lungs. Pollution made visible from space."
    },
    {
      it: "La Terra intera vista da 36.000 km. Un'immagine completa ogni 10 minuti. L'atmosfera sottile come una promessa.",
      en: "The entire Earth seen from 36,000 km. A complete image every 10 minutes. The atmosphere thin as a promise."
    },
  ];

  async init() {
    const app = this._app;

    // Fullscreen
    // Safari su iPhone non ha lo schermo intero per le pagine
    document.documentElement.requestFullscreen?.()?.catch(() => {});
    document.body.classList.add('performance-mode', 'performance-mode--bilingual');

    // Auto-play timeline
    app.timeline.play();

    // Force first image
    const firstImg = AutoPerformanceMode.IMAGE_SEQUENCE[0];
    app.satelliteLayer.switchToSet(firstImg.set, firstImg.index);
    setTimeout(() => app.satelliteLayer.completeTransition(), 200);

    // Keyboard
    this._keyHandler = (e) => {
      if (e.key === 'Escape') app._handleCompletion();
      else if (e.key === 'm' || e.key === 'M') app.showReturnConfirmation();
      else if (e.key >= '1' && e.key <= '5') {
        const idx = parseInt(e.key, 10) - 1;
        app.timeline.goToSection(idx);
        console.log(`[AutoPerformance] Jumped to section ${idx + 1}`);
      }
    };
    window.addEventListener('keydown', this._keyHandler);

    // Back button
    this._backBtn = document.createElement('button');
    this._backBtn.textContent = '\u2715';
    this._backBtn.style.cssText = `
      position: fixed; top: 16px; right: 16px; z-index: 60;
      background: none; border: none; color: rgba(168,197,214,0.25);
      font-size: 1.4rem; cursor: pointer; padding: 8px;
      transition: color 300ms ease;
    `;
    this._backBtn.addEventListener('mouseenter', () => { this._backBtn.style.color = 'rgba(168,197,214,0.7)'; });
    this._backBtn.addEventListener('mouseleave', () => { this._backBtn.style.color = 'rgba(168,197,214,0.25)'; });
    this._backBtn.addEventListener('click', () => app.showReturnConfirmation());
    document.body.appendChild(this._backBtn);

    // Large climate HUD (same style as DataSonification)
    this._buildHUD();

    // Schedule images and texts
    this._textTimers = [];
    this._midSectionSwitched = new Set();
    this._scheduleAll();

    console.log('[AutoPerformanceMode] Initialized');
  }

  _buildHUD() {
    this._overlay = document.createElement('div');
    this._overlay.style.cssText = `
      position: fixed; bottom: 20px; left: 20px; z-index: 55; pointer-events: none;
      padding: 20px 24px; font-family: var(--font-data, monospace);
      background: rgba(0, 0, 0, 0.85); border-radius: 4px;
      max-width: 480px;
    `;
    this._overlay.innerHTML = `
      <div style="margin-bottom: 20px;">
        <div class="ap-year" style="font-size: 3rem; color: rgba(255,255,255,0.7); font-weight: 300; letter-spacing: 0.1em;">1950</div>
      </div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px 40px; max-width: 500px;">
        <div>
          <div style="font-size: 0.65rem; color: rgba(255,255,255,0.4); text-transform: uppercase; letter-spacing: 0.1em;">Temperatura</div>
          <div class="ap-temp" style="font-size: 1.3rem; color: rgba(255,255,255,0.85);">-0.01\u00b0C</div>
          <div class="ap-temp-bar" style="height: 3px; background: rgba(255,255,255,0.2); margin-top: 4px; border-radius: 2px;">
            <div style="height: 100%; width: 0%; background: rgba(212,101,74,0.7); border-radius: 2px; transition: width 300ms;"></div>
          </div>
        </div>
        <div>
          <div style="font-size: 0.65rem; color: rgba(255,255,255,0.4); text-transform: uppercase; letter-spacing: 0.1em;">CO\u2082</div>
          <div class="ap-co2" style="font-size: 1.3rem; color: rgba(255,255,255,0.85);">315 ppm</div>
          <div class="ap-co2-bar" style="height: 3px; background: rgba(255,255,255,0.2); margin-top: 4px; border-radius: 2px;">
            <div style="height: 100%; width: 0%; background: rgba(255,255,255,0.7); border-radius: 2px; transition: width 300ms;"></div>
          </div>
        </div>
        <div>
          <div style="font-size: 0.65rem; color: rgba(255,255,255,0.4); text-transform: uppercase; letter-spacing: 0.1em;">Ghiacci artici</div>
          <div class="ap-ice" style="font-size: 1.3rem; color: rgba(255,255,255,0.85);">7.0M km\u00b2</div>
          <div class="ap-ice-bar" style="height: 3px; background: rgba(255,255,255,0.2); margin-top: 4px; border-radius: 2px;">
            <div style="height: 100%; width: 100%; background: rgba(255,255,255,0.7); border-radius: 2px; transition: width 300ms;"></div>
          </div>
        </div>
        <div>
          <div style="font-size: 0.65rem; color: rgba(255,255,255,0.4); text-transform: uppercase; letter-spacing: 0.1em;">Livello mare</div>
          <div class="ap-sea" style="font-size: 1.3rem; color: rgba(255,255,255,0.85);">+0 mm</div>
          <div class="ap-sea-bar" style="height: 3px; background: rgba(255,255,255,0.2); margin-top: 4px; border-radius: 2px;">
            <div style="height: 100%; width: 0%; background: rgba(255,255,255,0.6); border-radius: 2px; transition: width 300ms;"></div>
          </div>
        </div>
      </div>
      <div style="margin-top: 20px;">
        <div class="ap-progress" style="height: 2px; background: rgba(255,255,255,0.1); border-radius: 1px;">
          <div style="height: 100%; width: 0%; background: rgba(255,255,255,0.4); border-radius: 1px; transition: width 200ms;"></div>
        </div>
      </div>
    `;
    document.body.appendChild(this._overlay);
  }

  _updateHUD(displayData) {
    if (!this._overlay || !displayData) return;
    const el = this._overlay;
    const sign = displayData.temperature >= 0 ? '+' : '';

    const yearEl = el.querySelector('.ap-year');
    if (yearEl) yearEl.textContent = displayData.year ? Math.floor(displayData.year) : '';

    el.querySelector('.ap-temp').textContent = `${sign}${displayData.temperature.toFixed(2)}\u00b0C`;
    el.querySelector('.ap-co2').textContent = `${displayData.co2.toFixed(0)} ppm`;
    el.querySelector('.ap-ice').textContent = `${displayData.seaIce.toFixed(1)}M km\u00b2`;
    el.querySelector('.ap-sea').textContent = `${displayData.seaLevel >= 0 ? '+' : ''}${displayData.seaLevel.toFixed(0)} mm`;

    const tempNorm = Math.max(0, Math.min(1, (displayData.temperature + 0.17) / 1.65));
    const co2Norm = Math.max(0, Math.min(1, (displayData.co2 - 315) / (427 - 315)));
    const iceNorm = Math.max(0, Math.min(1, (displayData.seaIce - 3.0) / (7.05 - 3.0)));
    const seaNorm = Math.max(0, Math.min(1, displayData.seaLevel / 110));

    el.querySelector('.ap-temp-bar div').style.width = `${tempNorm * 100}%`;
    el.querySelector('.ap-co2-bar div').style.width = `${co2Norm * 100}%`;
    el.querySelector('.ap-ice-bar div').style.width = `${iceNorm * 100}%`;
    el.querySelector('.ap-sea-bar div').style.width = `${seaNorm * 100}%`;
    el.querySelector('.ap-progress div').style.width = `${(displayData.globalProgress || 0) * 100}%`;

    if (yearEl) {
      if (tempNorm > 0.5) {
        yearEl.style.color = `rgba(212, ${Math.floor(101 + (1-tempNorm)*100)}, 74, 0.7)`;
      } else {
        yearEl.style.color = 'rgba(255,255,255,0.7)';
      }
    }
  }

  /**
   * Schedule all images and texts with precise timing.
   * 2 images per section, 2 texts per section.
   *
   * Transition styles:
   * - Between images of same section: crossfade (style 1)
   * - Between sections: fade to black (style 2)
   * - Final to Earth: noise dissolve (style 0)
   */
  _scheduleAll() {
    const app = this._app;
    const sections = app.timeline.constructor.SECTIONS;
    const seq = AutoPerformanceMode.IMAGE_SEQUENCE;
    const texts = AutoPerformanceMode.SECTION_TEXTS;
    let cumulativeTime = 0;

    for (let i = 0; i < sections.length; i++) {
      const sectionDur = sections[i].duration;
      const imgA = seq[i * 2];
      const imgB = seq[i * 2 + 1];
      const textA = texts[i * 2];
      const textB = texts[i * 2 + 1];
      const switchAt = imgA?.switchAt || 0.5;
      const isFirstSection = (i === 0);
      const isLastSection = (i === sections.length - 1);

      // First image of section (from previous section = fade to black, except first)
      const imgATime = cumulativeTime * 1000;
      this._textTimers.push(setTimeout(() => {
        if (imgA && !this._finaleStarted) {
          // Between sections: fade to black (style 2)
          // First section: noise dissolve default
          const style = isFirstSection ? 0 : 2;
          app.shaderProcessor.mainUniforms.uTransitionStyle.value = style;
          app.satelliteLayer.switchToSet(imgA.set, imgA.index);
          app._animateDissolve();
        }
      }, imgATime));

      // First text: 6 seconds into section
      const textATime = (cumulativeTime + 6) * 1000;
      this._textTimers.push(setTimeout(() => {
        if (textA && app.textOverlay && !this._finaleStarted) {
          app.textOverlay.show(textA, { fadeIn: 2000, hold: 10000, fadeOut: 2000 });
        }
      }, textATime));

      // Second image: at switchAt point (same section = crossfade)
      const imgBTime = (cumulativeTime + sectionDur * switchAt) * 1000;
      this._textTimers.push(setTimeout(() => {
        if (imgB && !this._finaleStarted) {
          // Last section + last image = Earth finale with noise dissolve
          const style = (isLastSection) ? 0 : 1; // noise for Earth, crossfade otherwise
          app.shaderProcessor.mainUniforms.uTransitionStyle.value = style;
          app.satelliteLayer.switchToSet(imgB.set || imgA.set, imgB.index);
          app._animateDissolve();
        }
      }, imgBTime));

      // Second text
      const textBTime = (cumulativeTime + sectionDur * switchAt + 6) * 1000;
      this._textTimers.push(setTimeout(() => {
        if (textB && app.textOverlay && !this._finaleStarted) {
          app.textOverlay.show(textB, { fadeIn: 2000, hold: 10000, fadeOut: 2000 });
        }
      }, textBTime));

      cumulativeTime += sectionDur;
    }
  }

  // ─── Trajectories ─────────────────────────────────────

  static TRAJECTORIES = {
    equilibrium(t, elapsed) {
      const radius = 0.05 + t * 0.25;
      const angle = elapsed * 0.3;
      return { x: 0.5 + Math.cos(angle) * radius, y: 0.5 + Math.sin(angle * 0.7) * radius * 0.8 };
    },
    signals(t, elapsed) {
      const sweepX = 0.3 + Math.sin(elapsed * 0.2) * 0.35;
      const driftY = 0.4 + Math.sin(elapsed * 0.08) * 0.15 + t * 0.2;
      return { x: sweepX, y: driftY };
    },
    acceleration(t, elapsed) {
      const speed = 0.4 + t * 0.3;
      return { x: 0.5 + Math.sin(elapsed * speed) * 0.35, y: 0.5 + Math.sin(elapsed * speed * 2) * 0.25 };
    },
    crisis(t, elapsed) {
      const zones = [{ x: 0.2, y: 0.3 }, { x: 0.8, y: 0.2 }, { x: 0.6, y: 0.7 }, { x: 0.3, y: 0.8 }, { x: 0.7, y: 0.5 }, { x: 0.4, y: 0.4 }];
      const zoneTime = 8;
      const sectionElapsed = t * 60;
      const zi = Math.floor(sectionElapsed / zoneTime) % zones.length;
      const ni = (zi + 1) % zones.length;
      const s = ((sectionElapsed % zoneTime) / zoneTime);
      const sm = s * s * (3 - 2 * s);
      return { x: zones[zi].x + (zones[ni].x - zones[zi].x) * sm + Math.sin(elapsed * 3.1) * 0.03, y: zones[zi].y + (zones[ni].y - zones[zi].y) * sm + Math.cos(elapsed * 2.7) * 0.03 };
    },
    listening(t, elapsed) {
      const settle = 1 - t;
      return { x: 0.5 + Math.sin(elapsed * 0.1) * 0.08 * settle, y: 0.5 + Math.cos(elapsed * 0.07) * 0.06 * settle };
    },
  };

  static TRAJECTORY_KEYS = ['equilibrium', 'signals', 'acceleration', 'crisis', 'listening'];

  // ─── Update ─────────────────────────────────────────────

  update(elapsed, delta, character, displayData) {
    this._elapsed = elapsed;
    const app = this._app;
    const sectionIndex = app.timeline.sectionIndex;
    const sectionProgress = app.timeline._sectionProgress || 0;

    if (sectionIndex !== this._currentSection) {
      this._currentSection = sectionIndex;
      this._sectionStartTime = elapsed;
    }

    // Trajectory
    const key = AutoPerformanceMode.TRAJECTORY_KEYS[sectionIndex] || 'equilibrium';
    const trajectory = AutoPerformanceMode.TRAJECTORIES[key];
    const pos = trajectory(sectionProgress, elapsed);
    this._scanX += (pos.x - this._scanX) * 0.05;
    this._scanY += (pos.y - this._scanY) * 0.05;
    this._scanX = Math.max(0.05, Math.min(0.95, this._scanX));
    this._scanY = Math.max(0.05, Math.min(0.95, this._scanY));

    if (app.granularSynth) {
      app.granularSynth.scanPosition.x = this._scanX;
      app.granularSynth.scanPosition.y = this._scanY;
    }

    app.state.set('interactionLevel', 0.3 + sectionProgress * 0.4);

    // Update HUD
    this._updateHUD(displayData);

    // Check for finale (composition ended)
    if (app._completionStarted && !this._finaleStarted) {
      this._startFinale();
    }
  }

  // ─── Finale: Earth + zoom out + farewell text ───────────

  _startFinale() {
    this._finaleStarted = true;
    const app = this._app;

    // Switch to Earth image (atmosphere-01, the full disc with Africa)
    app.satelliteLayer.switchToSet('atmosphere', 0);
    app._animateDissolve();

    // Fade out HUD
    if (this._overlay) {
      this._overlay.style.transition = 'opacity 3s ease';
      this._overlay.style.opacity = '0';
    }

    // Show farewell text after 2 seconds (while Earth is still fully visible)
    setTimeout(() => {
      document.body.classList.remove('performance-mode', 'performance-mode--bilingual');
      if (app.textOverlay) {
        // Override text size for this special message
        app.textOverlay.show(
          {
            it: "Teniamola bene, \u00e8 casa nostra.",
            en: "Let's take good care of it. It is our home.",
          },
          { fadeIn: 3000, hold: 12000, fadeOut: 3000 }
        );
        // Make text larger (entrambe le lingue, gerarchia conservata)
        const itEl = app.textOverlay._container?.querySelector('.text-overlay__it');
        if (itEl) {
          itEl.style.fontSize = 'clamp(1.8rem, 4vw, 2.8rem)';
          itEl.style.fontWeight = '400';
          itEl.style.letterSpacing = '0.05em';
        }
        const enEl = app.textOverlay._container?.querySelector('.text-overlay__en');
        if (enEl) {
          enEl.style.fontSize = 'clamp(1.2rem, 2.4vw, 1.7rem)';
          enEl.style.letterSpacing = '0.04em';
        }
      }
    }, 2000);
  }

  // ─── Cleanup ────────────────────────────────────────────

  dispose() {
    if (this._keyHandler) window.removeEventListener('keydown', this._keyHandler);
    if (this._backBtn) this._backBtn.remove();
    if (this._overlay) this._overlay.remove();
    for (const t of (this._textTimers || [])) clearTimeout(t);
    // Nel finale la didascalia in corso tiene il suo formato (_startFinale)
    if (!this._app._completionStarted) {
      document.body.classList.remove('performance-mode', 'performance-mode--bilingual');
    }
  }
}
