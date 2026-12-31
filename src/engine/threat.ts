/**
 * What the player is owed before they commit: how much a round of a fight will hurt, and how likely
 * they are to creep past a room. Forecasts only -- nothing here rolls a die or changes state.
 *
 * On paper the player reads the monster table and works these out themselves; the app was the one
 * holding the table shut (#125: "an outcome the player can't influence isn't a decision").
 */
import type { MonsterCount, MonsterTemplate } from "../data/dungeonTables.ts";
import type { SegmentType } from "../data/dungeonTypes.ts";
import type { CombatState } from "./dungeonState.ts";
import { strikeDamage } from "./fight.ts";

/** What the monsters deal next round if every one still standing strikes, before shields or armor.
 * Uses the same per-monster sum the round itself does. A special ability rolled this round can still
 * add to it, which is what makes those tags worth reading. */
export function roundDamage(combat: Pick<CombatState, "monsters" | "damageReduction">): number {
  return combat.monsters.reduce((sum, monster) => sum + strikeDamage(monster, combat), 0);
}

/** Every total a count can come to, with its probability: `1d6` is 1-6 at 1/6 each. */
export function countDistribution(count: MonsterCount): Map<number, number> {
  if (typeof count === "number") return new Map([[count, 1]]);
  let totals = new Map([[0, 1]]);
  for (let die = 0; die < count.dice; die++) {
    const next = new Map<number, number>();
    for (const [total, chance] of totals) {
      for (let face = 1; face <= count.sides; face++) {
        next.set(total + face, (next.get(total + face) ?? 0) + chance / count.sides);
      }
    }
    totals = next;
  }
  return totals;
}

/** The highest roll that gives the player away: 1, or 1-2 in a tunnel (Sewers and Caves). */
export function detectionThreshold(segType: SegmentType): number {
  return segType === "tunnel" ? 2 : 1;
}

/** Chance (0-1) that Move Silently works: one die per monster, and any die at or under the threshold
 * gives the player away. A Halfling rolls two per monster and keeps the higher, so both must fail. */
export function stealthChance(
  monsters: Pick<MonsterTemplate, "count">,
  segType: SegmentType,
  isHalfling: boolean,
): number {
  const perDie = detectionThreshold(segType) / 6;
  const spotted = isHalfling ? perDie * perDie : perDie;
  let chance = 0;
  for (const [n, probability] of countDistribution(monsters.count)) {
    chance += probability * (1 - spotted) ** n;
  }
  return chance;
}

/** "5" or "1-6": how many there might be, for a count the dice haven't settled yet. */
export function countRange(count: MonsterCount): { min: number; max: number } {
  return typeof count === "number"
    ? { min: count, max: count }
    : { min: count.dice, max: count.dice * count.sides };
}
