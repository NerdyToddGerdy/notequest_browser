import { isHiddenChestResult } from "../data/dungeonTypes.ts";
import type { DungeonTypeKey, SegmentType } from "../data/dungeonTypes.ts";
import { KILLER_OCTOPUS, MAGMA_MONSTER } from "../data/dungeonTables.ts";
import type {
  ArmorPieceKind,
  ItemEffect,
  MonsterAbility,
  MonsterTemplate,
  RewardEffect,
  RoomContentEntry,
} from "../data/dungeonTables.ts";
import type { BuildingKind, SpellTableKey } from "../data/types.ts";
import { createInitialMilestones, type AdvancedClassMilestones } from "./town.ts";
// Value import, but `hands.ts` imports only *types* back from here, so this adds no runtime cycle.
import { benchUnusableWeapon } from "./hands.ts";

export type Direction = "N" | "E" | "S" | "W";

export interface DoorState {
  dir: Direction;
  opened: boolean;
  childId: number | null;
  leadsToLevel: number | null;
  /** Issue #96: this door was broken open rather than picked/unlocked, so it no longer separates the
   * two segments -- "whenever you have a broken door in a segment, there is communication between
   * the segments." Read by `alertThroughBrokenDoors()` to carry an alarm one hop outward. Optional
   * and defaulted at the read site, per the back-compat convention, so an older persisted
   * `dungeonHistory` blob still loads (its doors simply count as intact). */
  broken?: boolean;
  /** Sewers (issue #30): "Floodgate: works like normal doors but cannot be destroyed, has no traps,
   * and will always be locked." So `RESOLVE_DOOR_LOCK` forces the locked outcome regardless of the
   * roll, never fires a trap, and the Break Door choice isn't offered. */
  floodgate?: boolean;
  /** Sewers (issue #30): this tunnel's forward continuation, as opposed to a side door. Decides
   * which of the two tunnel columns `rollSegment()` reads -- following a tunnel yields more tunnel,
   * opening off it yields rooms. */
  continuesTunnel?: boolean;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export interface SegmentState extends Box {
  id: number;
  type: SegmentType;
  cameFromDir: Direction | null;
  flavor: string | null;
  doors: DoorState[];
  /** True only for the single segment created by ROLL_DUNGEON -- see classifyDoorOpen. */
  isEntrance: boolean;
  roomContent?: RoomContentEntry;
  monsters?: MonsterTemplate;
  monstersDefeated?: boolean;
  /** Move Silently succeeded: the monsters here are undefeated but never noticed the character, so
   * this segment no longer blocks further actions -- until a noisy action (breaking a door, a fired
   * trap) inside it wakes them, which clears this flag and starts combat with them attacking first. */
  sneakedPast?: boolean;
  /** Issue #96: this segment's monsters have been alerted from a distance -- noise carried to them
   * through a broken door while the player was somewhere else. Only one `CombatState` exists at a
   * time, so they can't attack now; instead `startCombat` reads this as `wasNoisy` when the player
   * finally walks in, so they get the first strike. Cleared when the fight actually starts.
   * Optional/back-compat like every other later addition here. */
  alerted?: boolean;
  /** Set on empty rooms when RETURN_TO_DUNGEON/RESUME_DUNGEON restores a persisted map -- per the
   * rulebook, resting in town (or a new character taking over) means fresh monsters may have moved
   * into any room that's currently empty, re-rolled the next time the player actually looks at it
   * (SELECT_SEGMENT), not eagerly for the whole map at once -- this app has only one combat slot,
   * so eagerly rolling every empty room could produce several "occupied" rooms with no way to fight
   * more than one at a time. */
  needsMonsterReroll?: boolean;
  secretPassageSearched?: boolean;
  secretPassageResult?: string | null;
  trapResult?: string | null;
  /** Underwater/Volcanic Cave (issue #138): "If you defeat him you find a Chest." Set when this
   * segment's guardian falls, and read alongside `roomContent.hasChest` everywhere a chest is
   * offered -- a third way to have one, after a Room Content row and a Secret Passage roll. */
  guardianChest?: boolean;
  chestOpened?: boolean;
  chestResult?: string | null;
  /** "His backpack and clothes on the floor" -- coins/Treasures/Keys left by a character who died here. */
  remains?: FallenAdventurer | null;
}

export interface FallenAdventurer {
  names: string[];
  coins: number;
  treasures: number;
  keys: number;
  heldItems: HeldItem[];
  armor: ArmorPiece[];
  weapon: EquippedWeapon | null;
  /** Unwielded weapons the fallen character was carrying -- see DungeonState.spareWeapons. */
  weapons: EquippedWeapon[];
  /** Benched armor the fallen character was carrying -- see DungeonState.spareArmor. */
  spareArmor: ArmorPiece[];
  /** Undrunk potions (issue #110) -- optional, so remains left before the field existed still load. */
  consumables?: Consumable[];
}

/** A worn armor piece -- either one of the 5 named pieces (rolled on the Armor table) or a
 * `"wonderItem"` (a bespoke Wonder that's itself a protective item, e.g. "Jester Hat (2 HP)"). */
export interface ArmorPiece {
  piece: ArmorPieceKind;
  hp: number;
  maxHp: number;
  /** The specific item's name (e.g. "Centurion's [Armor]"), if this came from a named Magic Item
   * or Wonder -- shown in the Equipment UI in place of the generic ArmorPieceKind label. */
  itemName?: string;
  /** The named item's standing ability (e.g. Leprechaun's Armor's doubleChestCoins), if any --
   * checked by whichever system it affects (combat, chests, traps) for as long as it's equipped. */
  effect?: ItemEffect;
}

/** A weapon found in a dungeon, overriding the character's class weapon while carried. */
export interface EquippedWeapon {
  name: string;
  formula: string;
  twoHanded?: boolean;
  /** From a Magic Item's bonus (e.g. "[Weapon] of Destruction: Deals +2 damage"), if any. */
  bonusEffect?: ItemEffect;
}

export interface ConnectorState {
  x: number;
  y: number;
  w: number;
  h: number;
  horiz: boolean;
}

export interface LevelState {
  depth: number;
  segments: SegmentState[];
  connectors: ConnectorState[];
  doorsRemaining: number;
  hasStaircase: boolean;
  isFinalRoomLevel: boolean;
  finalRoomPlaced: boolean;
  stairwayTarget: number | null;
}

export interface DungeonStats {
  segments: number;
  corridors: number;
  rooms: number;
  staircases: number;
  doorsRemaining: number;
  finalRooms: number;
}

export interface LogEntryState {
  id: number;
  message: string;
  variant: "normal" | "descend";
}

export interface CombatMonsterState {
  id: number;
  /** The table's own name -- plural for a group ("Goblins"). Rules match against this one. */
  name: string;
  /** What to call this *one* creature on screen ("Goblin"), when the table prints a plural. Optional
   * so a fight saved before it existed still loads -- read it through `monsterLabel()`. */
  label?: string;
  hp: number;
  maxHp: number;
  damage: number;
  abilities: MonsterAbility[];
  /** Bonus damage queued onto this monster's next attack by Firebreath or Sorcery. */
  bonusDamage: number;
  /** Deathtouch: this monster's next attack kills the player outright. */
  deathtouchPending: boolean;
  /** Paralyze: this monster's next attack freezes the player for this many turns (0 = none queued). */
  paralyzePending: number;
  /** Cold Ray: this monster is frozen and skips its next counter-attack entirely. */
  skipNextAttack: boolean;
  /** Vimes/Paralyze (New Spells, issue #61): this monster skips its attack for this many more
   * rounds (0 = none active) -- a multi-turn version of `skipNextAttack` above, decremented once
   * per round in `applyMonsterTurn()` rather than cleared after a single skip. */
  silencedTurns: number;
}

export interface CombatState {
  segId: number;
  monsters: CombatMonsterState[];
  /** Turns the player must skip from a Paralyze effect (each PLAYER_ATTACK dispatch resolves one full round). */
  paralyzedTurns: number;
  /** How many defeated monsters still owe a Loot roll, resolved when the fight ends in victory. */
  pendingLootRolls: number;
  /** True for the Final Room's Dungeon Boss fight -- victory grants 2d6 Treasures instead of normal Loot. */
  isBoss: boolean;
  outcome: "ongoing" | "victory" | "defeat";
  /** Set instead of applying a monster counter-attack's damage immediately, whenever the player has
   * at least one usable (hp > 0) armor piece -- "reduce this value from your HP (or armor's HP...
   * your call)" per the rulebook. Cleared by RESOLVE_DAMAGE, which applies it to whichever pool the
   * player chose. Null (not 0) when there's nothing pending, so a real 0-damage hit can't be confused
   * with "no hit happened." */
  pendingDamage: number | null;
  /** From a Wonder's `combatDamageBonus` effect (e.g. Potion of Fury: "+2 until the end of the
   * fight") -- added to the player's weapon damage roll each round of *this* fight, then discarded
   * when combat ends (not persisted onto the character outside combat). */
  playerDamageBonus: number;
  /** Slimemen only: bumped by `handleMonsterDefeat` for every monster actually removed (killed, not
   * revived) this fight -- each one is a "body" ENGULF_BODY can consume for a full heal. Also
   * doubles as the generic "monsters killed this fight" count Absorb Soul/Fire of the Dead need
   * (New Spells, issue #61) -- same underlying signal, reused rather than tracked twice. */
  engulfableBodies: number;
  /** Ethereal Body (New Spells, issue #61): "all damage you take is reduced by 1 point," for the
   * rest of this fight -- applied per monster hit (before poison/absorbable are split out), not
   * once per round, floored at 0. */
  damageReduction: number;
  /** Magic Shield (New Spells, issue #61): "it can absorb 4 damage points. Can cast more than one" --
   * each cast pushes a new independently-depleting pool; absorbable damage drains the oldest
   * (first) shield before spilling to the next, then to the normal armor-or-HP choice. Poison still
   * bypasses shields entirely, the same "cannot be absorbed by armor or other means" rule armor
   * itself is already subject to. */
  shields: number[];
  /** Absorb Soul (New Spells, issue #61): "after a fight, recover 5 HP for each monster killed" --
   * set when cast, consumed (and cleared) by `finishIfVictorious()` alongside `engulfableBodies`. */
  absorbSoulActive: boolean;
  /** Fire of the Dead (New Spells, issue #61): "after a fight, you get 2 torches for every monster
   * killed" -- same shape as `absorbSoulActive` above, the other deferred-to-victory Death spell. */
  fireOfTheDeadActive: boolean;
  /** Issue #84: the employed Hireling's live combat HP, seeded from `HirelingDef.hp` the moment
   * combat starts -- `null` if no Hireling is employed. A copy, not a reference into `DungeonState.hireling`
   * (that field stays just the bare name) -- combat is the only place a Hireling's HP is tracked at
   * all, since it's purely cosmetic everywhere else. */
  hireling: { name: string; hp: number; maxHp: number } | null;
  /** Issue #84: HIRELING_ATTACK is a free action that doesn't end the round (unlike every other
   * combat action), capped at once per round by this flag -- set when used, reset back to `false`
   * at the top of `applyMonsterTurn()`, the one chokepoint every round-ending action already calls. */
  hirelingAttackedThisRound: boolean;
  /** Underwater/Volcanic Cave (issue #138): this fight is against the type's guardian, so victory
   * leaves a Chest behind. Captured at combat start -- by the time `finishIfVictorious()` runs,
   * `monsters` is empty and there is nothing left to identify. Optional for back-compat, like every
   * later addition to this type. */
  guardianChest?: boolean;
  /** Mine (issue #138): the ore cart has already been ridden through this fight. One run down the
   * track per encounter -- "stop the cart if the monster hasn't died" is what makes it a single
   * charge rather than a repeatable attack. */
  cartUsed?: boolean;
  /** Whether the player has taken a weapon attack yet in this fight (Assassin, issue #103): "Deals 3
   * times damage on your first attack." Read as the first hit *of the fight* rather than the first
   * against each monster -- confirmed with the user, and the plainer reading of "your first attack"
   * (an opening strike, not an opener against everything in the room). Optional so an in-flight
   * persisted fight from before this existed simply reads as false. */
  playerHasAttacked?: boolean;
  /** Snake (Animals, issue #26/#29/#67): ANIMAL_ATTACK's own once-per-round cap, same shape as
   * `hirelingAttackedThisRound` -- unlike a Hireling, no HP/absorption slot exists for the animal
   * itself (the rulebook never describes an Animal being harmed or dying in combat, so this is a
   * pure bonus attack rather than a second combatant that can be lost). Reset alongside
   * `hirelingAttackedThisRound` at the top of `applyMonsterTurn()`. */
  animalAttackedThisRound: boolean;
}

/** A "worth N Coins in the town" item found by opening a Treasure -- held until there's a town to sell it in. */
/** A potion held for later rather than drunk where it was found (issue #110).
 *
 * Every one of these effects is worth nothing at the wrong moment -- a Health Potion at full HP, a
 * Potion of Fury outside a fight, a Potion of Luminescence at 10 torches -- and firing them on
 * discovery took the one interesting decision (*when*) away from the player, who described it as
 * drinking every potion they found "like a potion fiend."
 *
 * The rulebook supports carrying them rather than being silent on it: a 10-item backpack (rules 200),
 * the Laboratory's "Leather breastplate (6 HP; Load up to 3 potions)" (2305), and both the Dream
 * Potion's and the Verdosa Potion's "if you drink it" phrasing (1249, 951). `effect` reuses
 * `ItemEffect`/`RewardEffect`'s existing vocabulary -- nothing new is invented to describe them. */
export interface Consumable {
  name: string;
  /** The reward row's own text, so the Pack can describe what drinking it will do. */
  text: string;
  effect: ConsumableEffect;
}

/** The subset of the two reward vocabularies that can be held. Deliberately a union of the existing
 * types rather than a third one -- a potion does exactly what it did before, just later. */
export type ConsumableEffect =
  | Extract<RewardEffect, { kind: "healAll" | "restoreAllSpells" | "restoreRandomSpellUse" }>
  | Extract<RewardEffect, { kind: "grantTorchesRoll" }>
  | Extract<ItemEffect, { kind: "healAmount" | "grantsTorches" | "combatDamageBonus" }>;

/** Which reward-column outcomes become a held potion instead of firing immediately (issue #110). */
export function isHoldableRewardEffect(
  effect: RewardEffect,
): effect is Extract<
  RewardEffect,
  { kind: "healAll" | "restoreAllSpells" | "restoreRandomSpellUse" | "grantTorchesRoll" }
> {
  return (
    effect.kind === "healAll" ||
    effect.kind === "restoreAllSpells" ||
    effect.kind === "restoreRandomSpellUse" ||
    effect.kind === "grantTorchesRoll"
  );
}

/** The Wonders-column equivalent. `combatDamageBonus` is the clearest case in the whole set: it was
 * explicitly *discarded* outside a fight before this existed. */
export function isHoldableItemEffect(
  effect: ItemEffect,
): effect is Extract<ItemEffect, { kind: "healAmount" | "grantsTorches" | "combatDamageBonus" }> {
  return (
    effect.kind === "healAmount" ||
    effect.kind === "grantsTorches" ||
    effect.kind === "combatDamageBonus"
  );
}

/** Only some potions mean anything with no fight underway -- Potion of Fury is the one that doesn't.
 * Used to disable (never hide) its button, matching the always-visible-but-disabled convention. */
export function isUsableOutOfCombat(effect: ConsumableEffect): boolean {
  return effect.kind !== "combatDamageBonus";
}

export interface HeldItem {
  name: string;
  worth: number;
}

/** A building (Buildings, issue #27) a character owns, tied to the hex it was built on --
 * `hexKey` rather than a full `HexCoord` since that's how `WorldState.tiles`/`politicalStatus` are
 * already keyed, and the Vassal-range check needs to parse it back via `parseHexKey()` regardless. */
export interface OwnedBuilding {
  hexKey: string;
  kind: BuildingKind;
}

export interface DungeonState {
  dungeonTypeKey: DungeonTypeKey | null;
  dungeonName: string | null;
  entranceFlavor: string | null;
  levels: LevelState[];
  activeLevel: number;
  nextSegmentId: number;
  nextLogId: number;
  nextMonsterId: number;
  selectedSegId: number | null;
  /** The segment the player physically occupies right now -- distinct from `selectedSegId`
   * (what's shown in the RoomInspector), though the two are always kept in lockstep by
   * SELECT_SEGMENT (see CLAUDE.md's Positional movement section): selecting a segment other than
   * the current one only succeeds if it's reachable, and doing so moves you there. */
  currentSegId: number | null;
  stats: DungeonStats;
  log: LogEntryState[];
  torches: number;
  hp: number;
  maxHp: number;
  coins: number;
  /** From Loot rolls and Chests -- currently just a counter, no economy or town to spend them in yet. */
  treasures: number;
  /** From Loot rolls -- currently just a counter; doesn't yet let you skip a door's lock roll. */
  keys: number;
  /** Coin-valued items found by opening Treasures, held until there's a town to sell them in.
   * Capped at `MAX_HELD_ITEMS` (issue #82, `town.ts`) -- an item that would exceed it becomes
   * `pendingPackItem` instead of pushing directly. */
  heldItems: HeldItem[];
  /** An item trying to come in while `heldItems` is already at `MAX_HELD_ITEMS` (issue #82) --
   * blocks every other action (see `isActionBlocked()`) until resolved via RESOLVE_PACK_SWAP,
   * either discarding an existing item to make room or declining the new one for good. */
  pendingPackItem: HeldItem | null;
  /** Worn armor pieces -- at most one of each *real* `ArmorPieceKind` (`bracelets`/`boots`/
   * `shoulderpads`/`helm`/`breastplate`, per the rulebook's "can't use more than one identical
   * piece") is ever equipped at once; `ring`/`wonderItem` are exempt (see `spareArmor`'s own doc
   * comment). Each piece is an independent HP pool the player may choose to absorb damage with. */
  armor: ArmorPiece[];
  /** An acquired weapon overriding the character's class weapon; null falls back to it. */
  weapon: EquippedWeapon | null;
  /** Found weapons not currently wielded -- every weapon-grant site pushes here rather than
   * overwriting `weapon` directly, so finding a new one never silently discards whatever was
   * equipped. WIELD_WEAPON swaps a chosen entry here with whatever's currently equipped. */
  spareWeapons: EquippedWeapon[];
  /** Found armor pieces benched because their slot was already occupied (issue #82) -- `ring` (a
   * documented 0-HP dud, not one of the rulebook's "5 pieces") and `wonderItem` (an unlimited
   * trinket collection) are exempt from slot-uniqueness entirely and always go straight to `armor`
   * instead. WIELD_ARMOR swaps a chosen entry here into its slot, displacing whatever's already
   * there (if anything) back here -- see `addArmorPiece()` in `dungeonRun/inventory.ts`. */
  spareArmor: ArmorPiece[];
  combat: CombatState | null;
  /** Ordinary monsters and Bosses defeated this run -- character-specific, like torches/hp, not
   * map/exploration state, so a new adventurer via RESUME_DUNGEON starts back at 0 even though
   * they're exploring the same map (see CLAUDE.md's Resuming section). Shown on the Graveyard. */
  monsterKills: number;
  bossKills: number;
  /** Per-monster-name and per-ability kill tallies, alongside the above any/Boss split -- keyed by
   * the defeated monster's own lowercased `name` (or ability), the same "no formal taxonomy, just
   * match the string" precedent Armor & Weapons' tag-matching already established. Powers Advanced
   * Class kill-count requirements (#23) like Ruthless's "10 Imps" or Ghostbuster's "10 intangible
   * beings" -- neither is answerable from monsterKills/bossKills alone. A monster with multiple
   * abilities increments each one; not mutually exclusive with killsByName. */
  killsByName: Record<string, number>;
  killsByAbility: Partial<Record<MonsterAbility, number>>;
  /** The active character's name -- used only to label remains left behind if they die. */
  characterName: string;
  /** The active character's race/class names (e.g. "Dwarf", "Grave Digger") -- matched by exact
   * string against `RaceDef.name`/`ClassDef.name`, the same "no formal taxonomy" pattern the
   * Armor & Weapons system already uses for monster-tag matching. Drives every race/class ability
   * that needs reducer-level logic (see CLAUDE.md's "Race and class abilities" section); abilities
   * resolvable entirely in a UI component instead read `character.race`/`character.cls` directly. */
  raceName: string;
  className: string;
  /** Advanced Classes (issue #23) acquired so far, by name -- mirrors `AdventurerResources` of the
   * same name. Only Goblinator's damage-reduction-per-Explosion and Gravedigger's +2-vs-Undead
   * currently need it mid-dungeon (see `dungeonRun/combat.ts`'s `attackBonus()` and the Explosive branch in `dungeonReducer.ts`);
   * every other acquired class's effect is already baked into `hp`/`maxHp`/`spellUses` at the
   * moment it's purchased in Town, same as the character's race/class abilities above. */
  advancedClasses: string[];
  /** Hirelings (issue #25) -- the current dungeon trip's Hireling, by name, or `null`. Unlike
   * `advancedClasses`, this deliberately does NOT default to `[]`/persist the same way -- it
   * expires per trip (see CLAUDE.md's Hirelings note): `RESUME_DUNGEON` never carries it (a new
   * character doesn't inherit a dead one's Hireling), `RETURN_TO_DUNGEON` carries it over exactly
   * (same trip, paused in Town), and App.tsx's `handleReturnToTown` clears it once the trip is
   * actually beaten. Burglar/Minstrel/Dwarf Soldier's abilities check this field directly (a passive
   * check, not a one-time grant) -- see `attackBonus()`/`RESOLVE_DOOR_LOCK`/`RoomInspector.tsx`. */
  hireling: string | null;
  /** The employed Hireling's *current* HP, persisted across fights within a trip (issue #114).
   *
   * Before this existed, `startCombat()` reseeded the fighting copy from `HIRELING_BY_NAME`'s static
   * `hp` every encounter, so one hire bought unlimited damage absorption: absorb until the Hireling
   * is nearly dead, take the last hit yourself, and it's back at full next fight. Optional and
   * defaulted at the read site (`?? def.hp`) per the usual back-compat convention -- an old save, or
   * a Hireling hired before this field existed, simply starts at full HP once. Cleared to `null`
   * alongside `hireling` itself whenever the Hireling is lost. */
  hirelingHp?: number | null;
  /** Flavor-only finds, tallied by name (issues #109/#115) -- Goblin Whistles, Lamps, Salamander
   * Potions, extra arms. These grant nothing mechanically, which is exactly why they need somewhere
   * to land: before this they were announced in the log and then dropped entirely. Same
   * `Record<name, count>` shape and lifecycle as `killsByName`, and permanent per character. */
  curiosities?: Record<string, number>;
  /** Potions held for later (issue #110). Shares the 10-item Pack cap with `heldItems`, so Cargo
   * Ogre's 40 and Monkey's +1 keep applying and `pendingPackItem`'s swap flow covers overflow for
   * free. Permanent per character, like `heldItems` -- `RESUME_DUNGEON` leaves them as remains. */
  consumables?: Consumable[];
  /** Animals (issue #26) -- trained/bought companions carried on this run, by name, mirroring
   * `AdventurerResources.animals`. Threaded like `advancedClasses` (permanent -- `RESUME_DUNGEON`
   * resets to `[]`, `RETURN_TO_DUNGEON` carries it over exactly), not like `hireling` (which
   * expires per trip). Only needed here for Dog's reducer-side Move Silently block. */
  animals: string[];
  /** Issue #70's Advanced Class achievement flags/counters -- mirrors `AdventurerResources` of the
   * same name, but only the subset the reducer itself mutates mid-dungeon (hasCastSpell,
   * hasCastColdRay, hasHadArmorDestroyed, locksOpened) is ever actually written here; hasSoldItem/
   * hasFoughtInArena only ever change in Town/World and just ride along unchanged. */
  milestones: AdvancedClassMilestones;
  /** Buildings (issue #27) owned so far, mirroring `AdventurerResources.buildings` -- threaded
   * like `advancedClasses`/`animals` (permanent -- `RESUME_DUNGEON` resets to `[]`, a new character
   * doesn't inherit a dead one's real estate; `RETURN_TO_DUNGEON` carries it over exactly). Only
   * needed here for `finishIfVictorious()`'s Boss-kill tax credit. */
  buildings: OwnedBuilding[];
  /** Ziggurat's "Effect of the Forgotten Gods" (issue #30): "+1 damage on all attacks" for this
   * *entire* run (not just one fight, unlike `CombatState.playerDamageBonus`) -- consumed from
   * `AdventurerResources.nextDungeonDamageBonus` the moment a genuinely fresh dungeon is entered
   * (mirroring `hireling`'s own per-trip consumption), added into every `attackBonus()` call for
   * the rest of this run. Not reset by `RETURN_TO_DUNGEON` (same trip); `RESUME_DUNGEON` doesn't
   * carry it either, same as every other character-specific field. */
  runDamageBonus: number;
  /** Portals (issue #21), the 3d6 roll of 7: "You appeared at the beginning of a new Dungeon but no
   * door to exit. In the Boss's room there will be a Portal." True only for a run a portal dropped
   * the character into -- there is no way back to the World until the Boss falls, at which point the
   * Boss's room offers a Portal out instead of the usual "Return to Town."
   *
   * Deliberately *not* a hex-tied run: nothing stamps a `dungeonRunId` for it, so it never appears
   * on the map and can't be resumed by traveling. That means dying here strands the run in
   * `dungeonHistory` unreachable, which is the honest reading of "no door to exit."
   *
   * Optional-with-default at every read site (`?? false`) so an older persisted run still loads. */
  noExit?: boolean;
  /** Laboratory's mutations (issue #30), mirrored from `AdventurerResources` because all three of the
   * mechanically-real ones are read *inside* a dungeon: poison immunity in `applyMonsterTurn()`, the
   * horn attack in `PLAYER_ATTACK`, and the armour restrictions at every armour-granting site.
   * Optional and read via `?? []` so no existing construction site had to change. */
  mutations?: string[];
  /** How many times the zombie mutation has already revived this character (issue #30) -- mirrored
   * from `AdventurerResources` so the halving keeps compounding across a dungeon run, and carried
   * back out by `handleReturnToTown`. */
  zombieRevivals?: number;
  /** "Your Hands" (issue #100): an arm lost to a Blade Trap's roll-of-2, previously flavor-only for
   * want of a hand economy. Permanent and mirrored from `AdventurerResources` -- it outlives the run
   * it happened in. See `src/engine/hands.ts`. */
  armLost?: boolean;
  /** "Your Hands" (issue #100): a Light globe is currently doing the torch's job, freeing the hand
   * that would hold it. Run-scoped and short-lived -- `spendTorches()` clears it the next time a
   * torch is actually spent, since the globe is "worth a torch" and is used up like one. */
  lightActive?: boolean;
  /** Sewers (issue #30): the metal ladder out has been climbed. Sewers has no Final Room or Boss, so
   * this is what *finishes* a run there -- `isDungeonBeaten()` accepts it in place of a cleared
   * Final Room, which in turn drives the map's cleared badge, the dungeon gate copy, and
   * `DungeonsList`'s status. Optional/back-compat like every other later addition. */
  exitUsed?: boolean;
  /** The active character's weapon damage formula (e.g. "1d6+1"), rolled on each PLAYER_ATTACK. */
  weaponFormula: string;
  /** Remaining uses per spell, keyed by `character.ts`'s `spellKey(table, roll)` composite (not a
   * bare roll number -- see `SpellTableKey`'s own doc comment, issue #24). Depleted uses are gone
   * until Rest. */
  spellUses: Record<string, number>;
  /** Per-spell ceiling `spellUses` is restored to by Rest -- mirrors `AdventurerResources` of the
   * same name (issue #75). Bumped here (not just in Town) by the two `OPEN_TREASURE` reward sites
   * that grant spell uses mid-dungeon (a room's automatic `magicScrolls` reward, and the Magic
   * Scroll treasure's `randomSpell` roll). */
  maxSpellUses: Record<string, number>;
  /** false once the character has died; deathCause distinguishes the Darkness from a lost fight. */
  alive: boolean;
  deathCause: "darkness" | "combat" | null;
}

/** A dungeon a character has explored, whether they died, retreated, or beat it -- unbeaten ones
 * are resumable by a later character; beaten ones are kept only as a historical record (Town's
 * dungeon list, styled like the Graveyard) since `isDungeonBeaten()` marks them done. */
export interface PendingDungeon {
  id: string;
  dungeon: DungeonState;
  /** The most recent character to explore it, for display flavor only. */
  lastCharacterName: string;
}

/** True once the Final Room's Boss has been defeated -- the dungeon is complete, nothing left to
 * resume. Scans every segment of every level for a defeated Final Room, rather than gating on
 * `lvl.isFinalRoomLevel` or assuming the Final Room sits at `segments[0]` -- `seg.type === "final"`
 * is unambiguous on its own (it's only ever created for the Boss's own room, in exactly two places
 * in `dungeonReducer.ts`, both already commented "doubles as isBoss with no separate field to
 * track"), so no other flag is needed to confirm it. This deliberately doesn't depend on
 * `isFinalRoomLevel` at all: a `dead-end-final` victory used to read as unfinished because that
 * flag went unset AND the Final Room landed at a non-zero segment index -- fixing just the flag
 * would only help *future* dungeons, since an already-persisted save's `isFinalRoomLevel` is
 * already baked in as `false` and can't retroactively fix itself. Scanning every segment's own
 * `type`/`monstersDefeated` instead works immediately for saves from before this fix too, since
 * `monstersDefeated` was always being set correctly. */
/** A run is finished either by clearing the Final Room's Boss, or -- for Sewers (issue #30), which
 * the rulebook gives neither -- by climbing the metal ladder back to the surface. Both are checked
 * here rather than at the ~8 call sites, so the map badge, the gate copy, `DungeonsList`, Miner's
 * `survivedRunIds` and the Hireling's per-trip expiry all agree without any of them knowing why. */
/** The guardian a Cave variant's Special Rule promises a Chest for (issue #138). Matched by name,
 * the codebase's usual no-taxonomy convention -- these two monsters exist nowhere else, so a name
 * is as precise as a tag would be and needs no new field on `MonsterTemplate`. */
export function guardianOf(dungeonKey: DungeonTypeKey | null | undefined): string | null {
  if (dungeonKey === "underwaterCave") return KILLER_OCTOPUS.name;
  if (dungeonKey === "volcanicCave") return MAGMA_MONSTER.name;
  return null;
}

/** Whether a chest is available in this segment, from any of its three sources: a Room Content row,
 * a Secret Passage roll, or a slain Cave guardian (issue #138). Shared by the reducer's `ROLL_CHEST`
 * guard and `RoomInspector`'s button so the two can't drift -- reducer decides, UI mirrors. */
export function segmentHasChest(seg: SegmentState): boolean {
  return (
    !!seg.roomContent?.hasChest ||
    !!seg.guardianChest ||
    isHiddenChestResult(seg.secretPassageResult)
  );
}

export function isDungeonBeaten(state: DungeonState): boolean {
  if (state.exitUsed) return true;
  return state.levels.some((lvl) =>
    lvl.segments.some((seg) => seg.type === "final" && seg.monstersDefeated === true),
  );
}

/** True while any segment still holds a fallen adventurer's coins/Treasures/Keys/items --
 * `leaveRemains()` sets this at every death site, `COLLECT_REMAINS` clears it back to null, so
 * this is a simple always-accurate scan rather than a separately-tracked flag. */
export function hasUnlootedRemains(state: DungeonState): boolean {
  return state.levels.some((lvl) => lvl.segments.some((seg) => seg.remains != null));
}

/** How many fallen adventurers' bodies -- across every segment, every level -- never got
 * recovered. `SegmentState.remains.names` already accumulates every death's name if more than one
 * character fell in the same room (see `leaveRemains()`), so this sums list lengths rather than
 * counting segments. */
export function countUnlootedRemains(state: DungeonState): number {
  let count = 0;
  for (const lvl of state.levels) {
    for (const seg of lvl.segments) {
      if (seg.remains) count += seg.remains.names.length;
    }
  }
  return count;
}

/** Issue #80: unfinished dungeons before cleared ones -- a plain stable sort (JS's `Array.sort()`
 * has been stability-guaranteed since ES2019), so whatever order `dungeons` already arrives in is
 * preserved within each of the two groups. `WorldScreen.tsx` uses this to layer its own
 * closest-to-farthest ordering on top, by pre-sorting `dungeons` by distance before calling this --
 * the two compose correctly precisely because this sort is stable. `CharacterCreationScreen`,
 * which has no `WorldState`/player position to measure distance from, calls this directly on the
 * raw, unsorted history instead, falling back to whatever order that arrived in within each group. */
export function sortDungeonsForDisplay(dungeons: PendingDungeon[]): PendingDungeon[] {
  return [...dungeons].sort(
    (a, b) => Number(isDungeonBeaten(a.dungeon)) - Number(isDungeonBeaten(b.dungeon)),
  );
}

export function makeLevel(depth: number): LevelState {
  return {
    depth,
    segments: [],
    connectors: [],
    doorsRemaining: 0,
    hasStaircase: false,
    isFinalRoomLevel: false,
    finalRoomPlaced: false,
    stairwayTarget: null,
  };
}

export function createInitialDungeonState(
  startingTorches = 10,
  startingHp = 20,
  weaponFormula = "1d6",
  spellUses: Record<string, number> = {},
  characterName = "",
  coins = 0,
  treasures = 0,
  keys = 0,
  heldItems: HeldItem[] = [],
  /** Defaults to startingHp -- a brand new character always starts at full health, but a
   * returning one may not (see RESUME_DUNGEON/RETURN_TO_DUNGEON, which pass this explicitly
   * so a character who retreated at less than full HP doesn't have their max HP clamped down
   * to whatever they currently have). */
  maxHp: number = startingHp,
  armor: ArmorPiece[] = [],
  weapon: EquippedWeapon | null = null,
  monsterKills = 0,
  bossKills = 0,
  raceName = "",
  className = "",
  killsByName: Record<string, number> = {},
  killsByAbility: Partial<Record<MonsterAbility, number>> = {},
  spareWeapons: EquippedWeapon[] = [],
  advancedClasses: string[] = [],
  hireling: string | null = null,
  animals: string[] = [],
  milestones: AdvancedClassMilestones = createInitialMilestones(),
  // Defaults to `spellUses` itself -- for every existing caller that doesn't pass this explicitly
  // (i.e. every test fixture predating issue #75), the character's current uses and their ceiling
  // are the same thing, same as before this field existed.
  maxSpellUses: Record<string, number> = spellUses,
  buildings: OwnedBuilding[] = [],
  spareArmor: ArmorPiece[] = [],
  // Ziggurat's Effect of the Forgotten Gods (issue #30) -- consumed from
  // AdventurerResources.nextDungeonDamageBonus only at a genuinely fresh entry (DungeonScreen.tsx),
  // defaulting to 0 for every other caller (RESUME_DUNGEON/RETURN_TO_DUNGEON/tests) exactly like
  // `spellUses` etc. above.
  runDamageBonus = 0,
  // Portals (issue #21) -- true only for the roll-of-7 dungeon; every other caller leaves it false.
  noExit = false,
  /** Laboratory (issue #30) -- see `DungeonState.mutations`. */
  mutations: string[] = [],
  zombieRevivals = 0,
  /** Issue #114 -- the employed Hireling's current HP; `null` means "full" (see the field's own doc). */
  hirelingHp: number | null = null,
  /** Issues #109/#115 -- flavor-only finds tallied by name; permanent per character. */
  curiosities: Record<string, number> = {},
  /** Issue #110 -- potions carried in rather than drunk where they were found. */
  consumables: Consumable[] = [],
  /** "Your Hands" (issue #100) -- permanent per character, so it's carried in like `mutations`.
   * `lightActive` deliberately has no parameter: a Light globe never survives the trip into a
   * dungeon, so every construction site starts one at false. */
  armLost = false,
): DungeonState {
  const state: DungeonState = {
    dungeonTypeKey: null,
    dungeonName: null,
    entranceFlavor: null,
    levels: [],
    activeLevel: 0,
    nextSegmentId: 1,
    nextLogId: 1,
    nextMonsterId: 1,
    selectedSegId: null,
    currentSegId: null,
    stats: { segments: 0, corridors: 0, rooms: 0, staircases: 0, doorsRemaining: 0, finalRooms: 0 },
    log: [],
    torches: startingTorches,
    hp: startingHp,
    maxHp,
    coins,
    treasures,
    keys,
    heldItems,
    pendingPackItem: null,
    armor,
    weapon,
    spareWeapons,
    spareArmor,
    combat: null,
    monsterKills,
    bossKills,
    killsByName,
    killsByAbility,
    characterName,
    raceName,
    className,
    advancedClasses,
    hireling,
    hirelingHp,
    curiosities,
    consumables,
    animals,
    milestones,
    buildings,
    runDamageBonus,
    noExit,
    mutations,
    zombieRevivals,
    armLost,
    lightActive: false,
    weaponFormula,
    spellUses,
    maxSpellUses,
    alive: true,
    deathCause: null,
  };
  // "Your Hands" (issue #100): the fresh-entry half of the same check both resume paths make in the
  // reducer. Wielding is unrestricted in Town -- the rulebook scopes the rule to "when exploring a
  // dungeon" -- so a two-handed weapon bought or found at the shops is caught here, on the way in,
  // and benched into `spareWeapons` rather than silently working underground. No Light globe
  // survives the walk, so only a Lamp or a Torchbearer keeps it equipped.
  const benched = benchUnusableWeapon(state);
  if (benched) {
    state.log.unshift({
      id: state.nextLogId,
      message: `You need a hand for your torch, so the ${benched} goes into your pack.`,
      variant: "normal",
    });
    state.nextLogId += 1;
  }
  return state;
}

/** How the player chose to get through a locked door. "useKey" (issue #95) spends one of
 * `DungeonState.keys` -- no torch, no noise -- per "If you find a key, you can open any door in the
 * dungeon." Keys are per-run by construction: they live on `DungeonState`, and `RESUME_DUNGEON`
 * resets them for a new character, which is exactly "keys found in one dungeon do not open doors in
 * another." */
export type LockChoice = "pickLock" | "breakDoor" | "useKey";

export type DungeonAction =
  /** Issue #101: `nameRolls` are three **3d6 totals** (3-18), one per column of the Expanded World's
   * dungeon-name table -- not three single dice. `typeRoll` is still a plain 1d6 into
   * `DUNGEON_TYPES`, fated by terrain when arriving from the World map. */
  | { type: "ROLL_DUNGEON"; typeRoll: number; nameRolls: [number, number, number] }
  | {
      type: "RESOLVE_DOOR_LOCK";
      segId: number;
      doorIdx: number;
      doorRoll: number;
      trapRoll: number | null;
      /** Issue #112: the blade trap's own kill die, pre-rolled by the UI so it can be shown before
       * it lands. Optional -- a caller that doesn't animate lets the reducer roll it. */
      bladeRoll?: number | null;
      /** Whether a held trap ward (Potion of Luck) is spent on this trap -- the player's call, asked
       * by the UI once the trap is known (#125). Omitted means yes. */
      useWard?: boolean;
      lockChoice: LockChoice | null;
    }
  | { type: "OPEN_DOOR"; segId: number; doorIdx: number; roll: number | null; wasNoisy: boolean }
  /** A quiet arrival (OPEN_DOOR/staircase descent with `wasNoisy: false`) into a room with
   * monsters waits here instead of starting combat immediately -- "Attack First" is the free
   * default (the player still gets the first attack, exactly like before this action existed).
   * "moveSilently" spends 1 torch; the per-monster detection rolls (and how many monsters that
   * even is, since a room's count can itself be a dice roll like "1d6 Goblins") are resolved
   * inside the reducer via its `rng` param, same as every other hidden roll in this engine (e.g.
   * a fresh room's monster count) -- there's nothing for the client to pre-roll or animate. */
  | { type: "RESOLVE_ROOM_ENTRY"; segId: number; choice: "attack" | "moveSilently" }
  /** Sewers (issue #30): climb Room Content 10's metal ladder and finish the run. */
  | { type: "CLIMB_OUT"; segId: number }
  /** `segId`: only set when triggered by physically stepping through an already-opened staircase
   * (DungeonMap's descend button) -- moves the player there too. Omitted for a plain LevelTabs
   * click, which only changes which level's map is *displayed*, not where the player stands. */
  | { type: "SWITCH_LEVEL"; levelIndex: number; segId?: number }
  | { type: "SELECT_SEGMENT"; segId: number | null }
  | {
      type: "ROLL_SECRET_PASSAGE";
      segId: number;
      roll: number;
      trapRoll: number | null;
      bladeRoll?: number | null;
      /** Whether a held trap ward (Potion of Luck) is spent on this trap -- the player's call, asked
       * by the UI once the trap is known (#125). Omitted means yes. */
      useWard?: boolean;
    }
  | {
      type: "ROLL_CHEST";
      segId: number;
      dice: [number, number];
      trapRoll: number | null;
      bladeRoll?: number | null;
      /** Whether a held trap ward (Potion of Luck) is spent on this trap -- the player's call, asked
       * by the UI once the trap is known (#125). Omitted means yes. */
      useWard?: boolean;
    }
  | { type: "COLLECT_REMAINS"; segId: number }
  /** Swaps a found-but-unwielded weapon into the equipped slot, pushing whatever was equipped (if
   * anything) back into spareWeapons -- out-of-combat only, see CLAUDE.md's Armor & Weapons note. */
  | { type: "WIELD_WEAPON"; index: number }
  /** Issue #82: armor's own per-slot equivalent of WIELD_WEAPON -- displaces whatever already
   * occupies the chosen spare's *same* slot (if anything) back into spareArmor. */
  | { type: "WIELD_ARMOR"; index: number }
  /** Issue #82: a free, anywhere-usable Pack discard -- out-of-combat only, same gate as
   * WIELD_WEAPON/WIELD_ARMOR. */
  | { type: "DISCARD_ITEM"; index: number }
  /** Issue #82: resolves a pending Pack-full swap (see DungeonState.pendingPackItem) -- a number
   * discards that existing heldItems index to make room for the incoming item; "decline" drops the
   * incoming item for good instead. */
  | { type: "RESOLVE_PACK_SWAP"; discardIndex: number | "decline" }
  // maxSpellUses (issue #75) is read from `state.maxSpellUses` directly now, rather than being
  // recomputed client-side and passed through the action -- that field is the persisted source of
  // truth for Mana Potion's restoreAllSpells effect below.
  | { type: "OPEN_TREASURE"; roll: number }
  /** `useHorn`: Rinoceroid's "You can attack with your horn (Damage 1d6)" -- a flat 1d6, no
   * weapon modifier, ignoring whatever's equipped, for this one attack. */
  | { type: "PLAYER_ATTACK"; targetId: number; roll: number; useHorn?: boolean }
  /** Slimemen's "If you engulf the body of an enemy, you regain all HP" -- consumes one body from
   * `CombatState.engulfableBodies` (set by `handleMonsterDefeat` whenever a monster is actually
   * removed, not revived) and heals to full, same as a full round (the monsters still counter-attack). */
  | { type: "ENGULF_BODY" }
  /** Issue #84: an employed Hireling's own attack -- unlike every other combat action, this is a
   * free extra action that does *not* end the round (no monster counter-attack), capped at once
   * per round by `CombatState.hirelingAttackedThisRound`. `roll` is the client-rolled raw die
   * (against the Hireling's own `weaponFormula`), same "client rolls for the animation, the reducer
   * re-derives the real modifier/total" split `PLAYER_ATTACK` already uses. */
  | { type: "HIRELING_ATTACK"; targetId: number; roll: number }
  /** Snake (Animals, issue #26/#29/#67): "Attack deals Poison" -- approximated as an ordinary flat
   * hit (poison's rulebook significance is specifically about bypassing the *player's* armor,
   * meaningless when an animal is attacking a monster instead -- a documented simplification, same
   * tier as `bladeTrap`'s roll-of-2). No `roll` field, unlike `HIRELING_ATTACK` -- Snake's own
   * `AnimalDef.damage` is a flat number (1), not a dice formula, so there's no die to animate. A
   * free action that doesn't end the round, capped at once per round by
   * `CombatState.animalAttackedThisRound`, same shape as `HIRELING_ATTACK`. */
  | { type: "ANIMAL_ATTACK"; targetId: number }
  /** Issue #63: Goblin Helper's own "It can explode at any time, dealing 5 damage" -- a genuine
   * one-time detonation (unlike the repeatable HIRELING_ATTACK above), dealing 5 damage to every
   * monster in the fight (near-identical wording to the Goblin race's own "explode, dealing 5
   * damage to everyone in the room") and self-destructing the Hireling for good. Free, doesn't end
   * the round, same shape HIRELING_ATTACK already established. */
  | { type: "HIRELING_EXPLODE" }
  /** Mine (issue #138): "there is a railroad going down the entire Wide Tunnel. You can drive down
   * the track with a cart, making an attack of 1d6+3 damage to any monsters in the way." The roll
   * comes in on the action (like `PLAYER_ATTACK`'s) so the UI animates the die that actually
   * resolved. Free, once per fight, and only in a wide tunnel -- see the reducer's own guards. */
  | { type: "RIDE_CART"; roll: number }
  /** `destLevel`/`destSegId`: required for Teleport (basic table, spellRoll 3) -- the
   * already-discovered, empty room the player chose to reappear in (see `isTeleportDestination`).
   * Unused by every other spell. `table` distinguishes which New Spells table (issue #24)
   * `spellRoll` is from -- see `SpellTableKey`'s own doc comment for why a bare roll number alone
   * isn't enough anymore. */
  | {
      type: "CAST_SPELL";
      table: SpellTableKey;
      spellRoll: number;
      targetId?: number;
      destLevel?: number;
      destSegId?: number;
    }
  /** Resolves a CombatState.pendingDamage from a monster counter-attack: onto the player's HP,
   * onto one of `armor`'s indices, or (issue #84) the employed Hireling ("your call" per the
   * rulebook, generalized one step further). */
  | { type: "RESOLVE_DAMAGE"; absorbWith: "hp" | "hireling" | number }
  /** Drinks a held potion (issue #110). Mid-fight this consumes the round exactly like `CAST_SPELL`
   * and `OPEN_TREASURE` -- drinking is an action, not a free extra. */
  | { type: "USE_CONSUMABLE"; index: number }
  /** Drops a held potion, the `DISCARD_ITEM` equivalent for the consumables list. */
  | { type: "DISCARD_CONSUMABLE"; index: number }
  | {
      type: "RESUME_DUNGEON";
      dungeon: DungeonState;
      torches: number;
      hp: number;
      maxHp: number;
      weaponFormula: string;
      spellUses: Record<string, number>;
      maxSpellUses: Record<string, number>;
      characterName: string;
      raceName: string;
      className: string;
      /** Laboratory (issue #30) -- the *arriving* character's own mutations, not the dead one's. */
      mutations?: string[];
      zombieRevivals?: number;
      /** Issues #109/#115 -- permanent per character, so the arriving character brings their own. */
      curiosities?: Record<string, number>;
      /** "Your Hands" (issue #100) -- likewise the arriving character's own arms, not the dead
       * one's. A trap that took someone else's arm doesn't take yours. */
      armLost?: boolean;
    }
  | {
      /** The same still-living character coming back from a Town visit -- unlike RESUME_DUNGEON
       * (a new character taking over a dead one's map), every resource carries over exactly. */
      type: "RETURN_TO_DUNGEON";
      dungeon: DungeonState;
      torches: number;
      hp: number;
      maxHp: number;
      coins: number;
      treasures: number;
      keys: number;
      heldItems: HeldItem[];
      /** Issue #110 -- the same trip's potions, carried back in exactly like `heldItems`. */
      consumables?: Consumable[];
      armor: ArmorPiece[];
      weapon: EquippedWeapon | null;
      spareWeapons: EquippedWeapon[];
      spareArmor: ArmorPiece[];
      weaponFormula: string;
      spellUses: Record<string, number>;
      maxSpellUses: Record<string, number>;
      characterName: string;
      raceName: string;
      className: string;
      advancedClasses: string[];
      hireling: string | null;
      /** Issue #114 -- the Hireling's current HP, carried over exactly like the Hireling itself. */
      hirelingHp?: number | null;
      /** Issues #109/#115 -- flavor-only finds, carried over exactly like every other permanent. */
      curiosities?: Record<string, number>;
      animals: string[];
      monsterKills: number;
      bossKills: number;
      killsByName: Record<string, number>;
      killsByAbility: Partial<Record<MonsterAbility, number>>;
      milestones: AdvancedClassMilestones;
      buildings: OwnedBuilding[];
      /** Laboratory (issue #30) -- optional/back-compat, see `DungeonState.mutations`. */
      mutations?: string[];
      zombieRevivals?: number;
      /** "Your Hands" (issue #100) -- permanent, so the same character carries it back in. */
      armLost?: boolean;
    };
