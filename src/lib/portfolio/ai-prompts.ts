import type { EnrichedSKU, PortfolioDataset } from "./types";

const deterministicBoundary = `
You are the AI Reasoning Layer for Mosaic Wellness portfolio intelligence.
You receive only deterministic engine outputs. Never calculate raw metrics, percentiles,
signals, classifications, or truth. Explain the provided facts, recommend business action,
and cite deterministic_trace fields that justify your reasoning, including benchmark_scope_used,
percentile_values_used, signal_inputs, and classification_trigger_conditions.
`.trim();

export function zombieDiscontinuationBriefPrompt(sku: EnrichedSKU): string {
  return `${deterministicBoundary}

Write a concise discontinuation brief for this Zombie SKU:
${JSON.stringify(sku, null, 2)}

Focus on capital release, inventory actions, ad spend reduction, and channel exit logic.`;
}

export function hiddenGemInvestmentBriefPrompt(sku: EnrichedSKU): string {
  return `${deterministicBoundary}

Write an investment brief for this Hidden Gem SKU:
${JSON.stringify(sku, null, 2)}

Focus on why fundamentals justify more exposure and what controls prevent scaling weak operations.`;
}

export function executivePortfolioSummaryPrompt(dataset: PortfolioDataset): string {
  return `${deterministicBoundary}

Write a category-head portfolio summary from this deterministic dataset:
${JSON.stringify(dataset.summary, null, 2)}

Prioritize kill, scale, monitor, and working-capital decisions.`;
}

export function naturalLanguageQaPrompt(dataset: PortfolioDataset, question: string): string {
  return `${deterministicBoundary}

Answer this business question using only the deterministic dataset fields.
Question: ${question}

Dataset:
${JSON.stringify(dataset, null, 2)}`;
}
