import * as THREE from 'three';
import { CONFIG } from '../config.js';

/**
 * Manages satellite image textures: loading, transitions, placeholders.
 * Generates procedural placeholder textures for development.
 *
 * Pre-computes per-texture ImageData (256x256) at load time so that
 * GranularSynth.setImageData() at runtime is a zero-cost reference swap,
 * avoiding main-thread stalls (drawImage + getImageData) at section transitions
 * that previously caused audible audio clicks.
 */
export class SatelliteLayer {
  constructor(eventBus) {
    this._eventBus = eventBus;
    this._loader = new THREE.TextureLoader();
    this._textureSets = new Map();
    this._currentTexture = null;
    this._nextTexture = null;
    this._placeholders = [];

    this._pixelDataCache = new Map();
    this._sampleCanvas = null;
    this._sampleCtx = null;
  }

  /**
   * Image sets configuration: real satellite images from Copernicus/ESA.
   */
  static IMAGE_SETS = {
    ice: [
      '/images/ice/ice-01.webp',
      '/images/ice/ice-03.webp',
      '/images/ice/ice-04.webp',
    ],
    forests: [
      '/images/forests/forests-01.webp',
      '/images/forests/forests-02.webp',
      '/images/forests/forests-03.webp',
      '/images/forests/forests-05.webp',
    ],
    oceans: [
      '/images/oceans/oceans-01.webp',
      '/images/oceans/oceans-02.webp',
      '/images/oceans/oceans-03.webp',
      '/images/oceans/oceans-04.webp',
    ],
    cities: [
      '/images/cities/cities-01.webp',
      '/images/cities/cities-02.webp',
      '/images/cities/cities-03.webp',
      '/images/cities/cities-04.webp',
      '/images/cities/cities-05.webp',
    ],
    atmosphere: [
      '/images/atmosphere/atmosphere-01.webp',
      '/images/atmosphere/atmosphere-02.webp',
      '/images/atmosphere/atmosphere-03.webp',
      '/images/atmosphere/atmosphere-04.webp',
    ],
  };

  /**
   * Load real satellite images. Falls back to procedural placeholders on failure.
   */
  async loadRealImages() {
    let loaded = 0;
    let total = 0;

    for (const [setName, urls] of Object.entries(SatelliteLayer.IMAGE_SETS)) {
      total += urls.length;
    }

    for (const [setName, urls] of Object.entries(SatelliteLayer.IMAGE_SETS)) {
      const textures = [];
      for (const url of urls) {
        try {
          const texture = await this.loadImage(url);
          texture.name = setName;
          this._computePixelData(texture);
          textures.push(texture);
          loaded++;
        } catch (e) {
          console.warn(`[SatelliteLayer] Failed to load ${url}:`, e.message);
        }
      }
      if (textures.length > 0) {
        this._textureSets.set(setName, textures);
      }
    }

    // Handle 'mix' set for Sezione 5 (Ascolto): pick one from each set
    const mixTextures = [];
    for (const setName of ['ice', 'oceans', 'atmosphere']) {
      const set = this._textureSets.get(setName);
      if (set && set.length > 0) {
        mixTextures.push(set[0]);
      }
    }
    if (mixTextures.length > 0) {
      this._textureSets.set('mix', mixTextures);
    }

    console.log(`[SatelliteLayer] Loaded ${loaded}/${total} satellite images`);

    // If no images loaded at all, fall back to placeholders
    if (loaded === 0) {
      console.warn('[SatelliteLayer] No real images loaded, using placeholders');
      return this.loadPlaceholders();
    }

    // Set initial texture
    const firstSet = this._textureSets.get('ice') || this._textureSets.values().next().value;
    this._currentTexture = firstSet[0];
    this._nextTexture = firstSet[0];

    return loaded;
  }

  /**
   * Generate procedural placeholder textures that simulate satellite imagery.
   */
  async loadPlaceholders() {
    const configs = [
      { name: 'ice', colors: ['#0d2b45', '#1a4a6e', '#5a8aaa', '#a8c5d6', '#dde8ef'], label: 'Ghiacci' },
      { name: 'forests', colors: ['#0a1f0a', '#1a3a1a', '#2d5a2d', '#4a7a3a', '#1a2a10'], label: 'Foreste' },
      { name: 'oceans', colors: ['#050520', '#0a1a3a', '#0d3b5e', '#1a5070', '#0a2a4e'], label: 'Oceani' },
      { name: 'cities', colors: ['#0a0a15', '#1a1520', '#2a2030', '#3a2a20', '#d4654a'], label: 'Città' },
      { name: 'atmosphere', colors: ['#0f0f1a', '#1a1a2a', '#2a2535', '#3a3040', '#4a3a50'], label: 'Atmosfera' },
    ];

    for (const cfg of configs) {
      const texture = this._generateProceduralTexture(cfg);
      this._computePixelData(texture);
      this._textureSets.set(cfg.name, [texture]);
      this._placeholders.push(texture);
    }

    // Mix set for Sezione 5
    this._textureSets.set('mix', [this._placeholders[0], this._placeholders[2], this._placeholders[4]]);

    this._currentTexture = this._placeholders[0];
    this._nextTexture = this._placeholders[0];

    return this._placeholders;
  }

  _generateProceduralTexture(config) {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Base gradient
    const gradient = ctx.createRadialGradient(
      size * 0.45, size * 0.4, size * 0.05,
      size * 0.5, size * 0.5, size * 0.55
    );
    config.colors.forEach((color, i) => {
      gradient.addColorStop(i / (config.colors.length - 1), color);
    });
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    // Add organic detail with overlapping circles
    for (let i = 0; i < 200; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = Math.random() * 80 + 10;
      const colorIdx = Math.floor(Math.random() * config.colors.length);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = config.colors[colorIdx] + '18';
      ctx.fill();
    }

    // Noise layer
    const imageData = ctx.getImageData(0, 0, size, size);
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      const noise = (Math.random() - 0.5) * 15;
      d[i] = Math.max(0, Math.min(255, d[i] + noise));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + noise));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + noise));
    }
    ctx.putImageData(imageData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.name = config.name;

    return texture;
  }

  /**
   * Load a real satellite image from URL.
   */
  async loadImage(url) {
    return new Promise((resolve, reject) => {
      this._loader.load(
        url,
        (texture) => {
          texture.minFilter = THREE.LinearFilter;
          texture.magFilter = THREE.LinearFilter;
          resolve(texture);
        },
        undefined,
        (err) => reject(new Error(`Failed to load: ${url}`))
      );
    });
  }

  /**
   * Load an entire set of images for a theme.
   */
  async loadImageSet(setName, urls) {
    const textures = [];
    for (const url of urls) {
      try {
        textures.push(await this.loadImage(url));
      } catch (e) {
        console.warn(`[SatelliteLayer] ${e.message}`);
      }
    }
    if (textures.length > 0) {
      this._textureSets.set(setName, textures);
    }
    return textures;
  }

  /**
   * Compute and cache 256x256 ImageData for a texture (one-time, at load).
   * The runtime audio path then reads the cached ImageData with no canvas work.
   */
  _computePixelData(texture) {
    if (!texture || !texture.image) return null;
    if (this._pixelDataCache.has(texture)) return this._pixelDataCache.get(texture);

    const size = CONFIG.GRAIN_SAMPLE_CANVAS_SIZE;
    if (!this._sampleCanvas) {
      this._sampleCanvas = document.createElement('canvas');
      this._sampleCanvas.width = size;
      this._sampleCanvas.height = size;
      this._sampleCtx = this._sampleCanvas.getContext('2d', { willReadFrequently: true });
    }

    try {
      this._sampleCtx.clearRect(0, 0, size, size);
      this._sampleCtx.drawImage(texture.image, 0, 0, size, size);
      const data = this._sampleCtx.getImageData(0, 0, size, size);
      this._pixelDataCache.set(texture, data);
      return data;
    } catch (e) {
      console.warn('[SatelliteLayer] Failed to compute pixel data:', e.message);
      return null;
    }
  }

  /**
   * Return the cached ImageData for a texture, computing on first call.
   */
  getPixelData(texture) {
    if (!texture) return null;
    return this._pixelDataCache.get(texture) || this._computePixelData(texture);
  }

  /**
   * Iterate all loaded textures across all sets (deduplicated).
   * Used by main.js to pre-warm GPU upload at startup.
   */
  getAllTextures() {
    const seen = new Set();
    const out = [];
    for (const textures of this._textureSets.values()) {
      for (const t of textures) {
        if (!seen.has(t)) {
          seen.add(t);
          out.push(t);
        }
      }
    }
    return out;
  }

  /**
   * Textures of a single set (for selective GPU pre-warm).
   */
  getTexturesForSet(setName) {
    return this._textureSets.get(setName) || [];
  }

  getCurrentTexture() {
    return this._currentTexture;
  }

  getNextTexture() {
    return this._nextTexture || this._currentTexture;
  }

  getTextureForSet(setName, index = 0) {
    const set = this._textureSets.get(setName);
    if (!set || set.length === 0) return this._currentTexture;
    return set[index % set.length];
  }

  /**
   * Switch to a new image set (e.g. when changing composition section).
   * Selects a random image from the set for variety.
   */
  switchToSet(setName, index) {
    const set = this._textureSets.get(setName);
    if (!set || set.length === 0) return;

    // If no index specified, pick a random one (but different from current if possible)
    if (index === undefined) {
      if (set.length === 1) {
        index = 0;
      } else {
        const currentIdx = set.indexOf(this._currentTexture);
        do {
          index = Math.floor(Math.random() * set.length);
        } while (index === currentIdx && set.length > 1);
      }
    }

    const texture = set[index % set.length];
    if (!texture) return;
    this._currentSetName = setName;
    this._currentSetIndex = index;
    if (texture === this._currentTexture) {
      this._nextTexture = null; // già a schermo: cade anche una destinazione precedente
      return;
    }
    this._nextTexture = texture;
    this._eventBus.emit('satellite:transitionStart', { setName });
  }

  /**
   * Dissolve to the next image within the current set (for Performance Mode).
   */
  dissolveToNext() {
    if (!this._currentSetName) return;
    const set = this._textureSets.get(this._currentSetName);
    if (!set || set.length <= 1) return;
    const nextIdx = ((this._currentSetIndex || 0) + 1) % set.length;
    this.switchToSet(this._currentSetName, nextIdx);
  }

  completeTransition() {
    if (this._nextTexture) {
      this._currentTexture = this._nextTexture;
      this._nextTexture = null;
      this._eventBus.emit('satellite:transitionComplete');
    }
  }

  /** Set of the last requested image (destination of a running dissolve). */
  get targetSet() {
    return this._currentSetName;
  }

  /** Drop a pending transition and keep the image on screen. */
  cancelTransition() {
    this._nextTexture = null;
  }

  dispose() {
    this._textureSets.forEach((set) => set.forEach((t) => t.dispose()));
    this._placeholders.forEach((t) => t.dispose());
    this._textureSets.clear();
    this._placeholders = [];
  }
}
