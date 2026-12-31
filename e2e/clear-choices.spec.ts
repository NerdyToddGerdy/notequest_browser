import { test, expect, type Page } from "@playwright/test";

/**
 * The choices a dungeon turns on, made with the facts in view (4.8.0, #125): what is in the room and
 * the odds of sneaking past it, what the next round costs, and whether a trap is worth a ward.
 */

const CHARACTER = {
  name: "Testerin",
  race: { roll: 7, name: "Human", hp: 12, ability: "None." },
  cls: {
    roll: 7,
    name: "Fighter",
    hpBonus: 4,
    ability: "None.",
    weapon: "Sword",
    weaponDamage: "1d6+1",
  },
  totalHp: 16,
  spells: [],
  fixedGrants: [],
  torches: 10,
  coins: 20,
};

const RESOURCES = {
  torches: 8,
  hp: 12,
  maxHp: 16,
  coins: 5,
  treasures: 0,
  keys: 0,
  heldItems: [],
  consumables: [],
  armor: [],
  weapon: null,
  spareWeapons: [],
  spellUses: {},
  monsterKills: 7,
  bossKills: 1,
  killsByName: { orc: 7 },
  killsByAbility: {},
  provisions: 20,
};

const WORLD = {
  climate: "hot",
  home: { q: 0, r: 0 },
  player: { q: 0, r: 0 },
  tiles: { "0,0": { terrain: "plain", location: "humanCity", dungeonRunId: "run-reload" } },
};

const GOBLINS = {
  name: "Goblins",
  singularName: "Goblin",
  hp: 3,
  damage: 1,
  abilities: [],
  count: 6,
};

const CLOSED_DOOR = {
  type: "corridor",
  doors: [{ dir: "E", opened: false, childId: null, leadsToLevel: null }],
};

/** Straight into a one-room run: `liveRun` is what a reload resumes. */
async function enter(
  page: Page,
  room: Record<string, unknown>,
  extra: Record<string, unknown> = {},
) {
  const segment = {
    id: 1,
    type: "room-small",
    cameFromDir: null,
    flavor: null,
    doors: [],
    isEntrance: true,
    x: 0,
    y: 0,
    w: 120,
    h: 120,
    ...room,
  };
  const dungeon = {
    dungeonTypeKey: "palace",
    dungeonName: "The Palace of the Secret Horrors",
    entranceFlavor: "A torchlit hall.",
    levels: [
      {
        depth: 1,
        segments: [segment],
        connectors: [],
        doorsRemaining: segment.doors.length,
        hasStaircase: false,
        isFinalRoomLevel: false,
        finalRoomPlaced: false,
        stairwayTarget: null,
      },
    ],
    activeLevel: 0,
    nextSegmentId: 2,
    nextLogId: 1,
    nextMonsterId: 1,
    selectedSegId: 1,
    currentSegId: 1,
    stats: { segments: 1, corridors: 0, rooms: 1, staircases: 0, doorsRemaining: 0, finalRooms: 0 },
    log: [],
    ...RESOURCES,
    combat: null,
    pendingPackItem: null,
    spareArmor: [],
    maxSpellUses: {},
    advancedClasses: [],
    hireling: null,
    animals: [],
    buildings: [],
    runDamageBonus: 0,
    milestones: {
      hasCastSpell: false,
      hasCastColdRay: false,
      hasSoldItem: false,
      hasHadArmorDestroyed: false,
      hasFoughtInArena: false,
      locksOpened: 0,
      talkedToKing: false,
      vassalCount: 0,
      clearedASewer: false,
    },
    characterName: CHARACTER.name,
    raceName: CHARACTER.race.name,
    className: CHARACTER.cls.name,
    weaponFormula: CHARACTER.cls.weaponDamage,
    alive: true,
    deathCause: null,
    ...extra,
  };
  const session = {
    character: CHARACTER,
    resources: RESOURCES,
    world: WORLD,
    dungeonHistory: [],
    activeRunId: null,
    liveRun: {
      runId: "run-reload",
      dungeon,
      forcedTypeRoll: null,
      noExit: false,
      enteredFromTown: false,
    },
  };
  await page.goto("/");
  await page.evaluate((saved) => {
    localStorage.clear();
    localStorage.setItem("notequest:session", JSON.stringify(saved));
  }, session);
  await page.reload();
}

test("a quiet arrival says what is in the room and the odds of sneaking past", async ({ page }) => {
  await enter(page, { monsters: GOBLINS });
  await expect(page.getByText("6 Goblins", { exact: true })).toBeVisible();
  await expect(page.getByText("6 of your 12 HP")).toBeVisible();
  await expect(page.getByText(/^33% to slip past/)).toBeVisible(); // (5/6)^6

  await page.getByRole("button", { name: "Attack First" }).click();
  await expect(page.getByText("Goblin 6", { exact: true })).toBeVisible();
  await expect(page.getByText("If they all strike: 6 damage.")).toBeVisible();
});

const LUCK = {
  piece: "wonderItem",
  hp: 0,
  maxHp: 0,
  itemName: "Potion of Luck",
  effect: { kind: "trapImmunity" },
};

for (const { choice, after } of [
  { choice: "Use Potion of Luck", after: { alive: true, wards: 0 } },
  { choice: "Face the trap", after: { alive: false, wards: 1 } },
]) {
  test(`a sprung trap asks about a held Potion of Luck: ${choice}`, async ({ page }) => {
    await enter(page, CLOSED_DOOR, { armor: [LUCK] });
    // Every die is a 1: the door is trapped, with the Blade Trap, whose own 1 kills.
    await page.evaluate(() => {
      Math.random = () => 0;
    });
    await page.getByRole("button", { name: /door/i }).first().click();
    const ask = page.getByRole("alertdialog", { name: "A trap!" });
    await ask.getByRole("button", { name: choice }).click();
    await expect(ask).toBeHidden();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const { liveRun } = JSON.parse(localStorage.getItem("notequest:session")!);
          const { alive, armor } = liveRun.dungeon;
          return { alive, wards: armor.length };
        }),
      )
      .toEqual(after);
  });
}

test("tips appear once each, can be turned off, and come back from Settings", async ({ page }) => {
  await enter(page, CLOSED_DOOR, { bossKills: 0 });
  const tip = page.getByRole("status", { name: "Tip" });
  await expect(tip).toContainText("Pick a door on the map");
  await tip.getByRole("button", { name: "Got it" }).click();
  await expect(tip).toBeHidden();
  await page.reload();
  await expect(page.getByText("The Palace of the Secret Horrors").first()).toBeVisible();
  await expect(tip).toBeHidden();

  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Show Tips Again" }).click();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(tip).toBeVisible();
  await tip.getByRole("button", { name: "Turn off tips" }).click();
  await expect(tip).toBeHidden();
});

test("a player who has beaten a Boss isn't taught the basics", async ({ page }) => {
  await enter(page, CLOSED_DOOR); // RESOURCES has one Boss kill
  await expect(page.getByText("One door is still shut.")).toBeVisible();
  await expect(page.getByRole("status", { name: "Tip" })).toBeHidden();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("health stays on screen through a fight, and nothing spills sideways", async ({ page }) => {
    await enter(page, { monsters: GOBLINS });
    await page.getByRole("button", { name: "Attack First" }).click();
    await page.getByText("Goblin 6", { exact: true }).scrollIntoViewIfNeeded();
    await expect(page.getByText("12 / 16 HP")).toBeInViewport();
    await page.evaluate("window.scrollTo(0, document.body.scrollHeight)");
    await expect(page.getByText("12/16 HP")).toBeInViewport();
    const spill = await page.evaluate<number>(
      "document.documentElement.scrollWidth - document.documentElement.clientWidth",
    );
    expect(spill).toBe(0);
  });

  test("the tip about monsters is on screen together with the choice", async ({ page }) => {
    await enter(page, { monsters: GOBLINS }, { bossKills: 0 });
    await expect(page.getByText("You don't have to fight.")).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: /Move Silently/ })).toBeInViewport({ ratio: 1 });
  });
});
