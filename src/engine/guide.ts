import type { DungeonState } from "./dungeonState.ts";

/**
 * The first-dungeon guide: one short tip the first time each big choice comes up. It explains rules
 * the game already has and changes none of them.
 *
 * Its own storage key rather than a `SessionState` field, because it belongs to the player and not
 * the character: a new adventurer after a death shouldn't be taught doors again.
 */
export type TipId = "doors" | "monsters" | "fight" | "hurt" | "torches" | "treasure";

export interface GuideRecord {
  off: boolean;
  seen: TipId[];
}

const STORAGE_KEY = "notequest:guide";

/** Null when nothing was ever recorded, which is what tells a new player from one who chose. */
export function loadGuide(storage: Storage = globalThis.localStorage): GuideRecord | null {
  try {
    const parsed = JSON.parse(
      storage.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<GuideRecord> | null;
    if (!parsed || typeof parsed !== "object") return null;
    return { off: parsed.off === true, seen: Array.isArray(parsed.seen) ? parsed.seen : [] };
  } catch {
    return null;
  }
}

export function saveGuide(record: GuideRecord, storage: Storage = globalThis.localStorage): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Storage unavailable -- the tips just come back next time.
  }
}

export function clearGuide(storage: Storage = globalThis.localStorage): void {
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable -- nothing was there to clear either way.
  }
}

export interface Tip {
  id: TipId;
  title: string;
  text: string;
}

const LOW_TORCHES = 3;

/** The tip for what the player is facing right now, or null. The most pressing comes first, and one
 * already seen gives way to the next that applies. `facingMonsters` is the choice before a fight. */
export function currentTip(
  state: DungeonState,
  facingMonsters: boolean,
  seen: readonly TipId[],
): Tip | null {
  if (!state.alive || state.levels.length === 0) return null;
  const tips: Tip[] = [];

  if (state.combat) {
    tips.push({
      id: "fight",
      title: "Finish one off",
      text: "After each of your attacks, every monster still standing strikes back. One dead beats two wounded. Most fights can't be left once they start.",
    });
  } else if (facingMonsters) {
    tips.push({
      id: "monsters",
      title: "You don't have to fight",
      text: "Slip past and the monsters stay unaware: you can open the doors beyond, as long as you make no noise. Compare what a round could cost with the HP you have.",
    });
  } else {
    // Nothing to retreat to when a portal left no way out, so neither tip would be any use.
    if (!state.noExit && state.hp <= state.maxHp / 2) {
      tips.push({
        id: "hurt",
        title: "You're badly hurt",
        text: `Wounds don't heal by themselves down here. Retreat to Town and rest: it costs 1 coin and restores all your HP. ${
          state.coins > 0 ? "" : "With no coins, sell something you've found first. "
        }Monsters may move back in while you're gone.`,
      });
    }
    if (!state.noExit && state.torches <= LOW_TORCHES) {
      tips.push({
        id: "torches",
        title: "Your torches are running low",
        text: "If you need a torch and have none, the darkness takes you for good. Town sells them for 1 coin each. You also need one to come back in.",
      });
    }
    if (state.treasures > 0) {
      tips.push({
        id: "treasure",
        title: "Open your treasure",
        text: "A treasure might be a weapon, armor, a potion, or something to sell in town. Coins pay for rest and torches.",
      });
    }
    const here = state.levels[state.activeLevel]?.segments.find((s) => s.id === state.currentSegId);
    if (here?.doors.some((door) => !door.opened)) {
      tips.push({
        id: "doors",
        title: "Pick a door on the map",
        text: "It may be open, locked or trapped. Picking a lock costs a torch but stays quiet. Breaking the door is free, but whatever is inside hears you and strikes first.",
      });
    }
  }
  return tips.find((tip) => !seen.includes(tip.id)) ?? null;
}
