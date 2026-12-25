/**
 * WelcomeScreen, initial mode selection before the composition starts.
 * Pre-loads assets in background while the user reads.
 * Returns chosen mode: 'exploration' or 'performance'.
 */
export class WelcomeScreen {
  constructor({ skipLoading = false } = {}) {
    this._container = null;
    this._exploreBtn = null;
    this._performBtn = null;
    this._loadingLabel = null;
    this._progressFill = null;
    this._ready = skipLoading;
    this._skipLoading = skipLoading;
    this._resolve = null;
    this._slowTimer = null;
  }

  /**
   * Show the welcome screen. Returns a promise that resolves with the chosen mode.
   * @returns {Promise<'exploration' | 'performance'>}
   */
  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      this._build();

      // Slow connection warning after 10s
      this._slowTimer = setTimeout(() => {
        if (!this._ready && this._loadingLabel) {
          this._loadingLabel.textContent = 'Caricamento in corso, la connessione potrebbe essere lenta... / Still loading, the connection may be slow...';
        }
      }, 10000);
    });
  }

  /** Call when background loading completes, enables buttons. */
  setReady() {
    this._ready = true;
    if (this._slowTimer) clearTimeout(this._slowTimer);
    if (this._exploreBtn) this._exploreBtn.disabled = false;
    if (this._autoBtn) this._autoBtn.disabled = false;
    if (this._sonifyBtn) this._sonifyBtn.disabled = false;
    if (this._dataBtn) this._dataBtn.disabled = false;
    if (this._performBtn) this._performBtn.disabled = false;
    if (this._loadingLabel) this._loadingLabel.style.opacity = '0';
    if (this._progressFill) this._progressFill.style.width = '100%';
  }

  /**
   * Update loading progress.
   * @param {number} ratio - 0 to 1
   * @param {string} message - status text
   */
  setProgress(ratio, message) {
    if (this._loadingLabel) this._loadingLabel.textContent = message;
    if (this._progressFill) this._progressFill.style.width = `${ratio * 100}%`;
  }

  _build() {
    this._container = document.createElement('div');
    this._container.className = 'welcome-screen';

    this._container.innerHTML = `
      <div class="welcome-screen__inner">
        <h1 class="welcome-screen__title">TERRA VIVA</h1>
        <p class="welcome-screen__subtitle">ESA Copernicus &middot; Tor Vergata</p>
        <p class="welcome-screen__description">
          Un'opera audiovisiva interattiva sul cambiamento climatico<br>
          An interactive audiovisual work on climate change
        </p>
        <div class="welcome-screen__buttons">
          <button class="welcome-screen__btn" data-mode="exploration" disabled>Esplora / Explore</button>
          <button class="welcome-screen__btn" data-mode="auto" disabled>Auto Performance</button>
          <button class="welcome-screen__btn" data-mode="sonification" disabled>Sonificazione / Sonification</button>
          <button class="welcome-screen__btn" data-mode="datasonification" disabled>Dati Climatici / Climate Data</button>
          <button class="welcome-screen__btn welcome-screen__btn--secondary" data-mode="performance" disabled>Performance Live</button>
        </div>
        <p class="welcome-screen__loading">Caricamento... / Loading...</p>
        <div class="welcome-screen__progress">
          <div class="welcome-screen__progress-fill"></div>
        </div>
        <p class="welcome-screen__credits"><span>Francesco Mariano &middot; 2026</span></p>
        <button class="welcome-screen__docs-btn">Documentazione / Documentation</button>
        <p class="welcome-screen__version">v1.3.2</p>
      </div>
    `;

    document.body.appendChild(this._container);

    this._exploreBtn = this._container.querySelector('[data-mode="exploration"]');
    this._autoBtn = this._container.querySelector('[data-mode="auto"]');
    this._sonifyBtn = this._container.querySelector('[data-mode="sonification"]');
    this._dataBtn = this._container.querySelector('[data-mode="datasonification"]');
    this._performBtn = this._container.querySelector('[data-mode="performance"]');
    this._loadingLabel = this._container.querySelector('.welcome-screen__loading');
    this._progressFill = this._container.querySelector('.welcome-screen__progress-fill');

    if (this._ready) {
      this._exploreBtn.disabled = false;
      this._autoBtn.disabled = false;
      this._sonifyBtn.disabled = false;
      if (this._dataBtn) this._dataBtn.disabled = false;
      this._performBtn.disabled = false;
      this._loadingLabel.style.opacity = '0';
      this._progressFill.style.width = '100%';
    }

    if (this._skipLoading) {
      this._loadingLabel.style.display = 'none';
      this._container.querySelector('.welcome-screen__progress').style.display = 'none';
    }

    this._exploreBtn.addEventListener('click', () => this._select('exploration'));
    this._autoBtn.addEventListener('click', () => this._select('auto'));
    this._sonifyBtn.addEventListener('click', () => this._select('sonification'));
    if (this._dataBtn) this._dataBtn.addEventListener('click', () => this._select('datasonification'));
    this._performBtn.addEventListener('click', () => this._select('performance'));

    // Documentazione
    const docsBtn = this._container.querySelector('.welcome-screen__docs-btn');
    if (docsBtn) docsBtn.addEventListener('click', () => this._showDocs());
  }

  _showDocs() {
    const overlay = document.createElement('div');
    overlay.style.cssText = `
      position: fixed; inset: 0; z-index: 250;
      background: rgba(10, 10, 15, 0.95);
      overflow-y: auto; padding: 40px;
      opacity: 0; transition: opacity 400ms ease;
    `;
    overlay.innerHTML = `
      <div style="max-width: 700px; margin: 0 auto; font-family: var(--font-ui, sans-serif); color: rgba(200,210,220,0.85); line-height: 1.7;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px;">
          <h2 style="font-family: var(--font-display, serif); font-size: 1.6rem; color: var(--color-ice, #a8c5d6); font-weight: 400;">Documentazione</h2>
          <button class="docs-close" style="background: none; border: none; color: rgba(168,197,214,0.5); font-size: 1.4rem; cursor: pointer;">✕</button>
        </div>

        <h3 style="font-size: 1rem; color: rgba(168,197,214,0.6); margin: 24px 0 12px; letter-spacing: 0.05em;">MODALITÀ</h3>

        <div style="font-size: 0.85rem; margin-bottom: 8px;">
          <strong style="color: rgba(168,197,214,0.8);">Esplora</strong>: Composizione interattiva di 5 minuti. L'utente esplora le immagini satellitari con il mouse o con un dito, il suono cambia in base ai pixel. Timeline automatica con 5 sezioni: Equilibrio (1950-1979), Segnali (1980-1999), Accelerazione (2000-2019), Crisi (2020-2025), Ascolto (2025). Nella sintesi granulare ogni pixel campionato genera un frammento sonoro. La luminosità ne determina la frequenza, la tinta la posizione stereo, il rosso e il verde il timbro, il blu la durata.
        </div>

        <div style="font-size: 0.85rem; margin-bottom: 8px;">
          <strong style="color: rgba(168,197,214,0.8);">Auto Performance</strong>: Esecuzione automatica senza intervento umano. Stessa composizione della modalità Esplora, con traiettorie di scansione pre-programmate per ogni sezione (spirale, sweep, lemniscata, salti, ritorno). Dati climatici visualizzati in tempo reale.
        </div>

        <div style="font-size: 0.85rem; margin-bottom: 8px;">
          <strong style="color: rgba(168,197,214,0.8);">Sonificazione</strong>: Una playhead verticale scorre sull'immagine da sinistra a destra, leggendo ogni colonna di pixel come uno spettro sonoro. Sintesi ibrida: 16 bande di rumore rosa filtrato (sottrattivo) per la texture di base, 32 oscillatori sinusoidali (additivo) attivati solo ai bordi e alle strutture. Pre-analisi dell'immagine con classificazione del terreno (acqua, ghiaccio, vegetazione, urbano, nuvole). Ogni tipo di terreno ha un profilo sonoro specifico.
        </div>

        <div style="font-size: 0.85rem; margin-bottom: 8px;">
          <strong style="color: rgba(168,197,214,0.8);">Dati Climatici</strong>: Viaggio sonoro dal 1950 al 2025 in 4 minuti. Quattro variabili climatiche guidano direttamente l'audio: temperatura → frequenza drone (da 55 a 200 Hz), CO₂ → densità armonica, ghiacci artici → texture cristallina, livello del mare → profondità riverbero. Coda finale con la risonanza di Schumann (62,64 Hz).
        </div>

        <div style="font-size: 0.85rem; margin-bottom: 8px;">
          <strong style="color: rgba(168,197,214,0.8);">Performance Live</strong>: Esplorazione lenta dell'immagine satellitare con reazione audio immediata. Mouse o tocco innescano onset ritmici sui pixel del punto d'ascolto, che segue il cursore. Tasti A/S/D/F per pattern ritmici a BPM regolabile (Q/W), 1-5 per cambio sezione, spazio per avviare o fermare il pattern scelto. Pensata per esecuzioni dal vivo, supporta anche controller MIDI esterno.
        </div>

        <h3 style="font-size: 1rem; color: rgba(168,197,214,0.6); margin: 28px 0 12px; letter-spacing: 0.05em;">RISONANZA DI SCHUMANN</h3>

        <div style="font-size: 0.85rem; margin-bottom: 8px;">
          La frequenza elettromagnetica naturale della cavità Terra-ionosfera è 7,83 Hz (W.O. Schumann, 1952). È l'unica frequenza con significato fisico rigoroso quando si parla di "frequenza della Terra": onde stazionarie eccitate dai ~50 fulmini al secondo su scala globale.
        </div>
        <div style="font-size: 0.85rem; margin-bottom: 8px;">
          In Terra Viva, la Schumann è integrata come fondamento del sistema audio: le frequenze di vibrato dei droni derivano dalle armoniche Schumann (7.83, 14.3, 20.8, 27.3 Hz). Nella modalità Dati Climatici, un LFO a 7,83 Hz modula il filtro del drone, e la coda finale suona la prima trasposizione udibile (62,64 Hz = 7,83 × 8).
        </div>

        <h3 style="font-size: 1rem; color: rgba(168,197,214,0.6); margin: 28px 0 12px; letter-spacing: 0.05em;">FONTI DATI</h3>

        <div style="font-size: 0.8rem; color: rgba(168,197,214,0.4); line-height: 1.8;">
          Immagini: Copernicus Sentinel, ESA, EUMETSAT, NASA, Cities at Night, Airbus DS e GEOSAT<br>
          Temperatura: NASA GISS Surface Temperature Analysis (GISTEMP v4), media annua, base 1951-1980<br>
          CO₂: NOAA Global Monitoring Laboratory, Mauna Loa, media annua<br>
          Ghiacci artici: NSIDC Sea Ice Index v4, estensione media di settembre<br>
          Livello del mare: NOAA Laboratory for Satellite Altimetry (STAR), media annua rispetto al 1993, serie fino al 2024<br>
          Risonanza Schumann: Schumann W.O. (1952), Nickolaenko & Hayakawa (2002)
        </div>

        <h3 style="font-size: 1rem; color: rgba(168,197,214,0.6); margin: 28px 0 12px; letter-spacing: 0.05em;">CREDITI</h3>

        <div style="font-size: 0.8rem; color: rgba(168,197,214,0.4); line-height: 1.8;">
          Composizione e sviluppo: Francesco Mariano<br>
          Nell'ambito della collaborazione tra Università di Roma Tor Vergata e Agenzia Spaziale Europea<br>
          Master in Sonic Arts, Prof. Giovanni Costantini<br>
          Sviluppo assistito da Claude (Anthropic)<br>
          ${this._container.querySelector('.welcome-screen__version')?.textContent || ''}
        </div>

        <div style="margin-top: 32px; text-align: center;">
          <button class="docs-close-bottom" style="
            background: none; border: 1px solid rgba(168,197,214,0.2);
            color: rgba(168,197,214,0.5); padding: 10px 32px;
            font-family: var(--font-ui, sans-serif); font-size: 0.85rem;
            cursor: pointer; transition: background 300ms ease;
          ">Chiudi / Close</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    requestAnimationFrame(() => { overlay.style.opacity = '1'; });

    const close = () => {
      overlay.style.opacity = '0';
      setTimeout(() => overlay.remove(), 400);
    };
    overlay.querySelector('.docs-close').addEventListener('click', close);
    overlay.querySelector('.docs-close-bottom').addEventListener('click', close);
  }

  _select(mode) {
    // Fade out
    this._container.classList.add('welcome-screen--hidden');

    setTimeout(() => {
      this._container.remove();
      this._container = null;
      if (this._resolve) this._resolve(mode);
    }, 1000);
  }
}
