import styles from "./TrapWardPrompt.module.css";

export interface TrapWardPromptProps {
  trapText: string;
  wardName: string;
  onChoose: (useWard: boolean) => void;
}

/** A trap has gone off and the player holds a one-shot ward (a Potion of Luck, a Cultist's armor).
 * It used to be spent on whichever trap came first, lethal or trivial; when to use it is the whole
 * value of the item, so ask (#125). Shown before a blade trap's kill die is rolled. */
export function TrapWardPrompt({ trapText, wardName, onChoose }: TrapWardPromptProps) {
  return (
    <div className={styles.overlay}>
      <div
        className={styles.panel}
        role="alertdialog"
        aria-labelledby="ward-title"
        aria-describedby="ward-text"
      >
        <p id="ward-title" className={styles.title}>
          A trap!
        </p>
        <p id="ward-text" className={styles.copy}>
          {trapText}
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.useBtn} autoFocus onClick={() => onChoose(true)}>
            Use {wardName}
          </button>
          <button type="button" className={styles.keepBtn} onClick={() => onChoose(false)}>
            Face the trap
          </button>
        </div>
        <p className={styles.note}>It stops one trap, then it&apos;s gone.</p>
      </div>
    </div>
  );
}
