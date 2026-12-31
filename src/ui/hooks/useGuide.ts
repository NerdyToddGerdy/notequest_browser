import { useEffect, useState } from "react";
import { loadGraveyard } from "../../engine/graveyard.ts";
import { loadGuide, saveGuide, type GuideRecord, type TipId } from "../../engine/guide.ts";

/** Settings can bring the tips back while a dungeon is on screen, so a change is announced. */
const listeners = new Set<(record: GuideRecord) => void>();

function update(record: GuideRecord) {
  saveGuide(record);
  listeners.forEach((listener) => listener(record));
}

export function showTipsAgain() {
  update({ off: false, seen: [] });
}

/** Which tips this player still wants. Someone who has already beaten a Boss, with this character or
 * an earlier one, starts with the guide off: they don't need doors explained. */
export function useGuide(bossKills: number) {
  const [record, setRecord] = useState<GuideRecord>(
    () =>
      loadGuide() ?? {
        off: bossKills > 0 || loadGraveyard().some((entry) => (entry.bossKills ?? 0) > 0),
        seen: [],
      },
  );
  useEffect(() => {
    listeners.add(setRecord);
    return () => {
      listeners.delete(setRecord);
    };
  }, []);
  return {
    off: record.off,
    seen: record.seen,
    dismiss: (id: TipId) => update({ ...record, seen: [...record.seen, id] }),
    turnOff: () => update({ ...record, off: true }),
  };
}
