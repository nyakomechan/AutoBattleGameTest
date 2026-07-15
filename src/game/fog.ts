import { GameMap, MAP_H, MAP_W, TILE, tileCenter } from "./map";
import type { Unit } from "./unit";
import type { Vec2 } from "./types";

export const FOG_UNSEEN = 0;
export const FOG_EXPLORED = 1;
export const FOG_VISIBLE = 2;

/** 戦場の霧: 未探索 / 探索済み / 視界内 の3段階をタイル単位で管理 */
export class FogOfWar {
  grid: Uint8Array;
  private map: GameMap;
  /** 描画用オフスクリーンキャンバス(1タイル=1px で塗って拡大する) */
  canvas: OffscreenCanvas | HTMLCanvasElement;
  private ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
  private dirty = true;

  constructor(map: GameMap) {
    this.map = map;
    this.grid = new Uint8Array(MAP_W * MAP_H);
    if (typeof OffscreenCanvas !== "undefined") {
      this.canvas = new OffscreenCanvas(MAP_W, MAP_H);
    } else {
      this.canvas = document.createElement("canvas");
      this.canvas.width = MAP_W;
      this.canvas.height = MAP_H;
    }
    this.ctx = this.canvas.getContext("2d") as CanvasRenderingContext2D;
  }

  update(playerUnits: Unit[]): void {
    // 視界内 → 探索済み に戻す
    for (let i = 0; i < this.grid.length; i++) {
      if (this.grid[i] === FOG_VISIBLE) this.grid[i] = FOG_EXPLORED;
    }
    for (const u of playerUnits) {
      if (u.dead) continue;
      const vision = u.stats.vision;
      const tx0 = Math.max(0, Math.floor((u.pos.x - vision) / TILE));
      const ty0 = Math.max(0, Math.floor((u.pos.y - vision) / TILE));
      const tx1 = Math.min(MAP_W - 1, Math.floor((u.pos.x + vision) / TILE));
      const ty1 = Math.min(MAP_H - 1, Math.floor((u.pos.y + vision) / TILE));
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const c = tileCenter(tx, ty);
          const dx = c.x - u.pos.x;
          const dy = c.y - u.pos.y;
          if (dx * dx + dy * dy > vision * vision) continue;
          const idx = ty * MAP_W + tx;
          if (this.grid[idx] === FOG_VISIBLE) continue;
          // 壁越しは見えない(壁タイル自体は見える)
          if (!this.map.isWallTile(tx, ty) && !this.map.hasLineOfSight(u.pos, c)) continue;
          if (this.map.isWallTile(tx, ty) && !this.map.hasLineOfSight(u.pos, nearestEdge(u.pos, c))) continue;
          this.grid[idx] = FOG_VISIBLE;
        }
      }
    }
    this.dirty = true;
  }

  isVisible(pos: Vec2): boolean {
    const tx = Math.floor(pos.x / TILE);
    const ty = Math.floor(pos.y / TILE);
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
    return this.grid[ty * MAP_W + tx] === FOG_VISIBLE;
  }

  /** 霧レイヤーを 1タイル=1px で再描画して返す */
  getLayer(): OffscreenCanvas | HTMLCanvasElement {
    if (!this.dirty) return this.canvas;
    this.dirty = false;
    const img = this.ctx.createImageData(MAP_W, MAP_H);
    for (let i = 0; i < this.grid.length; i++) {
      const o = i * 4;
      // 黒の不透明度で霧を表現
      const alpha = this.grid[i] === FOG_VISIBLE ? 0 : this.grid[i] === FOG_EXPLORED ? 150 : 245;
      img.data[o] = 6;
      img.data[o + 1] = 8;
      img.data[o + 2] = 12;
      img.data[o + 3] = alpha;
    }
    this.ctx.putImageData(img, 0, 0);
    return this.canvas;
  }
}

/** 壁タイルの視認判定用: 視点に近い側の縁の点を返す */
function nearestEdge(from: Vec2, tileC: Vec2): Vec2 {
  const dx = from.x - tileC.x;
  const dy = from.y - tileC.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: tileC.x + (dx / len) * (TILE * 0.6), y: tileC.y + (dy / len) * (TILE * 0.6) };
}
