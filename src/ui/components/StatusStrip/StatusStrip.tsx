import styles from "./StatusStrip.module.css";

export interface StatusStripProps {
  hp: number;
  maxHp: number;
  torches: number;
  coins: number;
}

/** The three numbers every decision turns on, pinned to the top of a phone screen. Stacked, the
 * character sheet sits below the map, so health was out of sight exactly when it mattered. Hidden
 * on wide screens, where the sheet is always beside the map -- and from assistive tech, which already
 * has the sheet itself. */
export function StatusStrip({ hp, maxHp, torches, coins }: StatusStripProps) {
  const pct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;
  return (
    <div className={styles.strip} aria-hidden="true">
      <span className={styles.hp}>
        <span className={styles.bar}>
          <span className={pct <= 34 ? styles.fillLow : styles.fill} style={{ width: `${pct}%` }} />
        </span>
        {hp}/{maxHp} HP
      </span>
      <span className={torches <= 2 ? styles.low : undefined}>Torches {torches}</span>
      <span>Coins {coins}</span>
    </div>
  );
}
