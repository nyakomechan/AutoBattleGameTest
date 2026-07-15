import type { Camera } from "./camera";
import type { Game } from "./game";
import type { Input } from "./input";
import { UNIT_STATS } from "./unit";
import type { UnitKind } from "./unit";

export function renderHud(ctx: CanvasRenderingContext2D, game: Game, camera: Camera, input: Input): void {
  const w = camera.viewW;

  // 上部バー
  ctx.fillStyle = "rgba(8,10,14,0.75)";
  ctx.fillRect(0, 0, w, 34);
  ctx.fillStyle = "#dff3ff";
  ctx.font = "14px monospace";
  ctx.textBaseline = "middle";

  const total = game.bases.length;
  const destroyed = game.bases.filter((b) => b.dead).length;
  const discovered = game.bases.filter((b) => !b.dead && b.discovered).length;
  const own = game.playerUnits().length;
  ctx.fillText(`敵拠点: 撃破 ${destroyed}/${total} (発見 ${discovered})   自軍: ${own} 機`, 12, 17);

  const timeText = `${Math.floor(game.elapsed / 60)}:${String(Math.floor(game.elapsed % 60)).padStart(2, "0")}`;
  const speedText = game.paused ? "⏸ 一時停止" : `▶ x${game.speed}`;
  ctx.textAlign = "right";
  ctx.fillText(`${timeText}   ${speedText}`, w - 12, 17);
  ctx.textAlign = "left";

  // 選択中ユニットの情報
  const sel = input.selectedUnits();
  if (sel.length > 0) {
    const counts = new Map<UnitKind, number>();
    for (const u of sel) counts.set(u.kind, (counts.get(u.kind) ?? 0) + 1);
    const parts = [...counts.entries()].map(([k, n]) => `${UNIT_STATS[k].name} x${n}`);
    ctx.fillStyle = "rgba(8,10,14,0.75)";
    ctx.fillRect(0, camera.viewH - 58, w, 58);
    ctx.fillStyle = "#7dff9e";
    ctx.fillText(`選択中: ${parts.join(" / ")}`, 12, camera.viewH - 40);
    ctx.fillStyle = "#8fa3b8";
    ctx.fillText("右クリック: 移動  Shift+右クリック: 経路追加  S: 停止", 12, camera.viewH - 18);
  } else {
    ctx.fillStyle = "rgba(8,10,14,0.6)";
    ctx.fillRect(0, camera.viewH - 34, w, 34);
    ctx.fillStyle = "#8fa3b8";
    ctx.fillText(
      "左ドラッグ: 選択  A: 全軍選択  右クリック: 移動  Shift+右クリック: 経路追加  Space: 一時停止  1/2: 速度  矢印/画面端: スクロール",
      12,
      camera.viewH - 17
    );
  }

  // 勝敗オーバーレイ
  if (game.result !== "playing") {
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.fillRect(0, 0, w, camera.viewH);
    ctx.textAlign = "center";
    ctx.font = "bold 48px monospace";
    if (game.result === "victory") {
      ctx.fillStyle = "#7dff9e";
      ctx.fillText("VICTORY", w / 2, camera.viewH / 2 - 20);
      ctx.fillStyle = "#dff3ff";
      ctx.font = "18px monospace";
      ctx.fillText("すべての敵拠点を制圧した!", w / 2, camera.viewH / 2 + 24);
    } else {
      ctx.fillStyle = "#e6604e";
      ctx.fillText("DEFEAT", w / 2, camera.viewH / 2 - 20);
      ctx.fillStyle = "#dff3ff";
      ctx.font = "18px monospace";
      ctx.fillText("部隊は全滅した…", w / 2, camera.viewH / 2 + 24);
    }
    ctx.font = "14px monospace";
    ctx.fillStyle = "#8fa3b8";
    ctx.fillText("R キーでリスタート", w / 2, camera.viewH / 2 + 56);
    ctx.textAlign = "left";
  }
}
