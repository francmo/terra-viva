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
  }

  async init() {
    if (!navigator.requestMIDIAccess) {
      console.warn('[MIDI] Web MIDI API non disponibile');
      return false;
    }

    try {
      this._access = await navigator.requestMIDIAccess();

      for (const input of this._access.inputs.values()) {
        input.onmidimessage = (e) => this._handleMessage(e);
        this._deviceName = input.name;
        console.log(`[MIDI] Connesso: ${input.name}`);
      }

      this._access.onstatechange = (e) => {
        if (e.port.type === 'input') {
          if (e.port.state === 'connected') {
            e.port.onmidimessage = (ev) => this._handleMessage(ev);
            this._deviceName = e.port.name;
            this._eventBus.emit('midi:connected', e.port.name);
            console.log(`[MIDI] Hot-plug: ${e.port.name}`);
          } else {
            this._deviceName = null;
            this._eventBus.emit('midi:disconnected');
            console.log(`[MIDI] Disconnesso: ${e.port.name}`);
          }
        }
      };

      return this._access.inputs.size > 0;
    } catch (e) {
      console.warn('[MIDI] Errore inizializzazione:', e.message);
      return false;
    }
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
