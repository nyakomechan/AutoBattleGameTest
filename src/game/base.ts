import type { Vec2 } from "./types";
import { newId } from "./types";

/** 敵拠点。HPを持ち、定期的に防衛ユニットや襲撃部隊をスポーンする */
export class EnemyBase {
  id = newId();
  pos: Vec2;
  hp: number;
  maxHp: number;
  radius = 34;
  spawnTimer: number;
  spawnCount = 0;
  /** プレイヤーが一度でも視認したか(霧の中でも残像表示する) */
  discovered = false;
  dead = false;

  constructor(pos: Vec2, hp = 1400, firstSpawnDelay = 6) {
    this.pos = { ...pos };
    this.hp = this.maxHp = hp;
    this.spawnTimer = firstSpawnDelay;
  }

  applyDamage(d: number): void {
    this.hp -= d;
    if (this.hp <= 0) this.dead = true;
  }
}
