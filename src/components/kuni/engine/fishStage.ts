// くにづくり: 魚だけを見せる小さな舞台（さかなの ずかん・つれた魚・確かめ用の一覧）。島の描画とは別の canvas に描く。
import { Kit, mul, perspective, view } from './gl';
import type { Buffer } from './gl';
import { Mesh } from './mesher';
import { Glows, drawFish, drawGlow } from './fishMesh';
import type { Cam, FishPose } from './fishMesh';
import { ARTS, KIND_BY_ID, colorAt } from '../../../game/kuni/fishArt';
import type { Art } from '../../../game/kuni/fishArt';

export interface StageFish { k: string; g: number; /** 置き場所と長さ */ x: number; y: number; len: number; /** 向き（なければ ゆっくり回る） */ yaw?: number }

/** 舞台の背景（.fi-stage の ふちの色と同じ #14284a の、すこし暗い色） */
const BACK = [0.06, 0.12, 0.23] as const;
/** ひらたい魚（カレイ・エイなど）は、うえから見えるように かたむける */
const tilt = (k: string): number => { const f = KIND_BY_ID.get(k); return f && (ARTS[f.art] as Art).flat ? 0.75 : 0; };

export class FishStage {
  private kit: Kit | null = null;
  private solid: Buffer | null = null;
  private light: Buffer | null = null;
  private raf = 0;
  private from = performance.now();
  private mesh = new Mesh();
  private readonly canvas: HTMLCanvasElement;
  private list: StageFish[] = [];
  private high = 2;
  private still = false;
  private lost = (e: Event) => { e.preventDefault(); this.kit = null; cancelAnimationFrame(this.raf); };
  private back = () => this.start();

  /** box の中に canvas を作る（使い終わった canvas は使い回せないので、毎回あたらしく作る）。high は、画面の たてに入る高さ（マス） */
  constructor(box: HTMLElement, high: number, still = false) {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    canvas.setAttribute('aria-hidden', 'true');
    box.prepend(canvas);
    this.canvas = canvas;
    this.high = high;
    this.still = still;
    canvas.addEventListener('webglcontextlost', this.lost);
    canvas.addEventListener('webglcontextrestored', this.back);
    this.start();
  }
  /** 描けるか（WebGL2 が無い端末では false。ドット絵のほうを出す） */
  get ok(): boolean { return !!this.kit; }
  show(list: StageFish[]): void { this.list = list; if (this.still) this.draw(1); }
  private start(): void {
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: true });
    if (!gl) return;
    this.kit = new Kit(gl);
    this.solid = this.kit.buffer();
    this.light = this.kit.buffer();
    const loop = () => { this.raf = requestAnimationFrame(loop); this.draw((performance.now() - this.from) / 1000); };
    if (this.still) this.draw(1); else loop();
  }
  private draw(time: number): void {
    const { kit, solid, light, canvas: c } = this;
    if (!kit || !solid || !light) return;
    const { gl } = kit;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [Math.max(1, Math.round(c.clientWidth * dpr)), Math.max(1, Math.round(c.clientHeight * dpr))];
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const far = 9;
    const tan = this.high / 2 / far;
    const eye = [0, 0, far];
    const cam: Cam = { r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1] };
    const vp = mul(perspective(Math.atan(tan) * 2, w / h, 0.1, 60), view(eye, cam.f, cam.r, cam.u));
    const poses = this.list.map((f, i): FishPose => ({ x: f.x, y: f.y + Math.sin(time * 1.3 + i) * f.len * 0.03, z: 0, yaw: f.yaw ?? Math.PI / 2 + Math.sin(time * 0.55) * 0.75, pitch: tilt(f.k), len: f.len, beat: time * 5 + i * 1.3, sky: 1, lamp: 0 }));
    this.mesh.reset();
    this.list.forEach((f, i) => drawFish(this.mesh, f.k, f.g, poses[i], time));
    kit.upload(solid, this.mesh, true);
    this.mesh.reset();
    new Glows(this.mesh, cam).disc([0, 0, -2.5], this.high * 0.95, this.high * 0.75, colorAt('mizu'), 0.26);
    this.list.forEach((f, i) => drawGlow(this.mesh, cam, f.k, f.g, poses[i], time));
    kit.upload(light, this.mesh, true);
    gl.viewport(0, 0, w, h);
    // 背景も ここで塗る（透けた canvas だと、Safari は足し算の光を出さない）
    gl.clearColor(BACK[0], BACK[1], BACK[2], 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    kit.bindTextures();
    const b = kit.block;
    gl.useProgram(b.p);
    gl.uniform1i(b.u('uTex'), 0);
    gl.uniformMatrix4fv(b.u('uVP'), false, vp);
    gl.uniform3fv(b.u('uEye'), eye);
    gl.uniform1f(b.u('uDay'), 1);
    gl.uniform4f(b.u('uTint'), 0, 0, 0, 0);
    gl.uniform1f(b.u('uAlpha'), 1);
    gl.uniform4f(b.u('uFog'), 0, 0, 0, 0);
    gl.uniform1f(b.u('uHand'), 0);
    gl.uniform3f(b.u('uGlow'), 1, 0.7, 0.4);
    gl.uniform1f(b.u('uDim'), 0);
    gl.uniform2f(b.u('uHaze'), 900, 1000);
    gl.uniform3f(b.u('uOff'), 0, 0, 0);
    kit.draw(solid);
    if (light.quads) {
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      kit.draw(light);
    }
    gl.bindVertexArray(null);
  }
  stop(): void {
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('webglcontextlost', this.lost);
    this.canvas.removeEventListener('webglcontextrestored', this.back);
    this.kit?.gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.kit = null;
    this.canvas.remove();
  }
}
