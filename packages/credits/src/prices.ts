// packages/credits/src/prices.ts - Versioned model prices and the per-call infrastructure share, in micro-dollars.

// One micro-dollar is a millionth of a dollar, so a $0.0000025 token still counts
export const MICRO = 1_000_000;

// Bumped whenever a number below changes; every usage entry records the version it was priced with
export const PRICE_VERSION = "2026-12-22b";

export interface ModelPrice {
  label: string;
  // Micro-dollars per million tokens
  inputPerMTok: number;
  outputPerMTok: number;
  // Anthropic prompt caching: reads cost a tenth of input, writes a quarter more
  cacheReadPerMTok?: number;
  cacheWritePerMTok?: number;
}

// Bedrock list prices for the Claude models this account can call; checked against AWS before any prod use
export const MODELS: Record<string, ModelPrice> = {
  "us.anthropic.claude-haiku-4-5-20251001-v1:0": { label: "Haiku 4.5", inputPerMTok: 1_000_000, outputPerMTok: 5_000_000 },
  "us.anthropic.claude-sonnet-4-6": { label: "Sonnet 4.6", inputPerMTok: 3_000_000, outputPerMTok: 15_000_000 },
  "us.anthropic.claude-opus-4-6-v1": { label: "Opus 4.6", inputPerMTok: 5_000_000, outputPerMTok: 25_000_000 },
  // Trin's answering models (AWS Price List, us-east-1, 2026-11-26)
  "qwen.qwen3-next-80b-a3b": { label: "Qwen3 Next 80B", inputPerMTok: 140_000, outputPerMTok: 1_200_000 },
  "amazon.nova-lite-v1:0": { label: "Nova Lite", inputPerMTok: 60_000, outputPerMTok: 240_000 },
};

// Titan Text Embeddings V2, micro-dollars per million tokens; a call that searches pays for the pieces it embeds
export const EMBED_PER_MTOK = 20_000;

// Lambda, DynamoDB writes and logs for one call, rounded up; the only cost besides tokens
export const INFRA_PER_CALL = 25;

export interface Cost {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  embedTokens?: number;
  bedrock: number;
  infra: number;
  total: number;
  priceVersion: string;
}

// Rounds up each part, so a ledger never undercounts what Bedrock bills
export function costOf(model: string, inputTokens: number, outputTokens: number, cacheReadTokens = 0, cacheWriteTokens = 0, embedTokens = 0): Cost {
  const price = MODELS[model];
  if (!price) throw new Error(`No price for model ${model}`);
  const bedrock = Math.ceil((inputTokens * price.inputPerMTok) / 1_000_000) + Math.ceil((outputTokens * price.outputPerMTok) / 1_000_000) +
    Math.ceil((cacheReadTokens * (price.cacheReadPerMTok ?? price.inputPerMTok / 10)) / 1_000_000) +
    Math.ceil((cacheWriteTokens * (price.cacheWritePerMTok ?? price.inputPerMTok * 1.25)) / 1_000_000) +
    Math.ceil((embedTokens * EMBED_PER_MTOK) / 1_000_000);
  return { model, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, embedTokens, bedrock, infra: INFRA_PER_CALL, total: bedrock + INFRA_PER_CALL, priceVersion: PRICE_VERSION };
}

// Highest a call can cost: input estimated from text length (3 characters a token is generous) plus the full output limit
export function worstCase(model: string, inputChars: number, maxTokens: number): Cost {
  return costOf(model, Math.ceil(inputChars / 3) + 50, maxTokens);
}

// Whole dollars and cents for people ($0.0123 shows as "$0.012" below one cent so small calls are not "$0.00")
export function dollars(micro: number): string {
  const d = micro / MICRO;
  if (Math.abs(d) >= 0.01 || d === 0) return `$${d.toFixed(2)}`;
  return `$${d.toFixed(3)}`;
}

// What one use of each AI action usually takes, in tokens, from dev calls on 2026-12-23. Shown beside the action before it is chosen; the charge
// is always the call's real tokens
export const TYPICAL: Record<string, { inputTokens: number; outputTokens: number }> = {
  "trin": { inputTokens: 2_200, outputTokens: 300 },
  "bright.draft": { inputTokens: 300, outputTokens: 90 },
  "bright.assistant": { inputTokens: 600, outputTokens: 130 },
  "bright.interactive": { inputTokens: 1_200, outputTokens: 250 },
};

// The usual cost of an action on a model, in micro-dollars
export function typicalCost(feature: string, model: string): number {
  const t = TYPICAL[feature];
  if (!t) throw new Error(`No typical size for ${feature}`);
  return costOf(model, t.inputTokens, t.outputTokens).total;
}
