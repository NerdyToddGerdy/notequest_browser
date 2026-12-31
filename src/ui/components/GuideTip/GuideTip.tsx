import type { Tip } from "../../../engine/guide.ts";
import styles from "./GuideTip.module.css";

export interface GuideTipProps {
  tip: Tip;
  onDismiss: () => void;
  onTurnOff: () => void;
}

/** One tip from the first-dungeon guide, above the map. Never blocks: every choice it talks about
 * stays clickable while it's up. */
export function GuideTip({ tip, onDismiss, onTurnOff }: GuideTipProps) {
  return (
    <section className={styles.tip} role="status" aria-label="Tip">
      <p className={styles.text}>
        <strong>{tip.title}.</strong> {tip.text}
      </p>
      <div className={styles.actions}>
        <button type="button" className={styles.gotIt} onClick={onDismiss}>
          Got it
        </button>
        <button type="button" className={styles.off} onClick={onTurnOff}>
          Turn off tips
        </button>
      </div>
    </section>
  );
}
