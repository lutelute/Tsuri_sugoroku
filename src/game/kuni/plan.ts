// くにづくり: せっけいずを組み立てる道具。x は左右・y は高さ・z は手前（+z が正面）。まんなかの下が基準。
import { bid } from './blocks';

export interface Cell { x: number; y: number; z: number; b: number }

/** 組み立て用の箱。後から置いた物が勝つ */
export class Plan {
  private m = new Map<string, Cell>();
  set(x: number, y: number, z: number, key: string): void {
    this.m.set(`${x},${y},${z}`, { x, y, z, b: bid(key) });
  }
  fill(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, key: string): void {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.set(x, y, z, key);
  }
  /** 四角の外わくだけ */
  ring(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, key: string): void {
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      if (x === x0 || x === x1 || z === z0 || z === z1) for (let y = y0; y <= y1; y++) this.set(x, y, z, key);
    }
  }
  corners(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, key: string): void {
    for (const x of [x0, x1]) for (const z of [z0, z1]) for (let y = y0; y <= y1; y++) this.set(x, y, z, key);
  }
  /** 切妻の屋根（棟は左右）。半分のかわらを交互に使って、ゆるい勾配にする。x0..x1 は軒の端、壁は1つ内側 */
  gable(x0: number, x1: number, z0: number, z1: number, y: number, full = 'kawara', half = 'kawara_han', wall = 'shirakabe'): void {
    for (let k = 0; z0 + k <= z1 - k; k++) {
      const yy = y + Math.floor(k / 2);
      const tile = k % 2 === 0 ? half : full;
      for (const z of [z0 + k, z1 - k]) {
        for (let x = x0; x <= x1; x++) {
          this.set(x, yy, z, tile);
          for (let f = y; f < yy; f++) this.set(x, f, z, x === x0 + 1 || x === x1 - 1 ? wall : 'air');
        }
        this.set(x0, y, z, k < 2 ? tile : 'air');
        this.set(x1, y, z, k < 2 ? tile : 'air');
      }
    }
  }
  /** 四方へ下がる屋根を rings 段だけ（天守の重なる屋根） */
  hip(x0: number, x1: number, z0: number, z1: number, y: number, rings: number, full = 'kawara', half = 'kawara_han'): void {
    for (let k = 0; k < rings && x0 + k <= x1 - k && z0 + k <= z1 - k; k++) {
      const yy = y + Math.floor(k / 2);
      this.ring(x0 + k, x1 - k, yy, yy, z0 + k, z1 - k, k % 2 === 0 ? half : full);
    }
  }
  /**
   * 形の式から、外から見える所だけを置く（中は空。大物の素材を減らす）。
   * f は、そのマスが形の中なら色（ブロックの名前）、外なら null を返す。
   */
  shape(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, f: (x: number, y: number, z: number) => string | null): void {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const key = f(x, y, z);
      if (key === null) continue;
      if (f(x + 1, y, z) && f(x - 1, y, z) && f(x, y + 1, z) && (y === y0 || f(x, y - 1, z)) && f(x, y, z + 1) && f(x, y, z - 1)) continue;
      this.set(x, y, z, key);
    }
  }
  done(): Cell[] {
    return [...this.m.values()].sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x);
  }
}
