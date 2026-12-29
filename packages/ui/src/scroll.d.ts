// packages/ui/src/scroll.d.ts - Types for scroll.js.

export type Scroller = { top(): number; to(top: number): void; height(): number };
export const pageScroller: Scroller;
export function entryId(field?: string): { id: string; fresh: boolean };
export type FollowOptions<Spot> = {
  target?: Spot;
  current?: () => boolean;
  also?: string;
  note?: boolean;
  orTop?: boolean;
  read?: () => Spot;
  aim?: (spot: Spot) => number;
};
export type ScrollMemory<Spot = number> = {
  get(key: string): Spot | undefined;
  set(key: string, spot: Spot): void;
  flush(): void;
  forget(): void;
  attach(): () => void;
  follow(key: string, options?: FollowOptions<Spot>): () => void;
};
export function createScrollMemory<Spot = number>(options: { storageKey: string; keep?: number; scroller?: Scroller; giveUpMs?: number; stillMs?: number }): ScrollMemory<Spot>;
