import { useState } from "react";
import { createPortal } from "react-dom";
import { SettingsDialog } from "../SettingsDialog/SettingsDialog.tsx";
import styles from "./Footer.module.css";

export interface FooterProps {
  /** e.g. "THE WORLD" -- rendered as "GERDQUEST: REALM OF DEPTHS · <screenLabel>". */
  screenLabel: string;
  onHardReset: () => void;
}

/** The credit block + Settings control (save export/import and the hard reset -- see
 * `SettingsDialog`), shared by every screen (issue #50) so the
 * four near-identical inline footers didn't each need their own reset-confirmation wiring.
 *
 * Issue #113 renamed the app to "GerdQuest: Realm of Depths", which makes the credit line below
 * *more* load-bearing, not less: the old name did part of the crediting work just by existing, and
 * now it doesn't. The attribution here is deliberately unchanged and should stay prominent -- a
 * distinct name plus explicit credit is a better posture than a borrowed name, precisely because it
 * can no longer read as though this might be official.
 *
 * Two things make that credit line the *only* disambiguator now, so don't quietly trim it. First,
 * "GerdQuest" shares NoteQuest's own word+Quest shape -- the one construction issue #113 flagged as
 * risking a "sub-brand" read. Second, the earlier "Nerdy Gerdy's" possessive, which made the fan-work
 * status obvious at a glance, is gone: "GerdQuest" is now a series prefix (a sibling title,
 * "GerdQuest: Idle Depths", is planned), not a personal signature.
 *
 * Both halves of the name are unused elsewhere -- no game, npm package or GitHub repo for either
 * "GerdQuest" or "Realm of Depths" -- so the subtitle is branding, not a uniqueness requirement. */
export function Footer({ screenLabel, onHardReset }: FooterProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <footer className={styles.credit}>
      <p>GERDQUEST: REALM OF DEPTHS · {screenLabel}</p>
      <p className={styles.creditSub}>
        GerdQuest: Realm of Depths is a solo dungeon crawler played with dice. It is an unofficial
        fan-made adaptation of NoteQuest, created by Tiago Junges. Support the original on{" "}
        <a
          className={styles.creditLink}
          href="https://www.drivethrurpg.com/en/product/365859/notequest-expanded-world?src=also_purchased"
          target="_blank"
          rel="noopener noreferrer"
        >
          DriveThruRPG
        </a>
        .
      </p>
      <p className={styles.creditVersion}>v{__APP_VERSION__}</p>
      <p>
        <a className={styles.homeLink} href="https://nerdygerdy.net/">
          More from Nerdy Gerdy
        </a>
      </p>
      <button type="button" className={styles.settingsBtn} onClick={() => setSettingsOpen(true)}>
        Settings
      </button>
      {/* Portaled out of the footer so `.credit`'s typography rules can't reach into the dialog. */}
      {settingsOpen &&
        createPortal(
          <SettingsDialog onHardReset={onHardReset} onClose={() => setSettingsOpen(false)} />,
          document.body,
        )}
    </footer>
  );
}
