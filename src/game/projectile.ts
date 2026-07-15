import type { Team, Vec2 } from "./types";
import { distSq } from "./types";
import type { GameMap } from "./map";
import type { Unit } from "./unit";
import type { EnemyBase } from "./base";

export interface Projectile {
  pos: Vec2;
  angle: number;
  speed: number;
  damage: number;
  team: Team;
  traveled: number;
  maxDist: number;
  dead: boolean;
  /** cannon の砲弾は描画を変える */
  isShell: boolean;
}

export function updateProjectiles(
  projectiles: Projectile[],
  units: Unit[],
  bases: EnemyBase[],
  map: GameMap,
  dt: number
): void {
  for (const p of projectiles) {
    if (p.dead) continue;
    // 高速弾のすり抜け防止のためサブステップで進める
    const total = p.speed * dt;
    const steps = Math.max(1, Math.ceil(total / 8));
    const stepLen = total / steps;
    const dx = Math.cos(p.angle) * stepLen;
    const dy = Math.sin(p.angle) * stepLen;

    for (let i = 0; i < steps && !p.dead; i++) {
      p.pos.x += dx;
      p.pos.y += dy;
      p.traveled += stepLen;

      if (p.traveled >= p.maxDist || map.isWallAt(p.pos.x, p.pos.y)) {
        p.dead = true;
        break;
      }
      for (const u of units) {
        if (u.dead || u.team === p.team) continue;
        const r = u.stats.radius + 3;
        if (distSq(p.pos, u.pos) < r * r) {
          u.applyDamage(p.damage);
          p.dead = true;
          break;
        }
      }
      if (p.dead) break;
      if (p.team === "player") {
        for (const b of bases) {
          if (b.dead) continue;
          const r = b.radius;
          if (distSq(p.pos, b.pos) < r * r) {
            b.applyDamage(p.damage);
            p.dead = true;
            break;
          }
        }
      }
    }
  }
  // 死んだ弾を除去
  for (let i = projectiles.length - 1; i >= 0; i--) {
    if (projectiles[i].dead) projectiles.splice(i, 1);
  }
}
