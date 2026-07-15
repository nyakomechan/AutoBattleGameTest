import { EnemyBase } from "./base";
import { FogOfWar } from "./fog";
import { GameMap, tileCenter } from "./map";
import { findPath } from "./pathfinding";
import type { Projectile } from "./projectile";
import { updateProjectiles } from "./projectile";
import type { Vec2 } from "./types";
import { vec } from "./types";
import type { UnitKind, World } from "./unit";
import { Unit } from "./unit";

export type GameResult = "playing" | "victory" | "defeat";

const MAX_ENEMIES = 26;

export class Game implements World {
  map = new GameMap();
  units: Unit[] = [];
  bases: EnemyBase[] = [];
  projectiles: Projectile[] = [];
  fog: FogOfWar;
  playerStart: Vec2;
  result: GameResult = "playing";
  paused = false;
  speed = 1;
  elapsed = 0;
  private fogTimer = 0;

  constructor() {
    this.fog = new FogOfWar(this.map);
    this.playerStart = tileCenter(5, 34);
    this.setup();
    this.fog.update(this.playerUnits());
  }

  private setup(): void {
    // 自軍: Scout x2, Rifle x4, Cannon x2 を左下に配置
    const layout: Array<[UnitKind, number, number]> = [
      ["scout", 7, 32],
      ["scout", 4, 32],
      ["rifle", 6, 34],
      ["rifle", 8, 34],
      ["rifle", 5, 36],
      ["rifle", 7, 36],
      ["cannon", 3, 35],
      ["cannon", 4, 37],
    ];
    for (const [kind, tx, ty] of layout) {
      this.units.push(new Unit(kind, "player", tileCenter(tx, ty)));
    }

    // 敵拠点3箇所と初期防衛部隊
    const baseDefs: Array<{ tile: [number, number]; guards: Array<[UnitKind, number, number]> }> = [
      {
        tile: [52, 5],
        guards: [
          ["shooter", 49, 7],
          ["shooter", 55, 8],
          ["chaser", 51, 9],
        ],
      },
      {
        tile: [30, 4],
        guards: [
          ["shooter", 28, 7],
          ["chaser", 32, 7],
          ["chaser", 30, 9],
        ],
      },
      {
        tile: [53, 33],
        guards: [
          ["shooter", 50, 31],
          ["shooter", 53, 29],
          ["chaser", 49, 35],
        ],
      },
    ];
    let delay = 8;
    for (const def of baseDefs) {
      this.bases.push(new EnemyBase(tileCenter(def.tile[0], def.tile[1]), 1400, delay));
      delay += 3; // スポーンタイミングをずらす
      for (const [kind, tx, ty] of def.guards) {
        this.units.push(new Unit(kind, "enemy", tileCenter(tx, ty)));
      }
    }

    // マップ中間の遊撃(索敵の緊張感用)
    for (const [tx, ty] of [
      [22, 20],
      [36, 18],
      [40, 34],
    ]) {
      this.units.push(new Unit("chaser", "enemy", tileCenter(tx, ty)));
    }
  }

  playerUnits(): Unit[] {
    return this.units.filter((u) => u.team === "player" && !u.dead);
  }

  isVisibleToPlayer(pos: Vec2): boolean {
    return this.fog.isVisible(pos);
  }

  update(dt: number): void {
    if (this.paused || this.result !== "playing") return;
    dt *= this.speed;
    this.elapsed += dt;

    for (const u of this.units) {
      if (!u.dead) u.update(this, dt);
    }
    updateProjectiles(this.projectiles, this.units, this.bases, this.map, dt);
    this.updateBases(dt);

    // 索敵の更新は 0.12s ごとに間引く
    this.fogTimer -= dt;
    if (this.fogTimer <= 0) {
      this.fogTimer = 0.12;
      this.fog.update(this.playerUnits());
      for (const b of this.bases) {
        if (!b.dead && !b.discovered && this.fog.isVisible(b.pos)) b.discovered = true;
      }
    }

    // 死んだユニットを除去
    for (let i = this.units.length - 1; i >= 0; i--) {
      if (this.units[i].dead) this.units.splice(i, 1);
    }

    // 勝敗判定
    if (this.bases.every((b) => b.dead)) {
      this.result = "victory";
    } else if (this.playerUnits().length === 0) {
      this.result = "defeat";
    }
  }

  private updateBases(dt: number): void {
    const enemyCount = this.units.filter((u) => u.team === "enemy" && !u.dead).length;
    for (const b of this.bases) {
      if (b.dead) continue;
      b.spawnTimer -= dt;
      if (b.spawnTimer > 0) continue;
      b.spawnTimer = 11;
      if (enemyCount >= MAX_ENEMIES) continue;
      b.spawnCount++;
      const kind: UnitKind = b.spawnCount % 2 === 0 ? "shooter" : "chaser";
      const spawnPos = this.findSpawnPos(b.pos);
      if (!spawnPos) continue;
      const u = new Unit(kind, "enemy", spawnPos);
      // 3体に1体は襲撃部隊としてプレイヤー開始地点へ向かわせる
      if (b.spawnCount % 3 === 0) {
        u.anchor = { ...this.playerStart };
        u.path = findPath(this.map, u.pos, this.playerStart, u.stats.radius);
        u.state = "moving";
      }
      this.units.push(u);
    }
  }

  private findSpawnPos(basePos: Vec2): Vec2 | null {
    for (let attempt = 0; attempt < 12; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = 50 + Math.random() * 30;
      const p = vec(basePos.x + Math.cos(a) * r, basePos.y + Math.sin(a) * r);
      if (this.map.isFree(p.x, p.y, 12)) return p;
    }
    return null;
  }
}
