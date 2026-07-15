import type { Camera } from "./camera";
import type { Game } from "./game";
import type { Vec2 } from "./types";
import { distSq, vec } from "./types";
import type { Unit } from "./unit";

const EDGE_SCROLL_MARGIN = 24;
const EDGE_SCROLL_SPEED = 520;
const KEY_SCROLL_SPEED = 520;

/** マウス/キーボードによる指揮操作 */
export class Input {
  selected = new Set<number>();
  dragStart: Vec2 | null = null; // スクリーン座標
  mouse: Vec2 = vec(0, 0);
  mouseInside = false;
  private keys = new Set<string>();

  constructor(
    private canvas: HTMLCanvasElement,
    public game: Game,
    private camera: Camera
  ) {
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("mousedown", (e) => this.onMouseDown(e));
    window.addEventListener("mouseup", (e) => this.onMouseUp(e));
    window.addEventListener("mousemove", (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse = vec(e.clientX - rect.left, e.clientY - rect.top);
      this.mouseInside =
        e.clientX >= rect.left && e.clientX < rect.right && e.clientY >= rect.top && e.clientY < rect.bottom;
    });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.camera.zoomAt(this.mouse, e.deltaY < 0 ? 1.15 : 1 / 1.15);
    });
    window.addEventListener("keydown", (e) => this.onKeyDown(e));
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
  }

  private onKeyDown(e: KeyboardEvent): void {
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (k === " ") {
      e.preventDefault();
      this.game.paused = !this.game.paused;
    } else if (k === "1") {
      this.game.speed = 1;
    } else if (k === "2") {
      this.game.speed = 2;
    } else if (k === "s" && !e.repeat) {
      // 選択ユニットを停止
      for (const u of this.selectedUnits()) u.stop();
    } else if (k === "a" && !e.repeat) {
      // 全軍選択
      this.selected = new Set(this.game.playerUnits().map((u) => u.id));
    }
  }

  private onMouseDown(e: MouseEvent): void {
    if (e.button === 0) {
      this.dragStart = { ...this.mouse };
    } else if (e.button === 2) {
      this.issueMoveOrder(e.shiftKey);
    }
  }

  private onMouseUp(e: MouseEvent): void {
    if (e.button !== 0 || !this.dragStart) return;
    const start = this.dragStart;
    this.dragStart = null;
    const dx = this.mouse.x - start.x;
    const dy = this.mouse.y - start.y;
    const isClick = dx * dx + dy * dy < 36;

    if (isClick) {
      // クリック選択: 一番近いユニット (Shift で追加/除外)
      const w = this.camera.screenToWorld(this.mouse);
      let best: Unit | null = null;
      let bestD = 20 * 20;
      for (const u of this.game.playerUnits()) {
        const d2 = distSq(w, u.pos);
        if (d2 < bestD) {
          best = u;
          bestD = d2;
        }
      }
      if (!e.shiftKey) this.selected.clear();
      if (best) {
        if (e.shiftKey && this.selected.has(best.id)) this.selected.delete(best.id);
        else this.selected.add(best.id);
      }
    } else {
      // 矩形選択
      const a = this.camera.screenToWorld(start);
      const b = this.camera.screenToWorld(this.mouse);
      const x0 = Math.min(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const x1 = Math.max(a.x, b.x);
      const y1 = Math.max(a.y, b.y);
      if (!e.shiftKey) this.selected.clear();
      for (const u of this.game.playerUnits()) {
        if (u.pos.x >= x0 && u.pos.x <= x1 && u.pos.y >= y0 && u.pos.y <= y1) {
          this.selected.add(u.id);
        }
      }
    }
  }

  /** 右クリック: 移動命令。Shift+右クリックでウェイポイント連結 */
  private issueMoveOrder(append: boolean): void {
    const units = this.selectedUnits();
    if (units.length === 0) return;
    const goal = this.camera.screenToWorld(this.mouse);
    // 複数ユニットは目標点の周囲に散開させる
    const cols = Math.ceil(Math.sqrt(units.length));
    const spacing = 34;
    units.forEach((u, i) => {
      const ox = ((i % cols) - (cols - 1) / 2) * spacing;
      const oy = (Math.floor(i / cols) - (Math.ceil(units.length / cols) - 1) / 2) * spacing;
      u.orderMove(this.game, vec(goal.x + ox, goal.y + oy), append);
    });
  }

  selectedUnits(): Unit[] {
    return this.game.playerUnits().filter((u) => this.selected.has(u.id));
  }

  /** カメラのスクロール処理(毎フレーム呼ぶ) */
  updateCamera(dt: number): void {
    let dx = 0;
    let dy = 0;
    if (this.keys.has("arrowleft")) dx -= 1;
    if (this.keys.has("arrowright")) dx += 1;
    if (this.keys.has("arrowup")) dy -= 1;
    if (this.keys.has("arrowdown")) dy += 1;
    if (dx !== 0 || dy !== 0) {
      this.camera.pan(dx * KEY_SCROLL_SPEED * dt, dy * KEY_SCROLL_SPEED * dt);
    } else if (this.mouseInside && !this.dragStart) {
      let ex = 0;
      let ey = 0;
      if (this.mouse.x < EDGE_SCROLL_MARGIN) ex = -1;
      else if (this.mouse.x > this.camera.viewW - EDGE_SCROLL_MARGIN) ex = 1;
      if (this.mouse.y < EDGE_SCROLL_MARGIN) ey = -1;
      else if (this.mouse.y > this.camera.viewH - EDGE_SCROLL_MARGIN) ey = 1;
      if (ex !== 0 || ey !== 0) this.camera.pan(ex * EDGE_SCROLL_SPEED * dt, ey * EDGE_SCROLL_SPEED * dt);
    }
    // 死んだユニットを選択から外す
    for (const id of [...this.selected]) {
      if (!this.game.units.some((u) => u.id === id && !u.dead)) this.selected.delete(id);
    }
  }
}
