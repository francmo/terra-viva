/**
 * ImageAnalyzer, pre-processes a satellite image into a rich data map
 * that the sonification engine can read column by column.
 *
 * For each of 512 columns (playhead positions), computes:
 *
 * - brightness[32]:     vertical brightness profile (frequency spectrum base)
 * - edgeMap[32]:         edge strength per band (vertical + horizontal contrast)
 * - edgeTotal:           overall edge density in this column (0-1)
 * - dominantHue:         weighted average hue (0-1)
 * - saturation:          average color saturation (0-1)
 * - textureComplexity:   local variance (smooth=0, detailed=1)
 * - terrain.water:       percentage of water-like pixels (0-1)
 * - terrain.ice:         percentage of ice/snow pixels (0-1)
 * - terrain.vegetation:  percentage of vegetation pixels (0-1)
 * - terrain.urban:       percentage of urban/desert pixels (0-1)
 * - terrain.cloud:       percentage of cloud/bright pixels (0-1)
 * - verticalGradient:    brightness difference top vs bottom (-1 to 1)
 * - colorSpread:         how many different colors are present (0-1)
 */
export class ImageAnalyzer {
  constructor() {
    this._canvas = document.createElement('canvas');
    this._canvas.width = 512;
    this._canvas.height = 128; // read at reasonable vertical resolution
    this._ctx = this._canvas.getContext('2d', { willReadFrequently: true });

    this._columns = 512;
    this._rows = 128;
    this._bandCount = 32; // output bands per column

    // Analysis result
    this.data = null;
    this.ready = false;
  }

  /**
   * Analyze an image source (canvas, img, video frame).
   * Stores result in this.data as array of 512 column objects.
   */
  analyze(imageSource) {
    if (!imageSource) { this.ready = false; return; }

    try {
      this._ctx.drawImage(imageSource, 0, 0, this._columns, this._rows);
    } catch (e) {
      this.ready = false;
      return;
    }

    const imageData = this._ctx.getImageData(0, 0, this._columns, this._rows);
    const pixels = imageData.data;

    // Pre-compute HSL for every pixel
    const hsl = new Float32Array(this._columns * this._rows * 3);
    for (let y = 0; y < this._rows; y++) {
      for (let x = 0; x < this._columns; x++) {
        const idx = (y * this._columns + x) * 4;
        const r = pixels[idx] / 255;
        const g = pixels[idx + 1] / 255;
        const b = pixels[idx + 2] / 255;
        const { h, s, l } = this._rgbToHsl(r, g, b);
        const hslIdx = (y * this._columns + x) * 3;
        hsl[hslIdx] = h;
        hsl[hslIdx + 1] = s;
        hsl[hslIdx + 2] = l;
      }
    }

    // Analyze each column
    this.data = new Array(this._columns);

    for (let x = 0; x < this._columns; x++) {
      this.data[x] = this._analyzeColumn(x, pixels, hsl);
    }

    this.ready = true;
  }

  _analyzeColumn(x, pixels, hsl) {
    const rows = this._rows;
    const cols = this._columns;
    const bandsPerGroup = Math.floor(rows / this._bandCount);

    // Collect raw column data
    const colBrightness = new Float32Array(rows);
    const colHue = new Float32Array(rows);
    const colSat = new Float32Array(rows);
    const colR = new Float32Array(rows);
    const colG = new Float32Array(rows);
    const colB = new Float32Array(rows);

    for (let y = 0; y < rows; y++) {
      const hslIdx = (y * cols + x) * 3;
      colHue[y] = hsl[hslIdx];
      colSat[y] = hsl[hslIdx + 1];
      colBrightness[y] = hsl[hslIdx + 2];

      const pIdx = (y * cols + x) * 4;
      colR[y] = pixels[pIdx] / 255;
      colG[y] = pixels[pIdx + 1] / 255;
      colB[y] = pixels[pIdx + 2] / 255;
    }

    // === Brightness profile (32 bands) ===
    const brightness = new Float32Array(this._bandCount);
    for (let b = 0; b < this._bandCount; b++) {
      let sum = 0;
      const start = b * bandsPerGroup;
      const end = Math.min(start + bandsPerGroup, rows);
      for (let y = start; y < end; y++) sum += colBrightness[y];
      brightness[b] = sum / (end - start);
    }

    // === Edge map (32 bands) ===
    const edgeMap = new Float32Array(this._bandCount);
    let edgeTotal = 0;

    for (let b = 0; b < this._bandCount; b++) {
      let edgeSum = 0;
      const start = b * bandsPerGroup;
      const end = Math.min(start + bandsPerGroup, rows);

      for (let y = start; y < end; y++) {
        // Vertical edge (within column)
        if (y > 0) edgeSum += Math.abs(colBrightness[y] - colBrightness[y - 1]);
        // Horizontal edge (vs adjacent column)
        if (x > 0) {
          const prevHslIdx = (y * cols + (x - 1)) * 3;
          edgeSum += Math.abs(colBrightness[y] - hsl[prevHslIdx + 2]);
        }
      }
      edgeMap[b] = Math.min(1, edgeSum / (end - start));
      edgeTotal += edgeMap[b];
    }
    edgeTotal /= this._bandCount;

    // === Dominant hue, saturation ===
    let hueSum = 0, satSum = 0, hueWeight = 0;
    for (let y = 0; y < rows; y++) {
      const w = colSat[y] * colBrightness[y]; // weight by saturation and brightness
      hueSum += colHue[y] * w;
      hueWeight += w;
      satSum += colSat[y];
    }
    const dominantHue = hueWeight > 0 ? hueSum / hueWeight : 0;
    const saturation = satSum / rows;

    // === Texture complexity (local variance) ===
    let variance = 0;
    const mean = brightness.reduce((s, v) => s + v, 0) / this._bandCount;
    for (let b = 0; b < this._bandCount; b++) {
      variance += (brightness[b] - mean) ** 2;
    }
    const textureComplexity = Math.min(1, Math.sqrt(variance / this._bandCount) * 4);

    // === Terrain classification (from color signatures) ===
    let water = 0, ice = 0, vegetation = 0, urban = 0, cloud = 0;
    for (let y = 0; y < rows; y++) {
      const h = colHue[y], s = colSat[y], l = colBrightness[y];
      const r = colR[y], g = colG[y], b = colB[y];

      if (l > 0.85 && s < 0.2) {
        // Very bright, low saturation: ice/snow or cloud
        if (l > 0.92) cloud++;
        else ice++;
      } else if (h > 0.5 && h < 0.72 && l < 0.4) {
        // Dark blue: deep water
        water++;
      } else if (h > 0.45 && h < 0.75 && s > 0.15) {
        // Blue range: water
        water++;
      } else if (h > 0.17 && h < 0.47 && s > 0.2 && l > 0.15 && l < 0.65) {
        // Green: vegetation
        vegetation++;
      } else if (s < 0.25 && l > 0.2 && l < 0.7) {
        // Low saturation, mid brightness: urban/desert/rock
        urban++;
      } else if (r > 0.5 && g < 0.4 && b < 0.4) {
        // Reddish: false color vegetation or arid
        vegetation += 0.5;
        urban += 0.5;
      } else {
        urban += 0.3;
      }
    }
    const total = rows;
    const terrain = {
      water: water / total,
      ice: ice / total,
      vegetation: vegetation / total,
      urban: urban / total,
      cloud: cloud / total,
    };

    // === Vertical gradient (top vs bottom brightness) ===
    let topBright = 0, bottomBright = 0;
    const half = Math.floor(this._bandCount / 2);
    for (let b = 0; b < half; b++) topBright += brightness[b];
    for (let b = half; b < this._bandCount; b++) bottomBright += brightness[b];
    const verticalGradient = (topBright - bottomBright) / half;

    // === Color spread (how many distinct hue regions) ===
    const hueBuckets = new Uint8Array(12);
    for (let y = 0; y < rows; y++) {
      if (colSat[y] > 0.1) {
        hueBuckets[Math.floor(colHue[y] * 11.99)]++;
      }
    }
    let activeHueBuckets = 0;
    for (let i = 0; i < 12; i++) {
      if (hueBuckets[i] > rows * 0.03) activeHueBuckets++;
    }
    const colorSpread = activeHueBuckets / 12;

    return {
      brightness,
      edgeMap,
      edgeTotal,
      dominantHue,
      saturation,
      textureComplexity,
      terrain,
      verticalGradient,
      colorSpread,
    };
  }

  _rgbToHsl(r, g, b) {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0, s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return { h, s, l };
  }

  /**
   * Get pre-computed data for a playhead position (0-1).
   */
  getColumn(position) {
    if (!this.ready || !this.data) return null;
    const x = Math.floor(Math.max(0, Math.min(1, position)) * (this._columns - 1));
    return this.data[x];
  }
}
