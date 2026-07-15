import { Camera } from "./game/camera";
import { Game } from "./game/game";
import { renderHud } from "./game/hud";
import { Input } from "./game/input";
import { render } from "./game/render";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;

let game = new Game();
const camera = new Camera();
const input = new Input(canvas, game, camera);
// デバッグ/自動テスト用フック
(window as unknown as { __game: Game }).__game = game;

function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  camera.viewW = window.innerWidth;
  camera.viewH = window.innerHeight;
  camera.clampToWorld();
}
window.addEventListener("resize", resize);
resize();
camera.centerOn(game.playerStart);

window.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() === "r" && game.result !== "playing") {
    game = new Game();
    input.game = game;
    input.selected.clear();
    camera.centerOn(game.playerStart);
    (window as unknown as { __game: Game }).__game = game;
  }
});

// 固定タイムステップ更新 + requestAnimationFrame 描画
const STEP = 1 / 60;
let last = performance.now();
let accumulator = 0;

function frame(now: number): void {
  const elapsed = Math.min((now - last) / 1000, 0.25);
  last = now;
  accumulator += elapsed;

  input.updateCamera(elapsed);
  while (accumulator >= STEP) {
    game.update(STEP);
    accumulator -= STEP;
  }

  render(ctx, game, camera, input);
  renderHud(ctx, game, camera, input);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
