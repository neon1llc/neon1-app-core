// packages/credits/src/pricing.ts - Break-even top-up prices: what is charged so that, after Stripe's fee, exactly the credit is left.

import { MICRO } from "./prices.ts";

export type Method = "card" | "bank";

// Stripe US fees: card 2.9% + 30 cents; bank debit (ACH) 0.8% capped at $5
export const FEES = {
  card: { bps: 290, fixed: 300_000, cap: Infinity },
  bank: { bps: 80, fixed: 0, cap: 5 * MICRO },
} as const;

// Smallest and largest top-up, in whole dollars; at the smallest the card fee is about 8% of the charge, the bank fee under 1%
export const MIN_TOP_UP = 5 * MICRO;
export const MAX_TOP_UP = 500 * MICRO;
// The amounts offered up front; any whole dollar between the minimum and maximum is also allowed
export const TOP_UPS = [5, 10, 20, 50].map((d) => d * MICRO);

// A top-up the server accepts: whole dollars within the limits
export const validTopUp = (want: unknown): want is number => Number.isInteger(want) && (want as number) % MICRO === 0 && (want as number) >= MIN_TOP_UP && (want as number) <= MAX_TOP_UP;

const CENT = 10_000;

// Stripe's fee on a charge of this size, rounded to the cent as Stripe does
export function feeFor(method: Method, charge: number): number {
  const f = FEES[method];
  const raw = (charge * f.bps) / 10_000 + f.fixed;
  return Math.min(Math.round(raw / CENT) * CENT, f.cap);
}

export interface Quote {
  method: Method;
  // What the person pays
  charge: number;
  // Stripe's fee on that charge
  fee: number;
  // What is added to the balance: the charge minus the fee, so nothing is kept
  credit: number;
  // Share of the charge Stripe keeps
  feeShare: number;
}

// Cheapest whole-cent charge that leaves at least `want` after the fee; the credit is what actually is left
export function quote(want: number, method: Method): Quote {
  if (!Number.isInteger(want) || want < MIN_TOP_UP) throw new Error("Top-up is below the minimum");
  const f = FEES[method];
  let charge = Math.ceil((want + f.fixed) / (1 - f.bps / 10_000) / CENT) * CENT;
  // The cap on a bank fee makes a larger charge cheaper per dollar; walk down to the cheapest valid one
  if (f.cap !== Infinity) charge = Math.min(charge, Math.ceil((want + f.cap) / CENT) * CENT);
  while (charge - feeFor(method, charge) < want) charge += CENT;
  while (charge - CENT - feeFor(method, charge - CENT) >= want) charge -= CENT;
  const fee = feeFor(method, charge);
  return { method, charge, fee, credit: charge - fee, feeShare: fee / charge };
}
