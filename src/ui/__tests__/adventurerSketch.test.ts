import { describe, expect, it } from "vitest";
import { CLASS_TABLE } from "../../data/classes.ts";
import {
  EXOTIC_RACE_TABLE,
  MONSTROUS_RACE_TABLE,
  RACE_TABLE,
  UNCOMMON_RACE_TABLE,
} from "../../data/races.ts";
import { CLASS_ART, RACE_ART } from "../components/AdventurerSketch/art.tsx";

const names = (...tables: Record<number, { name: string }>[]) =>
  [...new Set(tables.flatMap((table) => Object.values(table).map((row) => row.name)))].sort();

describe("Adventurer's Ledger sketches", () => {
  it("draws every race on every table, and nothing else", () => {
    const races = names(RACE_TABLE, UNCOMMON_RACE_TABLE, EXOTIC_RACE_TABLE, MONSTROUS_RACE_TABLE);
    expect(Object.keys(RACE_ART).sort()).toEqual(races);
  });

  it("draws every class, and nothing else", () => {
    expect(Object.keys(CLASS_ART).sort()).toEqual(names(CLASS_TABLE));
  });
});
