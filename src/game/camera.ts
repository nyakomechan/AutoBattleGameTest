import { WORLD_H, WORLD_W } from "./map";
import type { Vec2 } from "./types";
import { clamp } from "./types";

export class Camera {
  x = 0;
  y = 0;
  zoom = 1;
  viewW = 0;
  viewH = 0;

  centerOn(p: Vec2): void {
    this.x = p.x - this.viewW / 2 / this.zoom;
    this.y = p.y - this.viewH / 2 / this.zoom;
    this.clampToWorld();
  }

  pan(dx: number, dy: number): void {
    this.x += dx / this.zoom;
    this.y += dy / this.zoom;
    this.clampToWorld();
  }

  zoomAt(screen: Vec2, factor: number): void {
    const before = this.screenToWorld(screen);
    this.zoom = clamp(this.zoom * factor, 0.5, 2);
    const after = this.screenToWorld(screen);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clampToWorld();
  }

  clampToWorld(): void {
    const vw = this.viewW / this.zoom;
    const vh = this.viewH / this.zoom;
    this.x = clamp(this.x, Math.min(0, (WORLD_W - vw) / 2), Math.max(0, WORLD_W - vw));
    this.y = clamp(this.y, Math.min(0, (WORLD_H - vh) / 2), Math.max(0, WORLD_H - vh));
  }

  screenToWorld(s: Vec2): Vec2 {
    return { x: this.x + s.x / this.zoom, y: this.y + s.y / this.zoom };
  }

  worldToScreen(w: Vec2): Vec2 {
    return { x: (w.x - this.x) * this.zoom, y: (w.y - this.y) * this.zoom };
  }
}
