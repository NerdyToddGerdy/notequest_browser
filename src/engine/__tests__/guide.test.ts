import { describe, expect, it } from "vitest";
import type { DungeonState } from "../dungeonState.ts";
import { clearGuide, currentTip, loadGuide, saveGuide } from "../guide.ts";

function fakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  } as unknown as Storage;
}

/** Only the fields a tip reads. */
function run(over: Partial<DungeonState> = {}): DungeonState {
  return {
    alive: true,
    levels: [{ segments: [{ id: 1, doors: [{ dir: "E", opened: false }] }] }],
    activeLevel: 0,
    currentSegId: 1,
    combat: null,
    hp: 16,
    maxHp: 16,
    torches: 9,
    coins: 0,
    treasures: 0,
    ...over,
  } as unknown as DungeonState;
}

describe("currentTip", () => {
  it("explains doors on arrival, then stays quiet once seen", () => {
    expect(currentTip(run(), false, [])?.id).toBe("doors");
    expect(currentTip(run(), false, ["doors"])).toBeNull();
  });

  it("speaks about the monsters ahead, then the fight itself", () => {
    expect(currentTip(run(), true, [])?.id).toBe("monsters");
    const fighting = run({ combat: {} as DungeonState["combat"] });
    expect(currentTip(fighting, false, [])?.id).toBe("fight");
  });

  it("never talks about doors during a fight", () => {
    const fighting = run({ combat: {} as DungeonState["combat"], hp: 1 });
    expect(currentTip(fighting, false, ["fight"])).toBeNull();
  });

  it("puts wounds before torches, treasure and doors", () => {
    const state = run({ hp: 8, torches: 3, treasures: 1 });
    expect(currentTip(state, false, [])?.id).toBe("hurt");
    expect(currentTip(state, false, ["hurt"])?.id).toBe("torches");
    expect(currentTip(state, false, ["hurt", "torches"])?.id).toBe("treasure");
    expect(currentTip(state, false, ["hurt", "torches", "treasure"])?.id).toBe("doors");
  });

  it("mentions selling only when there's no coin for a rest", () => {
    expect(currentTip(run({ hp: 1 }), false, [])?.text).toContain("sell something");
    expect(currentTip(run({ hp: 1, coins: 1 }), false, [])?.text).not.toContain("sell something");
  });

  it("doesn't suggest retreating when a portal left no way out", () => {
    expect(currentTip(run({ hp: 1, torches: 0, noExit: true }), false, [])?.id).toBe("doors");
  });

  it("is silent before the dungeon is rolled and after death", () => {
    expect(currentTip(run({ levels: [] }), false, [])).toBeNull();
    expect(currentTip(run({ alive: false }), false, [])).toBeNull();
  });
});

describe("the guide's record", () => {
  it("round-trips, and is null until something is recorded", () => {
    const storage = fakeStorage();
    expect(loadGuide(storage)).toBeNull();
    saveGuide({ off: true, seen: ["doors"] }, storage);
    expect(loadGuide(storage)).toEqual({ off: true, seen: ["doors"] });
    clearGuide(storage);
    expect(loadGuide(storage)).toBeNull();
  });

  it("survives damaged storage", () => {
    const storage = fakeStorage();
    storage.setItem("notequest:guide", "{oops");
    expect(loadGuide(storage)).toBeNull();
    storage.setItem("notequest:guide", '{"seen":"doors"}');
    expect(loadGuide(storage)).toEqual({ off: false, seen: [] });
  });
});
