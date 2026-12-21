/**
 * Renders poetic micro-texts as CSS-animated HTML overlay.
 * Supports dual language (IT/EN) with configurable animation.
 */
export class TextOverlay {
  constructor(eventBus) {
    this._eventBus = eventBus;
    this._container = null;
    this._currentElement = null;
    this._isShowing = false;
    this._hideTimeout = null;
    this._removeTimeout = null;
    this._create();
  }

  _create() {
    this._container = document.createElement('div');
    this._container.className = 'text-overlay';
    document.body.appendChild(this._container);
  }

  /**
   * Whether the overlay is currently displaying or animating a text.
   */
  get isBusy() {
    return this._isShowing;
  }

  /**
   * Show a text with fade-in, hold, fade-out.
   * Accepts either a string (legacy) or { it, en } object.
   */
  show(text, { fadeIn = 2500, hold = 8000, fadeOut = 2500 } = {}) {
    // Normalize input
    let it, en;
    if (typeof text === 'string') {
      it = text;
      en = null;
    } else if (text && typeof text === 'object') {
      it = text.it;
      en = text.en;
    } else {
      return;
    }

    if (!it) return;

    // Clear any pending timers
    if (this._hideTimeout) clearTimeout(this._hideTimeout);
    if (this._removeTimeout) clearTimeout(this._removeTimeout);

    // Remove previous text immediately if present
    if (this._currentElement) {
      this._currentElement.remove();
      this._currentElement = null;
    }

    // Build element
    const el = document.createElement('div');
    el.className = 'text-overlay__content';
    el.setAttribute('aria-live', 'polite');

    const itEl = document.createElement('p');
    itEl.className = 'text-overlay__it';
    itEl.textContent = it;
    el.appendChild(itEl);

    if (en) {
      const enEl = document.createElement('p');
      enEl.className = 'text-overlay__en';
      enEl.textContent = en;
      el.appendChild(enEl);
    }

    // Initial state: invisible, shifted down
    el.style.opacity = '0';
    el.style.transform = 'translateY(10px)';
    el.style.transition = `opacity ${fadeIn}ms ease-out, transform ${fadeIn}ms ease-out`;

    this._container.appendChild(el);
    this._currentElement = el;
    this._isShowing = true;

    // Notify panel
    this._eventBus.emit('text:shown', text);

    // Fade in
    requestAnimationFrame(() => {
      el.style.opacity = '1';
      el.style.transform = 'translateY(0)';
    });

    // After fade in + hold: fade out
    this._hideTimeout = setTimeout(() => {
      el.style.transition = `opacity ${fadeOut}ms ease-in, transform ${fadeOut}ms ease-in`;
      el.style.opacity = '0';
      el.style.transform = 'translateY(-10px)';

      // Remove after fade out completes
      this._removeTimeout = setTimeout(() => {
        if (this._currentElement === el) {
          el.remove();
          this._currentElement = null;
          this._isShowing = false;
        }
      }, fadeOut);
    }, fadeIn + hold);
  }

  dispose() {
    if (this._hideTimeout) clearTimeout(this._hideTimeout);
    if (this._removeTimeout) clearTimeout(this._removeTimeout);
    this._container?.remove();
  }
}
