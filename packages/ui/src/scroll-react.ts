// packages/ui/src/scroll-react.ts - The React side of scroll.js: one hook. The product says which history entry is on
// screen and, once per entry, where it opens.

import { useEffect, useLayoutEffect } from "react";
import type { FollowOptions, ScrollMemory } from "./scroll.js";

/**
 * Follow the entry `key` once `ready`. `open` runs as the entry arrives: it gives follow() its options (`target` to
 * restore a spot), and may scroll to the top itself for a new page.
 */
export function useScrollEntry<Spot>(memory: ScrollMemory<Spot>, key: string, ready: boolean, open: () => FollowOptions<Spot>) {
  useEffect(() => memory.attach(), [memory]);
  useLayoutEffect(() => {
    if (ready) return memory.follow(key, open());
    // One run per entry: `open` belongs to the entry that `key` names
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memory, key, ready]);
}
