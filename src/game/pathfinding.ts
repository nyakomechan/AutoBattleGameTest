import { GameMap, MAP_W, MAP_H, TILE, tileCenter } from "./map";
import type { Vec2 } from "./types";

/**
 * グリッドA*。8方向移動、斜めは両隣が空いている場合のみ許可。
 * 戻り値はワールド座標のウェイポイント列(始点は含まない)。
 */
export function findPath(map: GameMap, from: Vec2, to: Vec2, radius: number): Vec2[] {
  const sx = Math.floor(from.x / TILE);
  const sy = Math.floor(from.y / TILE);
  let gx = Math.floor(to.x / TILE);
  let gy = Math.floor(to.y / TILE);

  // 目的地が壁なら近くの通行可能タイルへ吸着
  if (map.isWallTile(gx, gy)) {
    const near = findNearestOpen(map, gx, gy);
    if (!near) return [];
    gx = near.x;
    gy = near.y;
  }
  if (sx === gx && sy === gy) return [to];

  const size = MAP_W * MAP_H;
  const gScore = new Float64Array(size).fill(Infinity);
  const cameFrom = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const startIdx = sy * MAP_W + sx;
  const goalIdx = gy * MAP_W + gx;
  gScore[startIdx] = 0;

  // シンプルな二分ヒープ
  const heap: number[] = [];
  const fScore = new Float64Array(size).fill(Infinity);
  fScore[startIdx] = heuristic(sx, sy, gx, gy);
  heapPush(heap, fScore, startIdx);

  const DIRS = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];

  while (heap.length > 0) {
    const current = heapPop(heap, fScore);
    if (current === goalIdx) {
      return smoothPath(map, from, to, reconstruct(cameFrom, current), radius);
    }
    if (closed[current]) continue;
    closed[current] = 1;
    const cx = current % MAP_W;
    const cy = (current / MAP_W) | 0;

    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      if (map.isWallTile(nx, ny)) continue;
      // 斜め移動時の角抜け防止
      if (dx !== 0 && dy !== 0 && (map.isWallTile(cx + dx, cy) || map.isWallTile(cx, cy + dy))) continue;
      const nIdx = ny * MAP_W + nx;
      if (closed[nIdx]) continue;
      const cost = dx !== 0 && dy !== 0 ? Math.SQRT2 : 1;
      const tentative = gScore[current] + cost;
      if (tentative < gScore[nIdx]) {
        gScore[nIdx] = tentative;
        cameFrom[nIdx] = current;
        fScore[nIdx] = tentative + heuristic(nx, ny, gx, gy);
        heapPush(heap, fScore, nIdx);
      }
    }
  }
  return [];
}

function heuristic(x0: number, y0: number, x1: number, y1: number): number {
  const dx = Math.abs(x0 - x1);
  const dy = Math.abs(y0 - y1);
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
}

function reconstruct(cameFrom: Int32Array, idx: number): Vec2[] {
  const pts: Vec2[] = [];
  let cur = idx;
  while (cur !== -1) {
    pts.push(tileCenter(cur % MAP_W, (cur / MAP_W) | 0));
    cur = cameFrom[cur];
  }
  pts.reverse();
  return pts;
}

/** 直線で通れる区間のウェイポイントを間引く */
function smoothPath(map: GameMap, from: Vec2, to: Vec2, tilePath: Vec2[], radius: number): Vec2[] {
  const pts = [...tilePath];
  // 目的地タイル中心の代わりに実クリック座標を使う(置けない場合はタイル中心のまま)
  if (pts.length > 0 && map.isFree(to.x, to.y, radius)) {
    pts[pts.length - 1] = { ...to };
  }
  const result: Vec2[] = [];
  let anchor = from;
  let i = 0;
  while (i < pts.length) {
    // anchor から直線で行ける最遠の点を探す
    let far = i;
    for (let j = pts.length - 1; j > i; j--) {
      if (map.hasClearance(anchor, pts[j], radius)) {
        far = j;
        break;
      }
    }
    result.push(pts[far]);
    anchor = pts[far];
    i = far + 1;
  }
  return result;
}

function findNearestOpen(map: GameMap, tx: number, ty: number): { x: number; y: number } | null {
  for (let r = 1; r < 10; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx >= 0 && ny >= 0 && nx < MAP_W && ny < MAP_H && !map.isWallTile(nx, ny)) {
          return { x: nx, y: ny };
        }
      }
    }
  }
  return null;
}

// --- 最小限のバイナリヒープ (fScore で比較) ---
function heapPush(heap: number[], fScore: Float64Array, idx: number): void {
  heap.push(idx);
  let i = heap.length - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (fScore[heap[parent]] <= fScore[heap[i]]) break;
    [heap[parent], heap[i]] = [heap[i], heap[parent]];
    i = parent;
  }
}

function heapPop(heap: number[], fScore: Float64Array): number {
  const top = heap[0];
  const last = heap.pop()!;
  if (heap.length > 0) {
    heap[0] = last;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1;
      const r = l + 1;
      let smallest = i;
      if (l < heap.length && fScore[heap[l]] < fScore[heap[smallest]]) smallest = l;
      if (r < heap.length && fScore[heap[r]] < fScore[heap[smallest]]) smallest = r;
      if (smallest === i) break;
      [heap[smallest], heap[i]] = [heap[i], heap[smallest]];
      i = smallest;
    }
  }
  return top;
}
