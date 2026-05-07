import type { BenchmarkScope, CleanSKU, DerivedSKU, MetricBenchmarks, Percentiles } from "./types";

export const BENCHMARK_METRICS = [
  "monthly_profit",
  "monthly_units",
  "margin_pct",
  "repeat_purchase_rate_pct",
  "return_rate_pct",
  "mer",
  "inventory_value",
  "customer_score",
  "potential_score"
] as const;

export const MIN_SUBCATEGORY_PEER_SIZE = 15;

export function percentile(values: number[], percentileRank: number): number {
  const clean = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (clean.length === 0) return 0;
  if (clean.length === 1) return clean[0];

  const index = (clean.length - 1) * percentileRank;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;

  return clean[lower] + (clean[upper] - clean[lower]) * weight;
}

export function calculatePercentiles(values: number[]): Percentiles {
  return {
    p25: percentile(values, 0.25),
    p50: percentile(values, 0.5),
    p75: percentile(values, 0.75)
  };
}

function groupKey(type: BenchmarkScope["type"], sku: Pick<CleanSKU, "normalized_category" | "normalized_subcategory">): string {
  return type === "subcategory" ? `${sku.normalized_category}::${sku.normalized_subcategory}` : sku.normalized_category;
}

export function selectBenchmarkScope(
  sku: Pick<CleanSKU, "normalized_category" | "normalized_subcategory">,
  subcategoryCounts: Map<string, number>,
  categoryCounts: Map<string, number>
): BenchmarkScope {
  const subcategoryKey = groupKey("subcategory", sku);
  const categoryKey = groupKey("category", sku);
  const subcategoryPeerCount = subcategoryCounts.get(subcategoryKey) ?? 0;

  if (subcategoryPeerCount >= MIN_SUBCATEGORY_PEER_SIZE) {
    return { type: "subcategory", key: subcategoryKey, peerCount: subcategoryPeerCount };
  }

  return {
    type: "category",
    key: categoryKey,
    peerCount: categoryCounts.get(categoryKey) ?? subcategoryPeerCount
  };
}

export function computeBenchmarks(skus: DerivedSKU[]): Map<string, MetricBenchmarks> {
  const groups = new Map<string, DerivedSKU[]>();

  for (const sku of skus) {
    const keys = [groupKey("subcategory", sku), groupKey("category", sku)];
    for (const key of keys) {
      groups.set(key, [...(groups.get(key) ?? []), sku]);
    }
  }

  const benchmarks = new Map<string, MetricBenchmarks>();

  for (const [key, peers] of groups) {
    const metricBenchmarks = BENCHMARK_METRICS.reduce<MetricBenchmarks>((acc, metric) => {
      acc[metric] = calculatePercentiles(peers.map((sku) => Number(sku[metric])));
      return acc;
    }, {});
    benchmarks.set(key, metricBenchmarks);
  }

  return benchmarks;
}

export function buildPeerCounts(skus: CleanSKU[]) {
  const subcategoryCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();

  for (const sku of skus) {
    const subcategoryKey = groupKey("subcategory", sku);
    const categoryKey = groupKey("category", sku);
    subcategoryCounts.set(subcategoryKey, (subcategoryCounts.get(subcategoryKey) ?? 0) + 1);
    categoryCounts.set(categoryKey, (categoryCounts.get(categoryKey) ?? 0) + 1);
  }

  return { subcategoryCounts, categoryCounts };
}
