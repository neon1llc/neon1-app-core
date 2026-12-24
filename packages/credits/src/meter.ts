// packages/credits/src/meter.ts - Runs one model call under the ledger: check, call, charge what it really cost.

import type { Credits } from "./ledger.ts";
import { costOf, dollars, type Cost } from "./prices.ts";

export interface Converser {
  converse(input: { system: string; prompt: string; maxTokens: number; model?: string }): Promise<{ text: string; inputTokens: number; outputTokens: number }>;
}

export type Metered =
  | { ok: true; text: string; cost: Cost; charged: number; balance: number }
  | { ok: false; reason: "insufficient" | "global_cap" | "disabled" | "duplicate"; need: number; available: number; topUpUrl: string };

// Reserves the worst case, calls the model, and settles real tokens; a failed call releases the hold and charges nothing
export async function metered(
  credits: Credits,
  sub: string,
  generationId: string,
  call: { model: string; system: string; prompt: string; maxTokens: number; converser: Converser; feature?: string },
): Promise<Metered> {
  const inputTokens = Math.ceil((call.system.length + call.prompt.length) / 3) + 50;
  const r = await credits.reserve({ accountId: sub, feature: call.feature ?? "ai", model: call.model, inputTokens, maxOutputTokens: call.maxTokens, requestId: generationId });
  if (!r.ok) return { ok: false, reason: r.reason, need: r.neededMicros, available: r.balanceMicros, topUpUrl: r.topUpUrl };
  try {
    const out = await call.converser.converse({ system: call.system, prompt: call.prompt, maxTokens: call.maxTokens, model: call.model });
    const s = await credits.settle({ reservationId: r.reservationId, usage: { inputTokens: out.inputTokens, outputTokens: out.outputTokens } });
    const cost = costOf(call.model, out.inputTokens, out.outputTokens);
    return { ok: true, text: out.text, cost, charged: s.chargedMicros, balance: s.balanceMicros };
  } catch (error) {
    await credits.release({ reservationId: r.reservationId });
    throw error;
  }
}

// One line a person can read: what a call cost
export function costLine(cost: Cost) {
  return `${dollars(cost.total)} (${cost.inputTokens} in, ${cost.outputTokens} out)`;
}
