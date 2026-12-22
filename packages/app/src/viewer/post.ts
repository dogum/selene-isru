import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { BLOOM_LAYER } from "./layers";

export interface PostOptions {
  mobile: boolean;
  width: number;
  height: number;
  dpr: number;
  ao: boolean;
  bloom: boolean;
  bloomStrength: number;
}

export interface PostEffects {
  ao: boolean;
  bloom: boolean;
  bloomStrength: number;
}

export class PostPipeline {
  private composer: EffectComposer;
  private bloomComposer: EffectComposer;
  private bloom: UnrealBloomPass;
  private bloomMix: ShaderPass;
  private smaa: SMAAPass;
  private gtao: GTAOPass | null = null;
  private camera: THREE.Camera;
  private bloomRenderPass: RenderPass;
  private scene: THREE.Scene;
  /**
   * The same objects as `scene`, drawn for bloom. That pass sees only the bloom
   * layer, so none of the lights: sharing one Scene made three.js count the
   * lights as changed twice a frame and re-check every lit material each time.
   */
  private bloomScene = new THREE.Scene();
  private renderPass: RenderPass;
  private renderer: THREE.WebGLRenderer;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, opts: PostOptions) {
    this.renderer = renderer;
    renderer.info.autoReset = false;
    // Every pass draws the same shadows, so render() asks for the map once.
    renderer.shadowMap.autoUpdate = false;
    this.scene = scene;
    this.bloomScene.children = scene.children;
    this.bloomScene.matrixWorldAutoUpdate = false;
    this.camera = camera;
    this.bloomComposer = new EffectComposer(renderer);
    this.bloomComposer.renderToScreen = false;
    this.bloomRenderPass = new RenderPass(this.bloomScene, camera);
    this.bloomComposer.addPass(this.bloomRenderPass);
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(opts.width, opts.height),
      opts.bloomStrength,
      opts.mobile ? 0.28 : 0.42,
      0.02
    );
    this.bloom.enabled = opts.bloom;
    this.bloomComposer.addPass(this.bloom);

    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    if (!opts.mobile) {
      this.gtao = new GTAOPass(scene, camera, opts.width, opts.height);
      this.gtao.enabled = opts.ao;
      this.gtao.blendIntensity = 0.68;
      this.gtao.updateGtaoMaterial({
        radius: 0.9,
        distanceExponent: 1.6,
        thickness: 0.35,
        distanceFallOff: 0.78,
        scale: 0.9,
        samples: 10,
        screenSpaceRadius: false
      });
      this.gtao.updatePdMaterial({
        lumaPhi: 8,
        depthPhi: 2,
        normalPhi: 3,
        radius: 5,
        radiusExponent: 2,
        rings: 2,
        samples: 8
      });
      this.composer.addPass(this.gtao);
    }

    this.bloomMix = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        bloomTexture: { value: this.bloomComposer.renderTarget2.texture },
        bloomStrength: { value: opts.bloom ? 1 : 0 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform sampler2D bloomTexture;
        uniform float bloomStrength;
        varying vec2 vUv;
        void main() {
          vec4 base = texture2D(tDiffuse, vUv);
          vec3 bloom = texture2D(bloomTexture, vUv).rgb * bloomStrength;
          gl_FragColor = vec4(base.rgb + bloom, base.a);
        }
      `
    });
    this.bloomMix.enabled = opts.bloom;
    this.composer.addPass(this.bloomMix);

    this.smaa = new SMAAPass(opts.width * opts.dpr, opts.height * opts.dpr);
    this.composer.addPass(this.smaa);
    this.composer.addPass(new OutputPass());
    this.setSize(opts.width, opts.height, opts.dpr);
  }

  setCamera(camera: THREE.Camera): void {
    this.camera = camera;
    this.bloomRenderPass.camera = camera;
    this.renderPass.camera = camera;
    if (this.gtao !== null) {
      const gtao = this.gtao as GTAOPass & {
        camera: THREE.Camera;
        gtaoMaterial: THREE.ShaderMaterial;
      };
      gtao.camera = camera;
      gtao.gtaoMaterial.defines.PERSPECTIVE_CAMERA =
        camera instanceof THREE.PerspectiveCamera ? 1 : 0;
      gtao.gtaoMaterial.needsUpdate = true;
    }
  }

  setSize(width: number, height: number, dpr: number): void {
    this.bloomComposer.setPixelRatio(dpr);
    this.bloomComposer.setSize(width, height);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
  }

  render(dt: number): void {
    // Count the complete frame, including shadows and all post passes.
    this.renderer.info.reset();
    const mask = this.camera.layers.mask;
    // One transform update serves every pass.
    this.scene.updateMatrixWorld();
    this.scene.matrixWorldAutoUpdate = false;
    if (this.bloomMix.enabled) {
      this.camera.layers.set(BLOOM_LAYER);
      this.syncBloomScene();
      this.bloomComposer.render(dt);
    }
    this.camera.layers.set(0);
    this.renderer.shadowMap.needsUpdate = true;
    this.composer.render(dt);
    this.camera.layers.mask = mask;
    this.scene.matrixWorldAutoUpdate = true;
  }

  private syncBloomScene(): void {
    this.bloomScene.background = this.scene.background;
    this.bloomScene.environment = this.scene.environment;
    this.bloomScene.environmentIntensity = this.scene.environmentIntensity;
    this.bloomScene.environmentRotation.copy(this.scene.environmentRotation);
    this.bloomScene.fog = this.scene.fog;
  }

  /**
   * Starts every shader the next frame needs, for the target it draws to, and
   * returns without waiting. `compiled()` says when a frame will not stall.
   */
  compile(): void {
    const target = this.renderer.getRenderTarget();
    const mask = this.camera.layers.mask;
    this.renderer.setRenderTarget(this.composer.readBuffer);
    this.camera.layers.set(0);
    this.renderer.compile(this.scene, this.camera);
    this.camera.layers.mask = mask;
    this.renderer.setRenderTarget(target);
  }

  compiled(): boolean {
    return (this.renderer.info.programs ?? []).every((program) =>
      (program as THREE.WebGLProgram & { isReady: () => boolean }).isReady()
    );
  }

  setEffects(effects: PostEffects): void {
    if (this.gtao !== null) {
      this.gtao.enabled = effects.ao;
    }
    this.bloom.enabled = effects.bloom;
    this.bloom.strength = effects.bloomStrength;
    this.bloomMix.enabled = effects.bloom;
    this.bloomMix.uniforms.bloomStrength.value = effects.bloom ? 1 : 0;
  }

  dispose(): void {
    this.bloomComposer.dispose();
    this.composer.dispose();
  }
}
