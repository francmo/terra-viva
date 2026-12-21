/**
 * InfoOverlay, opens the static info page in a new tab.
 * Static HTML scrolls natively on every browser, no overlay/flexbox issues.
 */
export class InfoOverlay {
  show() {
    window.open('/info.html', '_blank', 'noopener');
  }

  hide() { /* no-op: external tab */ }
  dispose() { /* no-op */ }
}
