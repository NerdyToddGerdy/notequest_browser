import { describe, expect, it } from "vitest";
import type { CombatMonsterState } from "../dungeonState.ts";
import { monsterLabel, spawnMonsters } from "../combat.ts";
import { countDistribution, countRange, roundDamage, stealthChance } from "../threat.ts";

const monster = (over: Partial<CombatMonsterState> = {}): CombatMonsterState => ({
  id: 1,
  name: "Goblins",
  hp: 3,
  maxHp: 3,
  damage: 2,
  abilities: [],
  bonusDamage: 0,
  deathtouchPending: false,
  paralyzePending: 0,
  skipNextAttack: false,
  silencedTurns: 0,
  ...over,
});

describe("roundDamage", () => {
  it("adds up every monster still able to strike", () => {
    const monsters = [monster(), monster({ bonusDamage: 10 }), monster({ skipNextAttack: true })];
    expect(roundDamage({ monsters, damageReduction: 0 })).toBe(14);
  });

  it("leaves out silenced and fallen monsters", () => {
    const monsters = [monster({ silencedTurns: 2 }), monster({ hp: 0 }), monster()];
    expect(roundDamage({ monsters, damageReduction: 0 })).toBe(2);
  });

  it("takes Ethereal Body off each hit, never below zero", () => {
    const monsters = [monster({ damage: 3 }), monster({ damage: 1 })];
    expect(roundDamage({ monsters, damageReduction: 2 })).toBe(1);
  });
});

describe("stealthChance", () => {
  it("is 5 in 6 against one monster and drops with each one more", () => {
    expect(stealthChance({ count: 1 }, "room-small", false)).toBeCloseTo(5 / 6);
    expect(stealthChance({ count: 3 }, "room-small", false)).toBeCloseTo((5 / 6) ** 3);
  });

  it("doubles the danger in a tunnel", () => {
    expect(stealthChance({ count: 1 }, "tunnel", false)).toBeCloseTo(4 / 6);
  });

  it("gives a Halfling two dice per monster", () => {
    expect(stealthChance({ count: 1 }, "room-small", true)).toBeCloseTo(35 / 36);
  });

  it("averages over a count the dice haven't settled", () => {
    const expected = [1, 2, 3, 4, 5, 6].reduce((sum, n) => sum + (5 / 6) ** n / 6, 0);
    expect(stealthChance({ count: { dice: 1, sides: 6 } }, "room-small", false)).toBeCloseTo(
      expected,
    );
  });
});

describe("monster counts", () => {
  it("gives every total its chance, and they add up to one", () => {
    const totals = countDistribution({ dice: 2, sides: 6 });
    expect(totals.get(7)).toBeCloseTo(6 / 36);
    expect([...totals.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it("gives the range", () => {
    expect(countRange(1)).toEqual({ min: 1, max: 1 });
    expect(countRange({ dice: 2, sides: 6 })).toEqual({ min: 2, max: 12 });
  });
});

describe("monsterLabel", () => {
  it("names one creature in the singular and leaves the rules' name alone", () => {
    const goblins = spawnMonsters(
      {
        name: "Goblins",
        singularName: "Goblin",
        hp: 3,
        damage: 1,
        abilities: [],
        count: 3,
      },
      () => 1,
    );
    expect(goblins.map((g) => g.name)).toEqual(["Goblins", "Goblins", "Goblins"]);
    expect(goblins.map(monsterLabel)).toEqual(["Goblin", "Goblin", "Goblin"]);
  });

  it("falls back to the name for a fight saved before labels existed", () => {
    expect(monsterLabel(monster())).toBe("Goblins");
  });
});
