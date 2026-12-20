import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { FXAAShader } from "three/examples/jsm/shaders/FXAAShader.js";
import type { Preset } from "./lighting";

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null }, uSat: { value: 1 }, uContrast: { value: 1 },
    uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) },
    uVig: { value: 0.3 }, uGrain: { value: 0.025 }, uFrame: { value: 0 },
  },
  vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uSat,uContrast,uVig,uGrain,uFrame; uniform vec3 uLift,uGain; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec4 c=texture2D(tDiffuse,vUv); vec3 col=c.rgb;
      float l=dot(col,vec3(0.2126,0.7152,0.0722)); col=mix(vec3(l),col,uSat);
      col=(col-0.5)*uContrast+0.5; col=col*uGain+uLift;
      vec2 d=vUv-0.5; col*=1.0-uVig*smoothstep(0.25,0.85,length(d)*1.35);
      col+=(h(vUv*vec2(1080.0,1920.0)+uFrame*1.7)-0.5)*uGrain;
      gl_FragColor=vec4(col,c.a);
    }`,
};

export class Post {
  composer: EffectComposer; bloom: UnrealBloomPass; grade: ShaderPass; fxaa: ShaderPass;
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, w: number, h: number) {
    this.composer = new EffectComposer(renderer); this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.4, 0.5, 0.85); this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader); this.composer.addPass(this.grade);
    this.fxaa = new ShaderPass(FXAAShader); this.fxaa.material.uniforms.resolution.value.set(1 / w, 1 / h); this.composer.addPass(this.fxaa);
  }
  setPreset(p: Preset, frame: number) {
    this.bloom.strength = p.bloom.strength; this.bloom.threshold = p.bloom.threshold; this.bloom.radius = p.bloom.radius;
    const u = this.grade.uniforms;
    u.uSat.value = p.grade.sat; u.uContrast.value = p.grade.contrast; u.uLift.value.set(...p.grade.lift); u.uGain.value.set(...p.grade.gain);
    u.uVig.value = p.grade.vignette; u.uFrame.value = frame;
  }
  render() { this.composer.render(); }
  dispose() { this.composer.dispose(); }
}
