import { Timeline } from './Timeline.js';

/**
 * Coordinates when to request and display poetic texts.
 * Respects section textFrequency, transition blackouts,
 * and special rules for the final section.
 */
export class TextScheduler {
  constructor(eventBus, textGenerator, textOverlay, timeline, stateManager) {
    this._eventBus = eventBus;
    this._textGen = textGenerator;
    this._overlay = textOverlay;
    this._timeline = timeline;
    this._state = stateManager;

    this._lastTextTime = 0;        // elapsed time of last text trigger
    this._sectionStartTime = 0;    // when current section started
    this._isInTransition = false;
    this._currentSection = 0;
    this._listeningTextShown = false;  // only one text in section 5
    this._requesting = false;
    this._elapsed = 0;                 // last elapsed time seen from the render loop
    this._transitionTimer = null;

    this._setupEvents();
  }

  /**
   * Back to the opening state, as on the first run after loading.
   * @param {number} elapsed - Current render loop time in seconds
   */
  reset(elapsed) {
    clearTimeout(this._transitionTimer);
    this._isInTransition = false;
    this._currentSection = 0;
    this._sectionStartTime = 0;
    this._listeningTextShown = false;
    this._elapsed = elapsed;
    this._lastTextTime = elapsed;
  }

  _setupEvents() {
    this._eventBus.on('timeline:sectionChange', ({ toSection }) => {
      this._isInTransition = true;
      this._currentSection = toSection;
      this._sectionStartTime = this._timeline.currentTime;
      this._listeningTextShown = false;

      // End transition blackout after 5 seconds
      clearTimeout(this._transitionTimer);
      this._transitionTimer = setTimeout(() => {
        this._isInTransition = false;
      }, 5000);
    });
  }

  /**
   * Call every frame from the render loop.
   * @param {number} elapsed - Total elapsed time in seconds
   */
  update(elapsed) {
    this._elapsed = elapsed;
    if (this._isInTransition) return;
    if (this._overlay.isBusy) return;
    if (this._requesting) return;

    const section = Timeline.SECTIONS[this._currentSection];
    if (!section) return;

    const timeSinceSectionStart = this._timeline.currentTime - this._sectionStartTime;
    const timeSinceLastText = elapsed - this._lastTextTime;
    const textFreq = section.character.textFrequency;

    // First text of section: wait 5 seconds
    if (timeSinceSectionStart < 5) return;

    // Section 5 (Ascolto): only one text at progress ~0.6
    if (this._currentSection === 4) {
      const progress = this._timeline._sectionProgress;
      if (this._listeningTextShown || progress < 0.55 || progress > 0.7) return;
      this._listeningTextShown = true;
    } else {
      // Normal sections: respect textFrequency
      if (timeSinceLastText < textFreq) return;
    }

    this._lastTextTime = elapsed;
    this._requestAndShow();
  }

  /**
   * Force-trigger the next text (used by PerformanceMode).
   */
  triggerNext() {
    if (this._requesting || this._overlay.isBusy) return;
    this._lastTextTime = this._elapsed;
    this._requestAndShow();
  }

  async _requestAndShow() {
    this._requesting = true;

    try {
      const displayData = this._timeline.getDisplayData();
      const climateData = this._timeline.getCurrentClimateData();
      const section = Timeline.SECTIONS[this._currentSection];

      const context = {
        sectionId: section.id,
        sectionName: section.name,
        sectionProgress: displayData.globalProgress,
        currentYear: displayData.year,
        temperature: climateData ? climateData.temp : 0,
        co2: climateData ? climateData.co2 : 350,
        seaIce: climateData ? climateData.ice : 5,
        seaLevel: climateData ? climateData.sea : 0,
        imageSet: section.imageSet,
        interactionLevel: this._state.get('interactionLevel') || 0,
      };

      const text = await this._textGen.generate(context);
      if (text) {
        this._overlay.show(text);
      }
    } catch (e) {
      console.warn('[TextScheduler] Error:', e.message);
    } finally {
      this._requesting = false;
    }
  }
}
