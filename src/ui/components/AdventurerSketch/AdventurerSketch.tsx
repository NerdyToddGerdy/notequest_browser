import type { ReactNode } from "react";
import { CLASS_ART, RACE_ART } from "./art.tsx";
import styles from "./AdventurerSketch.module.css";

export interface AdventurerSketchProps {
  kind: "race" | "class";
  /** The rolled race or class, or null before the roll (an empty frame). */
  name: string | null;
}

const ART: Record<AdventurerSketchProps["kind"], Record<string, ReactNode>> = {
  race: RACE_ART,
  class: CLASS_ART,
};

/** The space left blank for each roll before it is made: a faint head, and crossed tools. */
const BLANK: Record<AdventurerSketchProps["kind"], ReactNode> = {
  race: (
    <path d="M50 20C37 20 32 30 32 44S41 68 50 68 68 58 68 44 63 20 50 20ZM18 88C22 76 32 72 42 70M82 88C78 76 68 72 58 70" />
  ),
  class: <path d="M24 78L72 30M64 22Q78 24 80 38M28 30L76 78M22 36L34 24" />,
};

export function AdventurerSketch({ kind, name }: AdventurerSketchProps) {
  const art = name === null ? null : ART[kind][name];
  const label = art
    ? `Ink sketch for the ${name} ${kind}`
    : name === null
      ? `No ${kind} sketched yet`
      : `No sketch for the ${name} ${kind}`;

  return (
    <div className={art ? styles.frame : styles.blank} data-testid={`${kind}-sketch`}>
      <svg
        key={name ?? ""}
        className={styles.ink}
        viewBox="-2 -2 104 104"
        role="img"
        aria-label={label}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {art ?? <g strokeDasharray="3 5">{BLANK[kind]}</g>}
      </svg>
    </div>
  );
}
