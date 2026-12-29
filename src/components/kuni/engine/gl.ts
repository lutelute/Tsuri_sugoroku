// くにづくり: WebGL2 の下ごしらえ（シェーダー・絵の束・頂点の入れ物・行列）。
import { FLOATS } from './mesher';
import type { Mesh } from './mesher';
import { LAYER, TILE, TILES, allTiles, drawCrack, drawFlag } from './textures';

export type Mat = Float32Array;

export function perspective(fovY: number, aspect: number, near: number, far: number): Mat {
  const f = 1 / Math.tan(fovY / 2);
  const m = new Float32Array(16);
  m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = (2 * far * near) / (near - far);
  return m;
}
/** 目の位置と、前・右・上の向きから見る行列 */
export function view(e: readonly number[], f: readonly number[], r: readonly number[], u: readonly number[]): Mat {
  const dot = (a: readonly number[]) => a[0] * e[0] + a[1] * e[1] + a[2] * e[2];
  return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r), -dot(u), dot(f), 1]);
}
export function mul(a: Mat, b: Mat): Mat {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}

/** 見える範囲の 6つの面（箱が入っているかを調べる） */
export function frustum(m: Mat, out: Float32Array): void {
  for (let k = 0; k < 6; k++) {
    const row = k >> 1;
    const s = k % 2 ? -1 : 1;
    for (let c = 0; c < 4; c++) out[k * 4 + c] = m[c * 4 + 3] + s * m[c * 4 + row];
  }
}
export function boxSeen(f: Float32Array, x: number, y: number, z: number, size: number): boolean {
  for (let k = 0; k < 24; k += 4) {
    const px = f[k] > 0 ? x + size : x;
    const py = f[k + 1] > 0 ? y + size : y;
    const pz = f[k + 2] > 0 ? z + size : z;
    if (f[k] * px + f[k + 1] * py + f[k + 2] * pz + f[k + 3] < 0) return false;
  }
  return true;
}

const COMMON = `
precision highp float;
// 昼と夜の、地平線の色（霧と海の遠くにも同じ色を使う）
vec3 horizon(float day){ return mix(vec3(.13,.20,.34), vec3(.80,.89,.92), day); }
// うみの そこ: 水面で ゆれた日の光の、あみ目もよう（ドットに そろえる）
float caustic(vec2 p, float t){
  p = floor(p * 8.0) / 8.0;
  float a = sin(p.x * 1.5 + sin(p.y * 1.2 + t * .9) * 1.3 + t * .6);
  float b = sin(p.y * 1.7 + sin(p.x * 1.0 - t * .7) * 1.4 - t * .5);
  return pow(clamp(1.0 - abs(a + b) * .62, 0.0, 1.0), 3.0);
}
// 見る向きで変わる水の色（上は明るく、下は深い）
vec3 water(vec3 deep, vec4 up, float rise){ float k = smoothstep(-.55, .95, rise); return mix(deep * (1.0 - .35 * up.a * smoothstep(.0, -.8, rise)), up.rgb, k * k * up.a); }
`;

const BLOCK_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aUv;
layout(location=2) in vec3 aLight;
uniform mat4 uVP;
uniform vec3 uEye;
uniform vec3 uOff;   // 島の ずれ（となりの島・せり上がる島）
out vec3 vUv; out vec3 vLight; out float vDist; out vec3 vP;
void main(){ vec3 p = aPos + uOff; gl_Position = uVP * vec4(p, 1.0); vUv = aUv; vLight = aLight; vDist = distance(p, uEye); vP = p; }`;

const BLOCK_FS = `#version 300 es
${COMMON}
precision highp sampler2DArray;
in vec3 vUv; in vec3 vLight; in float vDist; in vec3 vP;
uniform sampler2DArray uTex;
uniform float uDay;
uniform vec4 uTint;   // rgb と混ぜる割合
uniform float uAlpha;
uniform vec4 uFog;    // 水の中: rgb と、見える遠さ（0 なら使わない）
uniform float uHand;  // 手に持った あかりの強さ
uniform vec3 uGlow;   // あかりの色（地下の場所ごとに変わる）
uniform float uDim;   // あかりの無い所の明るさ（あなの中は、まっくらにしない）
uniform vec2 uHaze;   // かすみ始める遠さと、かすみきる遠さ
uniform vec4 uUp;     // うみの そこ: 上のほうの水の色（a が 0 なら使わない）
uniform vec2 uSun;    // うみの そこ: 日の光のとどき方と、時間
uniform vec3 uEye;
out vec4 o;
void main(){
  // 層が負のもの（単色の箱）は、となりの色が混ざらないように縮めない絵から読む
  vec4 t = vUv.z < 0.0 ? textureLod(uTex, vec3(vUv.xy, -vUv.z - 1.0), 0.0) : texture(uTex, vUv);
  if (t.a < 0.5) discard;
  float sky = vLight.y, lamp = vLight.z;
  // 明るさ 2 より上は、ガラスごしの うすい水の印
  float thin = step(1.9, vLight.x), shade = vLight.x - thin * 2.0;
  vec3 skyC = mix(vec3(.29,.37,.60), vec3(1.04,1.0,.94), uDay);
  float hand = lamp > 1.5 ? 0.0 : uHand * clamp(1.06 - vDist / (uUp.a > 0.0 ? 19.0 : 12.0), 0.0, 1.0);
  // 空の光が届かない所（ほらあな）は、昼でも暗い
  vec3 l = skyC * (pow(sky, 1.5) * .96) + vec3(.075,.08,.10) + uGlow * uDim;
  if (uUp.a > 0.0) {
    float s2 = pow(sky, 1.5);
    l = mix(vec3(.035,.06,.12), vec3(.74,.90,.96), uSun.x) * s2 * (.62 + .38 * smoothstep(5.0, 38.0, vP.y)) + vec3(.05,.07,.10) + uGlow * uDim;
    l += vec3(.95,1.0,.82) * caustic(vP.xz + vP.y * .4, uSun.y) * uSun.x * .55 * s2 * smoothstep(.62, .98, shade) * exp(-vDist / 40.0);
  }
  vec3 b = max(uGlow * pow(min(lamp, 1.0), 1.35), (uUp.a > 0.0 ? vec3(.92,1.02,.98) : vec3(1.16,.82,.48)) * pow(hand, 1.5)) * 1.15;
  vec3 lit = l + b * (1.0 - .75 * clamp(max(l.r, l.g), 0., 1.));
  // あかり 2: 自分の色で光る / 3: 光るが、面の向きの明るさは付く（ひかる魚・足し算で重ねる光）
  vec3 c = lamp > 2.5 ? t.rgb * shade : lamp > 1.5 ? t.rgb * 1.08 : t.rgb * lit * shade;
  c = mix(c, uTint.rgb, uTint.a);
  if (uFog.a > 0.0) c = mix(water(uFog.rgb, uUp, (vP.y - uEye.y) / max(vDist, .01)), c, exp(-pow(vDist / uFog.a, 1.0 + .35 * uUp.a)));
  else c = mix(c, horizon(uDay), smoothstep(uHaze.x, uHaze.y, vDist) * .85 * step(.02, sky));
  o = vec4(c, uAlpha * (1.0 - thin * .55));
}`;

const FULL_VS = `#version 300 es
out vec2 vN;
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0; vN = p; gl_Position = vec4(p, 1.0, 1.0); }`;

const SKY_FS = `#version 300 es
${COMMON}
in vec2 vN;
uniform vec3 uF, uR, uU, uEye, uSun;
uniform vec4 uFog, uUp;
uniform vec2 uSeaSun;
uniform float uDay, uT;
out vec4 o;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec3 d = normalize(uF + vN.x * uR + vN.y * uU);
  if (uFog.a > 0.0) {
    vec3 w = water(uFog.rgb, uUp, d.y);
    if (uUp.a > 0.0 && d.y > .04) {
      // 下から見た水面: あみ目に ゆれる光と、にじんだ お日さま
      float far = (54.0 - uEye.y) / d.y;
      vec2 p = uEye.xz + d.xz * far;
      w += vec3(.62,.70,.58) * (caustic(p * .55, uT * .8) * .75 + caustic(p * .21 + 7.0, uT * .5) * .5) * exp(-far / 34.0) * uSeaSun.x;
      float s = max(0.0, dot(d, normalize(vec3(.32, 1.0, -.38))));
      w += vec3(1.0,.98,.84) * (pow(s, 60.0) * .6 + pow(s, 9.0) * .26) * uSeaSun.x;
    }
    o = vec4(w, 1.0);
    return;
  }
  vec3 hor = horizon(uDay);
  vec3 zen = mix(vec3(.025,.06,.14), vec3(.20,.46,.70), uDay);
  vec3 c = mix(hor, zen, smoothstep(0.0, .62, d.y));
  // 日と月（東からのぼって西へしずむ）。低いときは、空が朱にそまる
  vec3 sd = uSun;
  float lowSun = 1.0 - smoothstep(.0, .5, sd.y);
  vec3 sx = normalize(cross(vec3(0,1,0), sd)), sy = cross(sd, sx);
  float k = dot(d, sd);
  c = mix(c, vec3(1.0,.72,.52), max(uDay, .25) * (.3 + .6 * lowSun) * smoothstep(.45 - .4 * lowSun, 1.0, k) * smoothstep(.55, .0, d.y));
  if (k > 0.0 && sd.y > -.12) {
    vec2 g = (floor(vec2(dot(d, sx), dot(d, sy)) / k * 110.0) + .5) / 110.0;
    float r = length(g);
    vec3 sun = vec3(.89,.27,.18), moon = vec3(.98,.95,.82);
    if (r < .088) c = mix(moon * (.93 + .07 * h21(floor(g * 40.0))), sun, uDay);
    else c += mix(vec3(.10,.10,.08), vec3(.30,.14,.05), uDay) * smoothstep(.34, .088, r);
  }
  // 星（ドット）
  if (d.y > .04 && uDay < .7) {
    vec2 q = floor(vec2(atan(d.x, d.z) * 90.0, asin(d.y) * 110.0));
    float s = h21(q);
    if (s > .9935) c += (1.0 - uDay / .7) * (.45 + .55 * sin(uT * 1.6 + s * 900.0)) * vec3(.95,.93,.8);
  }
  // 遠くの富士（段々のドットの山）
  float a = floor((atan(d.x, -d.z) + .42) * 170.0) / 170.0;
  float top = min(.155, .235 * exp(-abs(a) * 4.6));
  top = floor(top * 150.0) / 150.0;
  if (d.y < top && d.y > -.02) {
    float snow = .105 + .016 * sin(a * 95.0) + .010 * sin(a * 41.0);
    vec3 m = d.y > floor(snow * 150.0) / 150.0 ? mix(vec3(.42,.50,.64), vec3(.97,.98,.98), uDay) : mix(vec3(.09,.15,.28), vec3(.33,.49,.66), uDay);
    c = mix(hor, m, .32 + .6 * smoothstep(-.01, .10, d.y));
  }
  // 四角い雲
  if (d.y > .03 && uEye.y < 100.0) {
    float dist = (104.0 - uEye.y) / d.y;
    vec2 p = floor((uEye.xz + d.xz * dist + vec2(uT * .8, 0.0)) / 8.0);
    float n = vn(p * .34) * .75 + h21(p) * .25;
    if (n > .57) c = mix(c, mix(vec3(.22,.29,.44), vec3(1.0,.99,.96), uDay), .82 * smoothstep(420.0, 120.0, dist));
  }
  if (d.y < 0.0) c = mix(hor, mix(vec3(.03,.08,.17), vec3(.12,.40,.58), uDay), smoothstep(0.0, -.12, d.y));
  o = vec4(c, 1.0);
}`;

const SEA_VS = `#version 300 es
precision highp float;
uniform mat4 uVP; uniform float uY; uniform vec2 uC;
out vec3 vP;
void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; vP = vec3(uC.x + q.x * 1800.0, uY, uC.y + q.y * 1800.0); gl_Position = uVP * vec4(vP, 1.0); }`;

const SEA_FS = `#version 300 es
${COMMON}
in vec3 vP;
uniform vec3 uEye; uniform float uDay, uT; uniform sampler2D uFloor; uniform vec2 uSize; uniform vec4 uFog; uniform vec2 uHaze;
out vec4 o;
void main(){
  float dist = distance(vP, uEye);
  // 表は、いまいる島をまんなかにした 3×3 の島の分
  vec2 at = vP.xz + uSize;
  vec2 fl = texture(uFloor, at / (uSize * 3.0)).rg;   // r: 水の深さ g: あかりの光
  // 表の外は深い海。境目が見えないように、はしの手前からなじませる
  float edge = min(min(at.x, uSize.x * 3.0 - at.x), min(at.y, uSize.y * 3.0 - at.y));
  // 水のない所（海より低くほった穴や、ほらあな）には水面を出さない
  if (edge > 0.0 && texelFetch(uFloor, ivec2(at), 0).b < .5) discard;
  // 島ごとの箱の へりも、浅瀬が まっすぐ切れて見えないように深くする
  vec2 cell = abs(fract(at / uSize) - .5) * uSize;
  float rim = min(uSize.x * .5 - cell.x, uSize.y * .5 - cell.y);
  float dp = mix(1.0, fl.r, smoothstep(-.5, 5.0, edge) * smoothstep(.5, 7.0, rim));
  vec2 g = floor(vP.xz * 4.0) / 4.0;
  float w = sin(g.x * 1.1 + uT * .9) + sin(g.y * 1.4 - uT * .7) + sin((g.x + g.y) * .7 + uT * .5) + .6 * sin(g.x * 3.1 - g.y * 2.3 + uT * 1.3);
  float near = smoothstep(95.0, 25.0, dist);
  vec3 c = mix(vec3(.33,.70,.72), vec3(.12,.40,.58), smoothstep(.06, .85, dp));
  c += (step(2.1, w) * .10 + step(2.75, w) * .10) * near;
  c -= step(w, -2.2) * .03 * near;
  float foam = step(dp + .05 * sin(uT * 1.1 + g.x * .8 + g.y * .6) + .02 * sin(g.x * 5.0 + g.y * 7.0), .085);
  c = mix(c, vec3(.95,.97,.95), foam * .72 * near);
  c *= mix(vec3(.30,.40,.62), vec3(1.0), uDay);
  c += vec3(1.0,.62,.28) * pow(fl.g, 1.5) * .7 * (1.0 - uDay * .8);
  if (uFog.a > 0.0) { o = vec4(mix(uFog.rgb, c * 1.15, exp(-dist / (uFog.a * 1.6))), .8); return; }
  c = mix(c, horizon(uDay), smoothstep(uHaze.x, uHaze.y * 1.8, dist));
  o = vec4(c, mix(mix(.60, .965, smoothstep(.0, .75, dp)), 1.0, foam * .6));
}`;

export interface Program { p: WebGLProgram; u: (name: string) => WebGLUniformLocation | null }

function program(gl: WebGL2RenderingContext, vs: string, fs: string): Program {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
  const cache = new Map<string, WebGLUniformLocation | null>();
  return { p, u: name => { if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name)); return cache.get(name)!; } };
}

export interface Buffer { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; quads: number }

/** 描画に要る物ひとそろい（画面が失われたら作り直す） */
export class Kit {
  readonly block: Program;
  readonly sky: Program;
  readonly sea: Program;
  readonly empty: WebGLVertexArrayObject;
  private index: WebGLBuffer;
  private indexQuads = 0;
  private tex: WebGLTexture;
  private layers: number;
  private floor: WebGLTexture;
  private floorReady = false;
  readonly gl: WebGL2RenderingContext;
  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.block = program(gl, BLOCK_VS, BLOCK_FS);
    this.sky = program(gl, FULL_VS, SKY_FS);
    this.sea = program(gl, SEA_VS, SEA_FS);
    this.empty = gl.createVertexArray()!;
    this.index = gl.createBuffer()!;
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    // かさねられる枚数の上限は端末ごとに違う（WebGL2 の決まりでは 256 以上）。足りなければ、後ろの まぜブロックの絵から入れない
    this.layers = Math.min(TILES.length, gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) as number);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 5, gl.RGBA8, TILE, TILE, this.layers);
    const tiles = allTiles();
    TILES.slice(0, this.layers).forEach((t, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, TILE, TILE, 1, gl.RGBA, gl.UNSIGNED_BYTE, tiles.get(t)!));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
    this.floor = gl.createTexture()!;
  }
  setFlag(flag: string): void {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, LAYER.flag, TILE, TILE, 1, gl.RGBA, gl.UNSIGNED_BYTE, drawFlag(flag));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  }
  /** まぜブロックの絵を入れる */
  setTiles(list: readonly { layer: number; d: Uint8Array }[]): void {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    for (const t of list) if (t.layer < this.layers) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, t.layer, TILE, TILE, 1, gl.RGBA, gl.UNSIGNED_BYTE, t.d);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  }
  /** ほっているときの ひび */
  setCrack(step: number): void {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, LAYER.hibi, TILE, TILE, 1, gl.RGBA, gl.UNSIGNED_BYTE, drawCrack(step));
  }
  /** 海の底の深さ・水の上に落ちるあかり・水があるか（RGBA で w*d）。gx, gz は、いまいる島から見た島の場所（-1〜1） */
  setFloor(data: Uint8Array, w: number, d: number, gx = 0, gz = 0): void {
    const { gl } = this;
    if (!this.floorReady) this.clearFloor(w, d);
    gl.bindTexture(gl.TEXTURE_2D, this.floor);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, (gx + 1) * w, (gz + 1) * d, w, d, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }
  /** 3×3 の島の分を、ぜんぶ深い海にする */
  clearFloor(w: number, d: number): void {
    const { gl } = this;
    const deep = new Uint8Array(w * d * 9 * 4);
    for (let k = 0; k < deep.length; k += 4) { deep[k] = 255; deep[k + 2] = 255; }
    gl.bindTexture(gl.TEXTURE_2D, this.floor);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w * 3, d * 3, 0, gl.RGBA, gl.UNSIGNED_BYTE, deep);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.floorReady = true;
  }
  bindTextures(): void {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.floor);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
  }
  private growIndex(quads: number): void {
    if (quads <= this.indexQuads) return;
    const { gl } = this;
    const n = Math.max(quads, 4096, this.indexQuads * 2);
    const a = new Uint32Array(n * 6);
    for (let q = 0; q < n; q++) a.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a, gl.STATIC_DRAW);
    this.indexQuads = n;
  }
  buffer(): Buffer {
    const { gl } = this;
    this.growIndex(1);
    const vao = gl.createVertexArray()!;
    const vbo = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    for (let k = 0; k < 3; k++) {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, 3, gl.FLOAT, false, FLOATS * 4, k * 12);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index);
    gl.bindVertexArray(null);
    return { vao, vbo, quads: 0 };
  }
  upload(b: Buffer, m: Mesh, dynamic = false): void {
    const { gl } = this;
    this.growIndex(m.quads);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, m.used, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    b.quads = m.quads;
  }
  drop(b: Buffer): void {
    this.gl.deleteBuffer(b.vbo);
    this.gl.deleteVertexArray(b.vao);
  }
  draw(b: Buffer): void {
    if (!b.quads) return;
    const { gl } = this;
    gl.bindVertexArray(b.vao);
    gl.drawElements(gl.TRIANGLES, b.quads * 6, gl.UNSIGNED_INT, 0);
  }
}
