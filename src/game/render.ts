import type { Camera } from "./camera";
import type { Game } from "./game";
import type { Input } from "./input";
import { MAP_H, MAP_W, TILE, WORLD_H, WORLD_W } from "./map";
import type { Unit } from "./unit";

export function render(ctx: CanvasRenderingContext2D, game: Game, camera: Camera, input: Input): void {
  ctx.save();
  ctx.fillStyle = "#0b0e12";
  ctx.fillRect(0, 0, camera.viewW, camera.viewH);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  drawMap(ctx, game, camera);
  drawBases(ctx, game);
  drawWaypoints(ctx, input);
  for (const u of game.units) {
    if (u.team === "enemy" && !game.fog.isVisible(u.pos)) continue;
    drawUnit(ctx, u, input.selected.has(u.id));
  }
  drawProjectiles(ctx, game);
  drawFog(ctx, game);
  drawSelectedRings(ctx, input);
  ctx.restore();

  drawSelectionBox(ctx, input);
}

function drawMap(ctx: CanvasRenderingContext2D, game: Game, camera: Camera): void {
  // 見えているタイル範囲のみ描画
  const tx0 = Math.max(0, Math.floor(camera.x / TILE));
  const ty0 = Math.max(0, Math.floor(camera.y / TILE));
  const tx1 = Math.min(MAP_W - 1, Math.ceil((camera.x + camera.viewW / camera.zoom) / TILE));
  const ty1 = Math.min(MAP_H - 1, Math.ceil((camera.y + camera.viewH / camera.zoom) / TILE));

  ctx.fillStyle = "#1a212b";
  ctx.fillRect(tx0 * TILE, ty0 * TILE, (tx1 - tx0 + 1) * TILE, (ty1 - ty0 + 1) * TILE);

  // 床の薄いグリッド
  ctx.strokeStyle = "rgba(255,255,255,0.03)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let tx = tx0; tx <= tx1 + 1; tx++) {
    ctx.moveTo(tx * TILE, ty0 * TILE);
    ctx.lineTo(tx * TILE, (ty1 + 1) * TILE);
  }
  for (let ty = ty0; ty <= ty1 + 1; ty++) {
    ctx.moveTo(tx0 * TILE, ty * TILE);
    ctx.lineTo((tx1 + 1) * TILE, ty * TILE);
  }
  ctx.stroke();

  ctx.fillStyle = "#39465c";
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (game.map.isWallTile(tx, ty)) {
        ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
      }
    }
  }
}

function drawBases(ctx: CanvasRenderingContext2D, game: Game): void {
  for (const b of game.bases) {
    const visible = game.fog.isVisible(b.pos);
    if (!visible && !b.discovered) continue;

    // 破壊済み拠点は残骸として表示
    if (b.dead) {
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = "#242a33";
      ctx.strokeStyle = "#3a424e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const r = b.radius * (i % 2 === 0 ? 0.9 : 0.65);
        const x = b.pos.x + Math.cos(a) * r;
        const y = b.pos.y + Math.sin(a) * r;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      continue;
    }

    ctx.save();
    if (!visible) ctx.globalAlpha = 0.45; // 発見済みだが霧の中: 残像表示
    // 本体(六角形)
    ctx.fillStyle = "#7a2f2f";
    ctx.strokeStyle = "#e6604e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const x = b.pos.x + Math.cos(a) * b.radius;
      const y = b.pos.y + Math.sin(a) * b.radius;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#2b0f0f";
    ctx.beginPath();
    ctx.arc(b.pos.x, b.pos.y, b.radius * 0.4, 0, Math.PI * 2);
    ctx.fill();

    if (visible) {
      drawHpBar(ctx, b.pos.x, b.pos.y - b.radius - 12, 60, b.hp / b.maxHp, "#e6604e");
    }
    ctx.restore();
  }
}

function drawUnit(ctx: CanvasRenderingContext2D, u: Unit, selected: boolean): void {
  const { radius, color } = u.stats;
  const { x, y } = u.pos;

  // 車体
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(u.bodyAngle);
  ctx.fillStyle = u.team === "player" ? color : color;
  ctx.strokeStyle = u.team === "player" ? "#dff3ff" : "#3d1410";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 進行方向のくさび
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(radius * 0.2, -radius * 0.5);
  ctx.lineTo(radius * 0.2, radius * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 砲塔(全方位に独立して回転)
  if (!u.stats.melee) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(u.turretAngle);
    ctx.strokeStyle = u.team === "player" ? "#eef6ff" : "#31110d";
    ctx.lineWidth = u.kind === "cannon" ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(radius + 8, 0);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // 近接ユニットは牙マーク
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(u.turretAngle);
    ctx.strokeStyle = "#31110d";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(radius * 0.3, -radius * 0.5);
    ctx.lineTo(radius + 4, 0);
    ctx.lineTo(radius * 0.3, radius * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  // HPバー(満タン時は非表示)
  if (u.hp < u.stats.maxHp) {
    drawHpBar(ctx, x, y - radius - 8, radius * 2.4, u.hp / u.stats.maxHp, u.team === "player" ? "#5ae67a" : "#e6604e");
  }
  if (selected) {
    ctx.strokeStyle = "#7dff9e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawHpBar(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, ratio: number, color: string): void {
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(cx - w / 2, cy, w, 4);
  ctx.fillStyle = color;
  ctx.fillRect(cx - w / 2, cy, w * Math.max(0, ratio), 4);
}

function drawWaypoints(ctx: CanvasRenderingContext2D, input: Input): void {
  // 選択中ユニットの経路とウェイポイントを表示
  for (const u of input.selectedUnits()) {
    if (u.path.length === 0 && u.orders.length === 0) continue;
    ctx.strokeStyle = "rgba(125,255,158,0.4)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(u.pos.x, u.pos.y);
    for (const p of u.path) ctx.lineTo(p.x, p.y);
    for (const o of u.orders) ctx.lineTo(o.x, o.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const goals = [...(u.path.length > 0 ? [u.path[u.path.length - 1]] : []), ...u.orders];
    ctx.fillStyle = "rgba(125,255,158,0.7)";
    for (const g of goals) {
      ctx.beginPath();
      ctx.arc(g.x, g.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawProjectiles(ctx: CanvasRenderingContext2D, game: Game): void {
  for (const p of game.projectiles) {
    if (p.team === "enemy" && !game.fog.isVisible(p.pos)) continue;
    ctx.fillStyle = p.team === "player" ? "#ffe97a" : "#ff8d6b";
    ctx.beginPath();
    ctx.arc(p.pos.x, p.pos.y, p.isShell ? 5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFog(ctx: CanvasRenderingContext2D, game: Game): void {
  const layer = game.fog.getLayer();
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(layer as CanvasImageSource, 0, 0, MAP_W, MAP_H, 0, 0, WORLD_W, WORLD_H);
  ctx.restore();
}

function drawSelectedRings(ctx: CanvasRenderingContext2D, input: Input): void {
  // 選択ユニットの視界範囲(索敵範囲)を薄く表示
  ctx.strokeStyle = "rgba(90,209,230,0.25)";
  ctx.lineWidth = 1.5;
  for (const u of input.selectedUnits()) {
    ctx.beginPath();
    ctx.arc(u.pos.x, u.pos.y, u.stats.vision, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,233,122,0.25)";
    ctx.beginPath();
    ctx.arc(u.pos.x, u.pos.y, u.stats.range, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(90,209,230,0.25)";
  }
}

function drawSelectionBox(ctx: CanvasRenderingContext2D, input: Input): void {
  if (!input.dragStart) return;
  const x = Math.min(input.dragStart.x, input.mouse.x);
  const y = Math.min(input.dragStart.y, input.mouse.y);
  const w = Math.abs(input.mouse.x - input.dragStart.x);
  const h = Math.abs(input.mouse.y - input.dragStart.y);
  if (w < 4 && h < 4) return;
  ctx.fillStyle = "rgba(125,255,158,0.08)";
  ctx.strokeStyle = "rgba(125,255,158,0.7)";
  ctx.lineWidth = 1;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
}
