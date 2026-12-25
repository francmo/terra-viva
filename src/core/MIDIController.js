import { MIDI_MAP } from '../config.js';

/**
 * Web MIDI API controller with configurable CC/Note mapping.
 * Emits normalized events via EventBus.
 */
export class MIDIController {
  constructor(eventBus) {
    this._eventBus = eventBus;
    this._access = null;
    this._deviceName = null;
    this._disposed = false;
    this._ports = new Set(); // ingressi con il nostro gestore, anche se poi scollegati
    this._onMessage = (e) => { if (!this._disposed) this._handleMessage(e); };
  }

  async init() {
    if (!navigator.requestMIDIAccess) {
      console.warn('[MIDI] Web MIDI API non disponibile');
      return false;
    }

    try {
      const access = await navigator.requestMIDIAccess();
      if (this._disposed) return false; // modalità chiusa durante la richiesta
      this._access = access;
      access.onstatechange = () => this._refreshInputs();
      this._refreshInputs();
      return access.inputs.size > 0;
    } catch (e) {
      console.warn('[MIDI] Errore inizializzazione:', e.message);
      return false;
    }
  }

  /**
   * Ascolta tutti gli ingressi collegati e annuncia il nome quando cambia,
   * anche per un controller già presente all'avvio.
   */
  _refreshInputs() {
    const inputs = [...this._access.inputs.values()].filter((i) => i.state === 'connected');
    for (const input of inputs) {
      this._ports.add(input);
      if (input.onmidimessage !== this._onMessage || input.connection === 'closed') {
        input.onmidimessage = this._onMessage;
      }
    }

    const name = inputs.map((i) => i.name).join(', ') || null;
    if (name === this._deviceName) return;
    this._deviceName = name;
    if (name) {
      this._eventBus.emit('midi:connected', name);
      console.log(`[MIDI] Connesso: ${name}`);
    } else {
      this._eventBus.emit('midi:disconnected');
      console.log('[MIDI] Disconnesso');
    }
  }

  dispose() {
    this._disposed = true;
    if (!this._access) return;
    this._access.onstatechange = null;
    for (const input of this._ports) {
      input.onmidimessage = null;
      input.close?.()?.catch(() => {});
    }
    this._ports.clear();
    this._access = null;
  }

  get deviceName() {
    return this._deviceName;
  }

  _handleMessage(event) {
    const [status, data1, data2] = event.data;
    const type = status & 0xf0;

    if (type === 0xb0) {
      // Control Change
      const paramName = MIDI_MAP.cc[data1];
      if (paramName) {
        const value = data2 / 127;
        this._eventBus.emit(`midi:cc:${paramName}`, value);
      }
    } else if (type === 0x90 && data2 > 0) {
      // Note On
      const actionName = MIDI_MAP.noteOn[data1];
      if (actionName) {
        this._eventBus.emit(`midi:trigger:${actionName}`);
      }
    }
    // Note Off ignored
  }
}
