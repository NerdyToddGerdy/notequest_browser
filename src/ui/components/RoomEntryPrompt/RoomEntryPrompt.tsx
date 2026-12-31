import {
  ABILITY_DESCRIPTIONS,
  ABILITY_LABELS,
  type MonsterTemplate,
} from "../../../data/dungeonTables.ts";
import type { SegmentType } from "../../../data/dungeonTypes.ts";
import { countRange, stealthChance } from "../../../engine/threat.ts";
import styles from "./RoomEntryPrompt.module.css";

export interface RoomEntryPromptProps {
  monsters: MonsterTemplate;
  segType: SegmentType;
  hp: number;
  torches: number;
  /** Halfling: "roll two dice and discard the lowest" to Move Silently -- it changes the odds. */
  isHalfling?: boolean;
  /** Dog (issue #26): "In the dungeon, it doesn't allow you to Move in Silence." Mirrors the
   * reducer's own `RESOLVE_ROOM_ENTRY` gate -- disabled, not omitted, matching the established
   * always-visible-but-disabled precedent elsewhere in this app. */
  hasDog?: boolean;
  /** Something else that rules out Move Silently (cursed armor). Also the reducer's rule. */
  silenceBlocked?: boolean;
  /** Issue #96: noise already carried here through a broken door, so attacking doesn't win the first
   * strike -- `startCombat()` hands it to the monsters. */
  alerted?: boolean;
  onAttack: () => void;
  onMoveSilently: () => void;
}

/**
 * Shown the moment a quiet arrival (an unlocked door, a picked lock, a fresh staircase) reveals a
 * room with monsters -- per the rulebook, opening a door quietly always lets the player choose
 * Move Silently before combat starts.
 *
 * It names the monsters and gives the odds, because this is the biggest decision in a dungeon and it
 * used to be made blind: the panel said only "Monsters Ahead", over a map that hid the rest (#125).
 * A dice count ("1d6 Goblins") is still unrolled at this point, so it shows a range, not a number.
 */
export function RoomEntryPrompt({
  monsters,
  segType,
  hp,
  torches,
  isHalfling = false,
  hasDog = false,
  silenceBlocked = false,
  alerted = false,
  onAttack,
  onMoveSilently,
}: RoomEntryPromptProps) {
  const { min, max } = countRange(monsters.count);
  const several = max > 1;
  const worst = max * monsters.damage;
  const chance = Math.round(stealthChance(monsters, segType, isHalfling) * 100);
  const why = hasDog
    ? "Your Dog gives you away."
    : silenceBlocked
      ? "What you're wearing won't let you move quietly."
      : torches < 1
        ? "You need a torch."
        : null;

  return (
    <div className={styles.panel}>
      <p className={styles.eyebrow}>Monsters ahead</p>
      <p className={styles.title}>
        {min === max ? (max === 1 ? "" : `${max} `) : `${min} to ${max} `}
        {monsters.name}
      </p>
      <dl className={styles.facts}>
        <div>
          <dt>HP{several ? " each" : ""}</dt>
          <dd>{monsters.hp}</dd>
        </div>
        <div>
          <dt>Hits for{several ? ", each" : ""}</dt>
          <dd>{monsters.damage}</dd>
        </div>
        <div>
          <dt>{min === max ? "A full round costs you" : "A full round costs up to"}</dt>
          <dd className={worst >= hp ? styles.deadly : undefined}>
            {worst} of your {hp} HP
          </dd>
        </div>
      </dl>
      {monsters.abilities.length > 0 && (
        <ul className={styles.abilities}>
          {monsters.abilities.map((ability) => (
            <li key={ability}>
              <strong>{ABILITY_LABELS[ability]}.</strong> {ABILITY_DESCRIPTIONS[ability]}
            </li>
          ))}
        </ul>
      )}

      <div className={styles.actions}>
        <div className={styles.choice}>
          <button type="button" className={styles.attackBtn} onClick={onAttack}>
            {alerted ? "Attack" : "Attack First"}
          </button>
          <p>
            {alerted
              ? "They heard you through the broken door, so they strike first."
              : "Free, and you strike first."}
          </p>
        </div>
        <div className={styles.choice}>
          <button
            type="button"
            className={styles.silentBtn}
            disabled={why !== null}
            onClick={onMoveSilently}
          >
            Move Silently (1 torch)
          </button>
          <p>{why ?? `${chance}% to slip past. If they notice, they strike first.`}</p>
        </div>
      </div>
    </div>
  );
}
