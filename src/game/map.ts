import type { Vec2 } from "./types";

export const TILE = 32;
export const MAP_W = 60;
export const MAP_H = 40;
export const WORLD_W = MAP_W * TILE;
export const WORLD_H = MAP_H * TILE;

/** 0 = 床, 1 = 壁 */
export class GameMap {
  tiles: Uint8Array;

  constructor() {
    this.tiles = new Uint8Array(MAP_W * MAP_H);
    this.buildLayout();
  }

  private setRect(x0: number, y0: number, w: number, h: number, v: number): void {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) {
          this.tiles[y * MAP_W + x] = v;
        }
      }
    }
  }

  private buildLayout(): void {
    // 外周壁
    this.setRect(0, 0, MAP_W, 1, 1);
    this.setRect(0, MAP_H - 1, MAP_W, 1, 1);
    this.setRect(0, 0, 1, MAP_H, 1);
    this.setRect(MAP_W - 1, 0, 1, MAP_H, 1);

    // 中央の遮蔽群: 進軍ルートが複数に分かれるように配置
    this.setRect(14, 8, 2, 14, 1); // 左の縦壁
    this.setRect(14, 26, 2, 8, 1); // 左の縦壁(下、間に通路)
    this.setRect(24, 0, 2, 12, 1); // 上の縦壁
    this.setRect(24, 18, 2, 10, 1);
    this.setRect(24, 33, 2, 7, 1);
    this.setRect(34, 6, 12, 2, 1); // 上部の横壁
    this.setRect(34, 14, 2, 12, 1);
    this.setRect(36, 24, 12, 2, 1); // 中央右の横壁
    this.setRect(44, 30, 2, 6, 1);
    this.setRect(42, 12, 2, 8, 1);
    this.setRect(6, 14, 5, 2, 1); // 左上の小障害物
    this.setRect(30, 30, 6, 2, 1);
    this.setRect(52, 16, 6, 2, 1);
    this.setRect(18, 4, 4, 2, 1);
    this.setRect(8, 26, 4, 2, 1);
  }

  isWallTile(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
    return this.tiles[ty * MAP_W + tx] === 1;
  }

  isWallAt(x: number, y: number): boolean {
    return this.isWallTile(Math.floor(x / TILE), Math.floor(y / TILE));
  }

  /** 半径 r の円がその座標に置けるか(壁と重ならないか) */
  isFree(x: number, y: number, r: number): boolean {
    const x0 = Math.floor((x - r) / TILE);
    const y0 = Math.floor((y - r) / TILE);
    const x1 = Math.floor((x + r) / TILE);
    const y1 = Math.floor((y + r) / TILE);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!this.isWallTile(tx, ty)) continue;
        // 円 vs タイル矩形
        const cx = Math.max(tx * TILE, Math.min(x, (tx + 1) * TILE));
        const cy = Math.max(ty * TILE, Math.min(y, (ty + 1) * TILE));
        if ((cx - x) ** 2 + (cy - y) ** 2 < r * r) return false;
      }
    }
    return true;
  }

  /** 2点間に壁がないか(タイル単位のレイキャスト) */
  hasLineOfSight(a: Vec2, b: Vec2): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (TILE / 2)) + 1;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (this.isWallAt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
    }
    return true;
  }

  /** 半径 r の物体が通れる直線経路か */
  hasClearance(a: Vec2, b: Vec2, r: number): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (TILE / 4)) + 1;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (!this.isFree(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, r)) return false;
    }
    return true;
  }
}

export function tileCenter(tx: number, ty: number): Vec2 {
  return { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
}
