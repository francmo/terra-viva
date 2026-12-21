import * as THREE from 'three';
import { CONFIG } from '../config.js';

/**
 * Three.js scene setup, render loop, resize handling.
 * Orthographic camera for 2D satellite imagery.
 * Offscreen render targets for multi-pass post-processing.
 */
export class SceneManager {
  constructor(eventBus) {
    this._eventBus = eventBus;
    this.clock = new THREE.Clock();

    this._initRenderer();
    this._initCamera();
    this._initScene();
    this._initRenderTargets();
    this._initContextHandlers();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, CONFIG.MAX_PIXEL_RATIO));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setClearColor(0x0a0a0f, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.canvas = this.renderer.domElement;
    this.canvas.id = 'terra-viva-canvas';
  }

  _initCamera() {
    const aspect = window.innerWidth / window.innerHeight;
    this.camera = new THREE.OrthographicCamera(-aspect, aspect, 1, -1, 0.1, 10);
    this.camera.position.z = 1;
  }

  _initScene() {
    this.scene = new THREE.Scene();
  }

  _initRenderTargets() {
    const params = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
    };
    const w = window.innerWidth * Math.min(window.devicePixelRatio, CONFIG.MAX_PIXEL_RATIO);
    const h = window.innerHeight * Math.min(window.devicePixelRatio, CONFIG.MAX_PIXEL_RATIO);

    this.renderTargetA = new THREE.WebGLRenderTarget(w, h, params);
    this.renderTargetB = new THREE.WebGLRenderTarget(w, h, params);
  }

  _initContextHandlers() {
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      console.error('[SceneManager] WebGL context lost');
      this._eventBus.emit('webgl:contextlost');
    });

    this.canvas.addEventListener('webglcontextrestored', () => {
      console.log('[SceneManager] WebGL context restored');
      this._initRenderTargets();
      this._eventBus.emit('webgl:contextrestored');
    });
  }

  mount(container) {
    container.appendChild(this.canvas);
  }

  onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const aspect = width / height;
    const dpr = Math.min(window.devicePixelRatio, CONFIG.MAX_PIXEL_RATIO);

    this.camera.left = -aspect;
    this.camera.right = aspect;
    this.camera.top = 1;
    this.camera.bottom = -1;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
    this.renderTargetA.setSize(width * dpr, height * dpr);
    this.renderTargetB.setSize(width * dpr, height * dpr);
  }

  startRenderLoop(callback) {
    this.renderer.setAnimationLoop(() => {
      const delta = this.clock.getDelta();
      const elapsed = this.clock.getElapsedTime();
      callback(elapsed, delta);
    });
  }

  stopRenderLoop() {
    this.renderer.setAnimationLoop(null);
  }

  dispose() {
    this.stopRenderLoop();
    this.renderTargetA.dispose();
    this.renderTargetB.dispose();
    this.renderer.dispose();
  }
}
