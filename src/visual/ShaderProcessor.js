import * as THREE from 'three';
import { CONFIG } from '../config.js';
import displacementVert from './shaders/displacement.glsl?raw';
import colorshiftFrag from './shaders/colorshift.glsl?raw';
import grainFrag from './shaders/grain.glsl?raw';
import compositeFrag from './shaders/composite.glsl?raw';

const PASSTHROUGH_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Manages the shader pipeline:
 * Pass 1: Main scene (displacement vertex + colorshift fragment) → RenderTarget A
 * Pass 2: Grain post-process → RenderTarget B
 * Pass 3: Composite post-process → Screen
 */
export class ShaderProcessor {
  constructor(sceneManager, satelliteLayer, eventBus) {
    this._scene = sceneManager;
    this._satellite = satelliteLayer;
    this._eventBus = eventBus;

    this._initFFTTexture();
    this._initMainMaterial();
    this._initPostProcessing();
    this._setupEvents();
  }

  _initFFTTexture() {
    const size = CONFIG.FFT_SIZE / 2;
    this._fftData = new Float32Array(size);
    this._fftTexture = new THREE.DataTexture(
      this._fftData, size, 1,
      THREE.RedFormat, THREE.FloatType
    );
    this._fftTexture.needsUpdate = true;
  }

  _initMainMaterial() {
    const aspect = window.innerWidth / window.innerHeight;

    this.mainUniforms = {
      uSatelliteTexture: { value: null },
      uNextTexture: { value: null },
      uAudioData: { value: this._fftTexture },
      uTime: { value: 0 },
      uDisplacementIntensity: { value: 0.3 },
      uTemperatureAnomaly: { value: 0 },
      uCO2Level: { value: 0 },
      uIceExtent: { value: 1.0 },
      uAmplitude: { value: 0 },
      uDissolveProgress: { value: 0 },
      uDissolveDirection: { value: 0 },
      uTransitionStyle: { value: 0 },  // 0=noise, 1=crossfade, 2=fadeblack
      uColorShiftIntensity: { value: 0 },
      uZoom: { value: 1.0 },
      uPanOffset: { value: new THREE.Vector2(0, 0) },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: displacementVert,
      fragmentShader: colorshiftFrag,
      uniforms: this.mainUniforms,
      transparent: false,
      depthTest: false,
      depthWrite: false,
    });

    const geometry = new THREE.PlaneGeometry(
      aspect * 2, 2,
      CONFIG.PLANE_SEGMENTS, CONFIG.PLANE_SEGMENTS
    );

    this._mainMesh = new THREE.Mesh(geometry, material);
    this._scene.scene.add(this._mainMesh);
  }

  _initPostProcessing() {
    const resolution = new THREE.Vector2(window.innerWidth, window.innerHeight);
    const quadGeometry = new THREE.PlaneGeometry(2, 2);

    // Post-processing camera
    this._postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // --- Grain pass ---
    this.grainUniforms = {
      uInputTexture: { value: null },
      uTime: { value: 0 },
      uGrainIntensity: { value: 0.03 },
      uDissolveProgress: { value: 0 },
      uResolution: { value: resolution.clone() },
    };
    this._grainMaterial = new THREE.ShaderMaterial({
      vertexShader: PASSTHROUGH_VERT,
      fragmentShader: grainFrag,
      uniforms: this.grainUniforms,
      depthTest: false,
      depthWrite: false,
    });
    this._grainScene = new THREE.Scene();
    this._grainScene.add(new THREE.Mesh(quadGeometry.clone(), this._grainMaterial));

    // --- Composite pass ---
    this.compositeUniforms = {
      uInputTexture: { value: null },
      uTime: { value: 0 },
      uVignetteIntensity: { value: 0.2 },
      uBloomIntensity: { value: 0.15 },
      uSaturation: { value: 0.95 },
      uContrast: { value: 1.05 },
      uFade: { value: 1 },
      uResolution: { value: resolution.clone() },
    };
    this._compositeMaterial = new THREE.ShaderMaterial({
      vertexShader: PASSTHROUGH_VERT,
      fragmentShader: compositeFrag,
      uniforms: this.compositeUniforms,
      depthTest: false,
      depthWrite: false,
    });
    this._compositeScene = new THREE.Scene();
    this._compositeScene.add(new THREE.Mesh(quadGeometry.clone(), this._compositeMaterial));
  }

  _setupEvents() {
    this._eventBus.on('performance:reduce-quality', () => {
      this.grainUniforms.uGrainIntensity.value = 0;
      this.compositeUniforms.uBloomIntensity.value = 0;
      console.log('[ShaderProcessor] Quality reduced, grain/bloom disabled');
    });

    this._eventBus.on('performance:restore-quality', () => {
      this.grainUniforms.uGrainIntensity.value = 0.03;
      this.compositeUniforms.uBloomIntensity.value = 0.15;
      console.log('[ShaderProcessor] Quality restored, grain/bloom re-enabled');
    });
  }

  /**
   * Update FFT data from audio analyser.
   */
  updateFFTData(fftArray) {
    if (fftArray) {
      this._fftData.set(fftArray);
      this._fftTexture.needsUpdate = true;
    }
  }

  /**
   * Update climate data uniforms.
   */
  updateClimateData({ temperatureAnomaly, co2Level, iceExtent }) {
    if (temperatureAnomaly !== undefined) this.mainUniforms.uTemperatureAnomaly.value = temperatureAnomaly;
    if (co2Level !== undefined) this.mainUniforms.uCO2Level.value = co2Level;
    if (iceExtent !== undefined) this.mainUniforms.uIceExtent.value = iceExtent;
  }

  /**
   * Main render pipeline: scene → grain → composite → screen.
   */
  render(elapsed) {
    const { renderer, renderTargetA, renderTargetB, scene, camera } = this._scene;

    // Update time
    this.mainUniforms.uTime.value = elapsed;
    this.grainUniforms.uTime.value = elapsed;
    this.compositeUniforms.uTime.value = elapsed;

    // Update satellite textures
    this.mainUniforms.uSatelliteTexture.value = this._satellite.getCurrentTexture();
    this.mainUniforms.uNextTexture.value = this._satellite.getNextTexture();

    // Pass 1: Main scene → Target A
    renderer.setRenderTarget(renderTargetA);
    renderer.render(scene, camera);

    // Pass dissolve progress to grain for intensity boost during transitions
    this.grainUniforms.uDissolveProgress.value = this.mainUniforms.uDissolveProgress.value;

    // Pass 2: Grain (Target A → Target B)
    this.grainUniforms.uInputTexture.value = renderTargetA.texture;
    renderer.setRenderTarget(renderTargetB);
    renderer.render(this._grainScene, this._postCamera);

    // Pass 3: Composite (Target B → Screen)
    this.compositeUniforms.uInputTexture.value = renderTargetB.texture;
    renderer.setRenderTarget(null);
    renderer.render(this._compositeScene, this._postCamera);
  }

  onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const aspect = width / height;
    const res = new THREE.Vector2(width, height);

    this.mainUniforms.uResolution.value.copy(res);
    this.grainUniforms.uResolution.value.copy(res);
    this.compositeUniforms.uResolution.value.copy(res);

    // Rebuild plane geometry to match new aspect ratio
    const newGeometry = new THREE.PlaneGeometry(
      aspect * 2, 2,
      CONFIG.PLANE_SEGMENTS, CONFIG.PLANE_SEGMENTS
    );
    this._mainMesh.geometry.dispose();
    this._mainMesh.geometry = newGeometry;
  }

  dispose() {
    this._scene.scene.remove(this._mainMesh);
    this._mainMesh.geometry.dispose();
    this._mainMesh.material.dispose();
    this._grainMaterial.dispose();
    this._compositeMaterial.dispose();
    this._fftTexture.dispose();
  }
}
