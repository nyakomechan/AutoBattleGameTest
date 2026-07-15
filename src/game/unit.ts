import type { GameMap } from "./map";
import { findPath } from "./pathfinding";
import type { Team, Vec2 } from "./types";
import { angleDiff, angleTo, dist, distSq, newId, rotateToward, vec } from "./types";
import type { EnemyBase } from "./base";
import type { Projectile } from "./projectile";

export type UnitKind = "scout" | "rifle" | "cannon" | "chaser" | "shooter";

export interface UnitStats {
  name: string;
  maxHp: number;
  speed: number;
  vision: number;
  range: number;
  damage: number;
  fireInterval: number;
  projectileSpeed: number;
  radius: number;
  turretTurnRate: number; // rad/s
  melee?: boolean;
  color: string;
}

export const UNIT_STATS: Record<UnitKind, UnitStats> = {
  scout: {
    name: "Scout",
    maxHp: 60,
    speed: 150,
    vision: 300,
    range: 150,
    damage: 5,
    fireInterval: 0.18,
    projectileSpeed: 500,
    radius: 9,
    turretTurnRate: 10,
    color: "#5ad1e6",
  },
  rifle: {
    name: "Rifle",
    maxHp: 130,
    speed: 90,
    vision: 200,
    range: 190,
    damage: 11,
    fireInterval: 0.5,
    projectileSpeed: 460,
    radius: 12,
    turretTurnRate: 7,
    color: "#4e9af1",
  },
  cannon: {
    name: "Cannon",
    maxHp: 110,
    speed: 55,
    vision: 160,
    range: 280,
    damage: 45,
    fireInterval: 2.2,
    projectileSpeed: 380,
    radius: 14,
    turretTurnRate: 3.2,
    color: "#8f7df5",
  },
  chaser: {
    name: "Chaser",
    maxHp: 70,
    speed: 125,
    vision: 240,
    range: 26,
    damage: 14,
    fireInterval: 0.7,
    projectileSpeed: 0,
    radius: 11,
    turretTurnRate: 12,
    melee: true,
    color: "#e6604e",
  },
  shooter: {
    name: "Shooter",
    maxHp: 95,
    speed: 70,
    vision: 230,
    range: 180,
    damage: 9,
    fireInterval: 0.8,
    projectileSpeed: 420,
    radius: 12,
    turretTurnRate: 6,
    color: "#e6944e",
  },
};

export type UnitState = "idle" | "moving" | "returning";

/** unit.ts / base.ts / game.ts の循環依存を避けるための最小限のワールド参照 */
export interface World {
  map: GameMap;
  units: Unit[];
  bases: EnemyBase[];
  projectiles: Projectile[];
  playerStart: Vec2;
  isVisibleToPlayer(pos: Vec2): boolean;
}

export class Unit {
  id = newId();
  kind: UnitKind;
  team: Team;
  stats: UnitStats;
  pos: Vec2;
  hp: number;
  bodyAngle = 0;
  turretAngle = 0;
  /** プレイヤーが指定した目的地の列(ウェイポイント) */
  orders: Vec2[] = [];
  /** 現在の目的地までの経路(A* 結果) */
  path: Vec2[] = [];
  state: UnitState = "idle";
  targetId: number | null = null;
  targetBaseId: number | null = null;
  fireCooldown = 0;
  repathTimer = 0;
  /** 敵ユニット用: 警戒位置 */
  anchor: Vec2;
  dead = false;

  constructor(kind: UnitKind, team: Team, pos: Vec2) {
    this.kind = kind;
    this.team = team;
    this.stats = UNIT_STATS[kind];
    this.pos = { ...pos };
    this.hp = this.stats.maxHp;
    this.anchor = { ...pos };
    this.bodyAngle = this.turretAngle = team === "player" ? 0 : Math.PI;
  }

  /** 命令: 目的地列を設定 (append=true で経路を連結) */
  orderMove(world: World, goal: Vec2, append: boolean): void {
    if (append && (this.orders.length > 0 || this.path.length > 0)) {
      this.orders.push({ ...goal });
      return;
    }
    this.orders = [{ ...goal }];
    this.startNextLeg(world);
  }

  stop(): void {
    this.orders = [];
    this.path = [];
    this.state = "idle";
  }

  private startNextLeg(world: World): void {
    const goal = this.orders.shift();
    if (!goal) {
      this.path = [];
      this.state = "idle";
      return;
    }
    this.path = findPath(world.map, this.pos, goal, this.stats.radius);
    this.state = this.path.length > 0 ? "moving" : "idle";
  }

  update(world: World, dt: number): void {
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.updateCombat(world, dt);
    if (this.team === "enemy") this.updateEnemyAI(world);
    this.updateMovement(world, dt);
  }

  // ---- 索敵と全方位射撃 ----

  private updateCombat(world: World, dt: number): void {
    const target = this.acquireTarget(world);
    if (!target) {
      // 目標がなければ砲塔を車体正面へ戻す
      this.turretAngle = rotateToward(this.turretAngle, this.bodyAngle, this.stats.turretTurnRate * 0.5 * dt);
      return;
    }

    const targetAngle = angleTo(this.pos, target.pos);
    this.turretAngle = rotateToward(this.turretAngle, targetAngle, this.stats.turretTurnRate * dt);

    const inRange = dist(this.pos, target.pos) <= this.stats.range + target.radius;
    const aimed = Math.abs(angleDiff(this.turretAngle, targetAngle)) < 0.12;
    if (inRange && aimed && this.fireCooldown <= 0) {
      this.fireCooldown = this.stats.fireInterval;
      if (this.stats.melee) {
        target.applyDamage(this.stats.damage);
      } else {
        const muzzle = vec(
          this.pos.x + Math.cos(this.turretAngle) * (this.stats.radius + 4),
          this.pos.y + Math.sin(this.turretAngle) * (this.stats.radius + 4)
        );
        world.projectiles.push({
          pos: muzzle,
          angle: this.turretAngle,
          speed: this.stats.projectileSpeed,
          damage: this.stats.damage,
          team: this.team,
          traveled: 0,
          maxDist: this.stats.range + 60,
          dead: false,
          isShell: this.kind === "cannon",
        });
      }
    }
  }

  private acquireTarget(world: World): { pos: Vec2; radius: number; applyDamage: (d: number) => void } | null {
    // 既存ターゲットが有効か確認し、無効なら再取得
    const vision = this.stats.vision;
    let best: Unit | null = null;
    let bestD = Infinity;
    for (const u of world.units) {
      if (u.dead || u.team === this.team) continue;
      const d2 = distSq(this.pos, u.pos);
      if (d2 > vision * vision || d2 >= bestD) continue;
      if (!world.map.hasLineOfSight(this.pos, u.pos)) continue;
      best = u;
      bestD = d2;
    }
    if (best) {
      this.targetId = best.id;
      const b = best;
      return { pos: b.pos, radius: b.stats.radius, applyDamage: (d) => b.applyDamage(d) };
    }
    this.targetId = null;

    // プレイヤーユニットは視界内の敵拠点も攻撃対象にする
    if (this.team === "player") {
      let bestBase: EnemyBase | null = null;
      let bestBaseD = Infinity;
      for (const base of world.bases) {
        if (base.dead) continue;
        const d2 = distSq(this.pos, base.pos);
        const reach = vision + base.radius;
        if (d2 > reach * reach || d2 >= bestBaseD) continue;
        if (!world.map.hasLineOfSight(this.pos, base.pos)) continue;
        bestBase = base;
        bestBaseD = d2;
      }
      if (bestBase) {
        const b = bestBase;
        this.targetBaseId = b.id;
        return { pos: b.pos, radius: b.radius, applyDamage: (d) => b.applyDamage(d) };
      }
      this.targetBaseId = null;
    }
    return null;
  }

  // ---- 敵AI: 警戒位置を守り、発見したら追撃 ----

  private updateEnemyAI(world: World): void {
    this.repathTimer -= 1 / 60;
    let nearest: Unit | null = null;
    let nearestD = Infinity;
    for (const u of world.units) {
      if (u.dead || u.team === "enemy") continue;
      const d2 = distSq(this.pos, u.pos);
      if (d2 < nearestD && d2 <= this.stats.vision * this.stats.vision) {
        if (world.map.hasLineOfSight(this.pos, u.pos)) {
          nearest = u;
          nearestD = d2;
        }
      }
    }

    if (nearest) {
      const d = Math.sqrt(nearestD);
      const desired = this.stats.melee ? 0 : this.stats.range * 0.7;
      if (d > desired) {
        // 追撃: 定期的に経路を引き直す
        if (this.repathTimer <= 0) {
          this.repathTimer = 0.5;
          this.path = findPath(world.map, this.pos, nearest.pos, this.stats.radius);
          this.state = "moving";
        }
      } else {
        this.path = [];
        this.state = "idle";
      }
      return;
    }

    // 見失ったら警戒位置へ戻る
    if (this.state !== "returning" && this.path.length === 0 && dist(this.pos, this.anchor) > 60) {
      this.path = findPath(world.map, this.pos, this.anchor, this.stats.radius);
      this.state = "returning";
    }
  }

  // ---- 移動 ----

  private updateMovement(world: World, dt: number): void {
    if (this.path.length === 0) {
      if (this.team === "player" && this.orders.length > 0) this.startNextLeg(world);
      if (this.path.length === 0) {
        if (this.state !== "idle") this.state = "idle";
        this.applySeparation(world, dt, 0.5);
        return;
      }
    }

    const next = this.path[0];
    const d = dist(this.pos, next);
    if (d < 6) {
      this.path.shift();
      if (this.path.length === 0 && this.orders.length > 0 && this.team === "player") {
        this.startNextLeg(world);
      }
      if (this.path.length === 0) {
        this.state = "idle";
        return;
      }
    }

    const dir = angleTo(this.pos, this.path[0]);
    this.bodyAngle = rotateToward(this.bodyAngle, dir, 8 * dt);
    const step = this.stats.speed * dt;
    let vx = Math.cos(dir) * step;
    let vy = Math.sin(dir) * step;

    // 壁に沿ってスライドできるよう軸ごとに判定
    if (world.map.isFree(this.pos.x + vx, this.pos.y + vy, this.stats.radius)) {
      this.pos.x += vx;
      this.pos.y += vy;
    } else if (world.map.isFree(this.pos.x + vx, this.pos.y, this.stats.radius)) {
      this.pos.x += vx;
    } else if (world.map.isFree(this.pos.x, this.pos.y + vy, this.stats.radius)) {
      this.pos.y += vy;
    } else {
      // 完全に詰まったら経路を引き直す
      const goal = this.path[this.path.length - 1];
      this.path = findPath(world.map, this.pos, goal, this.stats.radius);
    }
    this.applySeparation(world, dt, 1);
  }

  /** 近くの味方から押し出されて重なりを避ける */
  private applySeparation(world: World, dt: number, strength: number): void {
    let pushX = 0;
    let pushY = 0;
    for (const u of world.units) {
      if (u === this || u.dead) continue;
      const minDist = this.stats.radius + u.stats.radius + 2;
      const d2 = distSq(this.pos, u.pos);
      if (d2 >= minDist * minDist || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const overlap = (minDist - d) / minDist;
      pushX += ((this.pos.x - u.pos.x) / d) * overlap;
      pushY += ((this.pos.y - u.pos.y) / d) * overlap;
    }
    if (pushX === 0 && pushY === 0) return;
    const px = pushX * 60 * strength * dt;
    const py = pushY * 60 * strength * dt;
    if (world.map.isFree(this.pos.x + px, this.pos.y + py, this.stats.radius)) {
      this.pos.x += px;
      this.pos.y += py;
    }
  }

  applyDamage(d: number): void {
    this.hp -= d;
    if (this.hp <= 0) this.dead = true;
  }
}
