export const CONFIG = {
  // Visual
  // 1.5 invece di 2: su display retina riduce di ~45% i pixel della pipeline
  // a 3 passate (stabilità Safari, che ricarica le pagine troppo esose);
  // sui proiettori (pixel ratio 1) non cambia nulla.
  MAX_PIXEL_RATIO: 1.5,
  TEXTURE_SIZE: 2048,
  PLANE_SEGMENTS: 128,
  TARGET_FPS: 60,
  FALLBACK_FPS: 30,

  // Composition sections
  SECTIONS: [
    { name: 'Equilibrio', duration: 60, dataset: 'temperature', imageSet: 'ice', yearRange: [1950, 1980], character: 'Droni puri, armonici naturali, calma' },
    { name: 'Segnali', duration: 60, dataset: 'co2', imageSet: 'forests', yearRange: [1980, 2000], character: 'Granulare emerge, pulsazioni ritmiche' },
    { name: 'Accelerazione', duration: 75, dataset: 'temperature', imageSet: 'oceans', yearRange: [2000, 2015], character: 'Densità cresce, dissonanza, tensione' },
    { name: 'Crisi', duration: 60, dataset: 'seaIce', imageSet: 'cities', yearRange: [2015, 2025], character: 'Massima complessità, saturazione' },
    { name: 'Ascolto', duration: 45, dataset: 'seaLevel', imageSet: 'mix', yearRange: [2020, 2025], character: 'Rarefazione, silenzio, risonanza' },
  ],
  TOTAL_DURATION: 300,

  // Transitions
  TRANSITION_DURATION_MIN: 8,
  TRANSITION_DURATION_MAX: 15,

  // Audio
  SAMPLE_RATE: 48000,
  FFT_SIZE: 4096,
  FFT_SMOOTHING: 0.85,
  AUDIO_LOOKAHEAD: 0.08, // grain scheduling lookahead (seconds)

  // Compressor (bus glue post-riverbero, gentile)
  COMP_THRESHOLD: -18,
  COMP_RATIO: 2,
  COMP_KNEE: 24,
  COMP_ATTACK: 0.03,
  COMP_RELEASE: 0.3,

  // Reverb (IR sintetica con damping in frequenza)
  REVERB_DECAY: 3.5,        // RT60 della banda bassa (secondi)
  REVERB_PREDELAY: 0.025,   // secondi
  REVERB_DAMP_START: 7000,  // cutoff iniziale del tail (Hz)
  REVERB_DAMP_END: 800,     // cutoff verso cui scende il tail (Hz)
  REVERB_WET_DEFAULT: 0.3,
  REVERB_DRY_DEFAULT: 0.7,

  // Master
  MASTER_FADE_TIME: 2.0, // seconds
  MASTER_HPF_FREQ: 24,   // protezione subsonica (Hz)
  // Trim pre-clipper: compensa il gain a basso livello della curva tanh
  // normalizzata (tanh(d)/d per d=1.5 ≈ 0.6) così il clipper è trasparente
  // ai livelli normali e fa solo da soffitto morbido (~ -2 dBFS).
  MASTER_TRIM: 0.6,
  SOFTCLIP_DRIVE: 1.5,

  // Granular synth
  GRAIN_POOL_SIZE: 64,
  GRAIN_ENVELOPE_RESOLUTION: 256,
  GRAIN_DURATION_MIN: 0.08,
  GRAIN_DURATION_MAX: 0.5,
  GRAIN_DENSITY_MIN: 2,
  GRAIN_DENSITY_MAX: 20,
  GRAIN_FREQ_MIN: 60,
  GRAIN_FREQ_MAX: 6000,
  GRAIN_FM_INDEX_MAX: 3.0,
  GRAIN_FM_RATIOS: [1.0, 1.5, 2.0, 2.5, 3.0],
  GRAIN_PITCH_SPREAD_MAX: 1200, // cents
  GRAIN_SAMPLE_CANVAS_SIZE: 256,

  // Drones, 8 parziali con tier di attivazione.
  // tier 1 = sempre attivo; tier N entra quando setActiveHarmonics(count) ha
  // count >= N (la CO2 pilota count 2-4 via DataSonifier, semantica invariata:
  // più CO2 = spettro più denso). unison: false = voce singola centrale (sub).
  DRONE_PARTIALS: [
    { ratio: 0.5, type: 'sine',     gainDB: -15, tier: 2, unison: false }, // sub-ottava
    { ratio: 1,   type: 'sine',     gainDB: 0,   tier: 1, unison: true },
    { ratio: 2,   type: 'sine',     gainDB: -7,  tier: 1, unison: true },
    { ratio: 3,   type: 'triangle', gainDB: -13, tier: 2, unison: true },
    { ratio: 4,   type: 'sine',     gainDB: -17, tier: 3, unison: true },
    { ratio: 5,   type: 'sine',     gainDB: -19, tier: 3, unison: true },
    { ratio: 6,   type: 'sine',     gainDB: -23, tier: 4, unison: true },
    { ratio: 8,   type: 'sine',     gainDB: -26, tier: 4, unison: true },
  ],
  // Unison per parziale: voci detunate simmetriche distribuite nello stereo.
  // I battimenti interni (≈ 0.1-0.5 Hz a seconda del registro) e la larghezza
  // dell'immagine vengono da qui.
  DRONE_UNISON: { voices: 3, detuneCents: 4, panSpread: 0.7 },
  // Respiro di ampiezza per parziale (AM lenta, frequenze irrazionali fra loro)
  DRONE_AM: { depth: 0.12, freqs: [0.031, 0.043, 0.057, 0.027, 0.067, 0.037, 0.049, 0.023] },
  // Respiro del filtro (modulazione lenta del cutoff, proporzionale alla base)
  DRONE_FILTER_LFO: { freq: 0.05, depthRatio: 0.12 },
  // Saturazione tanh leggera pre-filtro: pre-gain 0.4 (compensato 1/0.4 a valle),
  // tocca solo i picchi della somma dei parziali e genera armoniche che il
  // lowpass poi modella. Mantenere <= 0.45 per non superare il dominio del
  // WaveShaper con la somma di tutti i parziali.
  DRONE_SATURATION_DRIVE: 0.4,
  // LFO frequencies derived from Schumann resonances (7.83, 14.3, 20.8, 27.3 Hz)
  // divided to sub-audio rate for organic modulation
  DRONE_LFO: [
    { freq: 7.83 / 100, cents: 3 },   // 0.0783 Hz, from Schumann fundamental
    { freq: 14.3 / 200, cents: 4 },   // 0.0715 Hz, from 2nd Schumann harmonic
    { freq: 20.8 / 600, cents: 5 },   // 0.0347 Hz, from 3rd Schumann harmonic
    { freq: 27.3 / 250, cents: 3 },   // 0.1092 Hz, from 4th Schumann harmonic
  ],
  // Schumann resonances for reference and modulation
  SCHUMANN: {
    fundamental: 7.83,        // Hz
    harmonics: [14.3, 20.8, 27.3, 33.8],  // Hz
    audible: 7.83 * 8,        // 62.64 Hz, first audible transposition (≈ B1)
  },
  DRONE_BASE_FREQ_MIN: 55,
  DRONE_BASE_FREQ_MAX: 220,
  DRONE_VOLUME_DEFAULT: 0.3,
  DRONE_FILTER_Q: 0.7,

  // Section mix (drones, granular)
  SECTION_MIX: [
    { drones: 0.8, granular: 0.1 },
    { drones: 0.6, granular: 0.4 },
    { drones: 0.5, granular: 0.7 },
    { drones: 0.4, granular: 1.0 },
    { drones: 0.3, granular: 0.2 },
  ],

  // Performance watchdog
  LOW_FPS_THRESHOLD: 20,
  LOW_FPS_WATCHDOG_DURATION: 5000,
};

export const MIDI_MAP = {
  cc: {
    1:  'scanX',
    2:  'scanY',
    3:  'grainDensity',
    4:  'displacementIntensity',
    5:  'pitchSpread',
    7:  'droneMix',
    11: 'reverbMix',
    74: 'filterCutoff',
  },
  noteOn: {
    36: 'section1',
    37: 'section2',
    38: 'section3',
    39: 'section4',
    40: 'section5',
    41: 'dissolveNext',
    42: 'toggleText',
    43: 'triggerFadeOut',
  },
};

export const GEMINI_CONFIG = {
  apiKey: '',  // Insert your Gemini API key here, or leave empty for fallback-only
  model: 'gemini-2.0-flash',
  endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
  requestTimeout: 8000,
  minRequestInterval: 20000,
  maxRequestsPerSession: 30,
  maxRetries: 3,
  backoffMultiplier: 2,
};
