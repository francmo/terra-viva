/**
 * DOM-based loading screen with progress bar and status messages.
 * Covers the canvas during initialization, then fades out.
 */
export class LoadingScreen {
  constructor() {
    this._element = null;
    this._progressBar = null;
    this._statusText = null;
    this._create();
  }

  _create() {
    this._element = document.createElement('div');
    this._element.id = 'loading-screen';
    this._element.setAttribute('role', 'progressbar');
    this._element.setAttribute('aria-label', 'Caricamento Terra Viva');
    this._element.innerHTML = `
      <div class="loading-content">
        <h1 class="loading-title">TERRA VIVA</h1>
        <p class="loading-subtitle">ESA Copernicus</p>
        <div class="loading-progress">
          <div class="loading-progress-bar"></div>
        </div>
        <p class="loading-status">Inizializzazione...</p>
      </div>
    `;
    document.body.appendChild(this._element);

    this._progressBar = this._element.querySelector('.loading-progress-bar');
    this._statusText = this._element.querySelector('.loading-status');
  }

  setProgress(value, status) {
    const clamped = Math.max(0, Math.min(1, value));
    this._progressBar.style.width = `${clamped * 100}%`;
    this._element.setAttribute('aria-valuenow', Math.round(clamped * 100));

    if (status) {
      this._statusText.textContent = status;
    }
  }

  async hide() {
    return new Promise((resolve) => {
      this._element.classList.add('loading-fade-out');

      const onEnd = () => {
        this._element.removeEventListener('transitionend', onEnd);
        this._element.remove();
        this._element = null;
        resolve();
      };

      this._element.addEventListener('transitionend', onEnd);

      // Fallback if transitionend never fires
      setTimeout(() => {
        if (this._element) {
          this._element.remove();
          this._element = null;
        }
        resolve();
      }, 2500);
    });
  }
}
