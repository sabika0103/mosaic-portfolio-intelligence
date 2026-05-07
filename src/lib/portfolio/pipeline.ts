import { buildPeerCounts, computeBenchmarks, selectBenchmarkScope } from "./benchmarks";
import type {
  BenchmarkScope,
  ChannelInsight,
  CleanSKU,
  Classification,
  CustomerHealthSignal,
  DeterministicTrace,
  DerivedSKU,
  EnrichedSKU,
  InventoryHealthSignal,
  MarketingEfficiencySignal,
  MetricBenchmarks,
  PortfolioDataset,
  PotentialSignal,
  RawSKU,
  Signals,
  TernarySignal
} from "./types";

const API_URL = "https://mosaicfellowship.in/api/data/category/skus";
const PAGE_LIMIT = 100;
const MAX_RETRIES = 3;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeRecords(payload: unknown): RawSKU[] {
  if (Array.isArray(payload)) return payload as RawSKU[];
  if (!payload || typeof payload !== "object") return [];

  const record = payload as Record<string, unknown>;
  const candidates = [record.data, record.skus, record.items, record.results];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate as RawSKU[];
    if (candidate && typeof candidate === "object") {
      const nested = candidate as Record<string, unknown>;
      for (const key of ["data", "skus", "items", "results"]) {
        if (Array.isArray(nested[key])) return nested[key] as RawSKU[];
      }
    }
  }

  return [];
}

async function fetchPage(page: number, retries = MAX_RETRIES): Promise<RawSKU[]> {
  const url = `${API_URL}?page=${page}&limit=${PAGE_LIMIT}`;

  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, { next: { revalidate: 300 } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return normalizeRecords(await response.json());
    } catch (error) {
      if (attempt === retries) {
        console.error(`Failed to fetch SKU page ${page}`, error);
        return [];
      }
      await sleep(250 * attempt);
    }
  }

  return [];
}

export async function fetchAllSKUs(): Promise<RawSKU[]> {
  const records: RawSKU[] = [];
  let page = 1;

  while (true) {
    const pageRecords = await fetchPage(page);
    if (pageRecords.length === 0) break;

    records.push(...pageRecords);
    if (pageRecords.length < PAGE_LIMIT) break;
    page += 1;
  }

  return records;
}

function text(value: unknown, fallback: string): string {
  const normalized = String(value ?? fallback).trim();
  return normalized.length > 0 ? normalized : fallback;
}

function normalizeTaxonomy(value: unknown, fallback = "Unknown"): string {
  const cleaned = text(value, fallback)
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

  if (cleaned.length === 0) return fallback;

  return cleaned.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function number(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(String(value ?? "").replace(/[%,]/g, "").replace(/\u20b9/g, ""));
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function cleanData(rawSkus: RawSKU[]): CleanSKU[] {
  return rawSkus
    .map((raw, index) => {
      const normalizedCategory = normalizeTaxonomy(raw.category);
      const normalizedSubcategory = normalizeTaxonomy(raw.subcategory ?? raw.sub_category);
      const sku: CleanSKU = {
        sku_id: text(raw.sku_id ?? raw.id ?? raw.sku, `SKU-${index + 1}`),
        brand: text(raw.brand, "Unknown Brand"),
        category: normalizedCategory,
        subcategory: normalizedSubcategory,
        normalized_category: normalizedCategory,
        normalized_subcategory: normalizedSubcategory,
        channel: text(raw.channel, "Unknown Channel"),
        margin_pct: number(raw.margin_pct),
        margin_per_unit: number(raw.margin_per_unit),
        monthly_profit: number(raw.monthly_profit),
        monthly_units: Math.max(0, number(raw.monthly_units)),
        repeat_purchase_rate_pct: Math.max(0, number(raw.repeat_purchase_rate_pct)),
        avg_rating: Math.max(0, number(raw.avg_rating)),
        return_rate_pct: Math.max(0, number(raw.return_rate_pct)),
        days_of_inventory: Math.max(0, number(raw.days_of_inventory)),
        cogs: Math.max(0, number(raw.cogs)),
        marketing_cost_per_unit: Math.max(0, number(raw.marketing_cost_per_unit))
      };

      return sku;
    })
    .filter((sku) => sku.sku_id && sku.normalized_category && sku.normalized_subcategory && sku.monthly_units >= 0);
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

function ratioScore(value: number, min: number, max: number): number {
  if (max <= min) return 50;
  return clamp(((value - min) / (max - min)) * 100);
}

function customerScore(sku: CleanSKU): number {
  const ratingScore = ratioScore(sku.avg_rating, 3.6, 4.8);
  const repeatScore = clamp(sku.repeat_purchase_rate_pct);
  const returnScore = clamp(100 - sku.return_rate_pct * 2);

  return Math.round(ratingScore * 0.4 + repeatScore * 0.35 + returnScore * 0.25);
}

function percentileScore(value: number, metricBenchmarks: MetricBenchmarks[string]): number {
  if (value <= metricBenchmarks.p25) return ratioScore(value, metricBenchmarks.p25 - Math.abs(metricBenchmarks.p25 || 1), metricBenchmarks.p25) * 0.25;
  if (value <= metricBenchmarks.p50) return 25 + ratioScore(value, metricBenchmarks.p25, metricBenchmarks.p50) * 0.25;
  if (value <= metricBenchmarks.p75) return 50 + ratioScore(value, metricBenchmarks.p50, metricBenchmarks.p75) * 0.25;
  return 75 + ratioScore(value, metricBenchmarks.p75, metricBenchmarks.p75 + Math.abs(metricBenchmarks.p75 || 1)) * 0.25;
}

function percentileRank(value: number, values: number[]): number {
  const clean = values.filter(Number.isFinite);
  if (clean.length === 0) return 0;

  const less = clean.filter((item) => item < value).length;
  const equal = clean.filter((item) => item === value).length;
  return Math.round(((less + equal * 0.5) / clean.length) * 100);
}

export function addDerivedMetrics(cleanSkus: CleanSKU[]): DerivedSKU[] {
  const base = cleanSkus.map((sku) => ({
    ...sku,
    mer: sku.marketing_cost_per_unit > 0 ? sku.margin_per_unit / sku.marketing_cost_per_unit : 0,
    inventory_value: (sku.days_of_inventory / 30) * sku.monthly_units * sku.cogs,
    customer_score: customerScore(sku),
    potential_score: 0,
    potential_signal: "MEDIUM" as PotentialSignal
  }));

  const firstPassBenchmarks = computeBenchmarks(base);
  const counts = buildPeerCounts(base);

  return base.map((sku) => {
    const scope = selectBenchmarkScope(sku, counts.subcategoryCounts, counts.categoryCounts);
    const benchmarks = firstPassBenchmarks.get(scope.key) ?? firstPassBenchmarks.get(sku.normalized_category);
    const potentialScore = benchmarks
      ? Math.round(
          percentileScore(sku.margin_pct, benchmarks.margin_pct) * 0.25 +
            percentileScore(sku.customer_score, benchmarks.customer_score) * 0.3 +
            percentileScore(sku.mer, benchmarks.mer) * 0.25 +
            percentileScore(sku.monthly_profit, benchmarks.monthly_profit) * 0.2
        )
      : 50;

    return {
      ...sku,
      potential_score: potentialScore,
      potential_signal: "MEDIUM"
    };
  });
}

function lowMediumHigh(value: number, benchmark: { p25: number; p75: number }): TernarySignal {
  if (value < benchmark.p25) return "LOW";
  if (value > benchmark.p75) return "HIGH";
  return "MEDIUM";
}

function marketingSignal(value: number, benchmark: { p25: number; p75: number }): MarketingEfficiencySignal {
  if (value < benchmark.p25) return "POOR";
  if (value > benchmark.p75) return "STRONG";
  return "OK";
}

function inventorySignal(value: number, benchmark: { p25: number; p75: number }): InventoryHealthSignal {
  if (value < benchmark.p25) return "LOW";
  if (value > benchmark.p75) return "HIGH";
  return "MODERATE";
}

function customerHealthSignal(sku: DerivedSKU, benchmarks: MetricBenchmarks): CustomerHealthSignal {
  if (sku.avg_rating < 4.2 || sku.return_rate_pct > benchmarks.return_rate_pct.p75) return "WEAK";
  if (
    sku.avg_rating >= 4.5 &&
    sku.repeat_purchase_rate_pct > benchmarks.repeat_purchase_rate_pct.p50 &&
    sku.return_rate_pct < benchmarks.return_rate_pct.p50
  ) {
    return "STRONG";
  }
  if (sku.avg_rating >= 4.2 && sku.avg_rating <= 4.49) return "MODERATE";
  return "MODERATE";
}

function potentialSignal(value: number, benchmark: { p25: number; p75: number }): PotentialSignal {
  if (value < benchmark.p25) return "LOW";
  if (value > benchmark.p75) return "HIGH";
  return "MEDIUM";
}

export function assignSignals(sku: DerivedSKU, benchmarks: MetricBenchmarks): Signals {
  return {
    demand: lowMediumHigh(sku.monthly_units, benchmarks.monthly_units),
    profitability: lowMediumHigh(sku.monthly_profit, benchmarks.monthly_profit),
    customerHealth: customerHealthSignal(sku, benchmarks),
    inventoryHealth: inventorySignal(sku.inventory_value, benchmarks.inventory_value),
    marketingEfficiency: marketingSignal(sku.mer, benchmarks.mer)
  };
}

export function classifySKU(sku: DerivedSKU, signals: Signals, benchmarks: MetricBenchmarks): Classification {
  const isZombie =
    sku.monthly_profit < benchmarks.monthly_profit.p25 &&
    signals.demand === "LOW" &&
    (signals.inventoryHealth === "HIGH" || signals.customerHealth === "WEAK" || signals.marketingEfficiency === "POOR");

  if (isZombie) return "ZOMBIE";

  const isHiddenGem =
    sku.potential_signal === "HIGH" &&
    (signals.demand === "LOW" || signals.demand === "MEDIUM") &&
    signals.customerHealth === "STRONG" &&
    signals.marketingEfficiency === "STRONG";

  if (isHiddenGem) return "HIDDEN GEM";

  const isRoiChampion =
    signals.demand === "HIGH" &&
    signals.profitability === "HIGH" &&
    signals.marketingEfficiency === "STRONG" &&
    signals.customerHealth === "STRONG";

  if (isRoiChampion) return "ROI CHAMPION";

  return "WATCHLIST";
}

function buildClassificationTrace(
  sku: DerivedSKU,
  signals: Signals,
  benchmarks: MetricBenchmarks,
  classification: Classification
): DeterministicTrace["classification_trigger_conditions"] {
  const zombie = {
    monthly_profit_below_peer_p25: sku.monthly_profit < benchmarks.monthly_profit.p25,
    demand_low: signals.demand === "LOW",
    has_capital_or_quality_or_efficiency_drag:
      signals.inventoryHealth === "HIGH" || signals.customerHealth === "WEAK" || signals.marketingEfficiency === "POOR",
    triggered: false
  };
  zombie.triggered =
    zombie.monthly_profit_below_peer_p25 && zombie.demand_low && zombie.has_capital_or_quality_or_efficiency_drag;

  const hiddenGem = {
    potential_high: sku.potential_signal === "HIGH",
    demand_low_or_medium: signals.demand === "LOW" || signals.demand === "MEDIUM",
    customer_health_strong: signals.customerHealth === "STRONG",
    mer_strong: signals.marketingEfficiency === "STRONG",
    triggered: false
  };
  hiddenGem.triggered =
    hiddenGem.potential_high && hiddenGem.demand_low_or_medium && hiddenGem.customer_health_strong && hiddenGem.mer_strong;

  const roiChampion = {
    demand_high: signals.demand === "HIGH",
    profitability_high: signals.profitability === "HIGH",
    mer_strong: signals.marketingEfficiency === "STRONG",
    customer_health_strong: signals.customerHealth === "STRONG",
    triggered: false
  };
  roiChampion.triggered =
    roiChampion.demand_high && roiChampion.profitability_high && roiChampion.mer_strong && roiChampion.customer_health_strong;

  return {
    classification,
    zombie,
    hidden_gem: hiddenGem,
    roi_champion: roiChampion,
    watchlist: {
      triggered: classification === "WATCHLIST",
      reason:
        classification === "WATCHLIST"
          ? "No decisive Zombie, Hidden Gem, or ROI Champion rule fully triggered; signals remain mixed."
          : "A decisive classification rule triggered before Watchlist fallback."
    }
  };
}

function buildDeterministicTrace(
  sku: DerivedSKU,
  signals: Signals,
  benchmarks: MetricBenchmarks,
  classification: Classification,
  scope: BenchmarkScope,
  peerSkus: DerivedSKU[]
): DeterministicTrace {
  return {
    benchmark_scope_used: scope.type === "subcategory" ? sku.normalized_subcategory : sku.normalized_category,
    benchmark_scope_type: scope.type,
    benchmark_peer_count: scope.peerCount,
    percentile_values_used: {
      demand_percentile: percentileRank(sku.monthly_units, peerSkus.map((peer) => peer.monthly_units)),
      profitability_percentile: percentileRank(sku.monthly_profit, peerSkus.map((peer) => peer.monthly_profit)),
      margin_percentile: percentileRank(sku.margin_pct, peerSkus.map((peer) => peer.margin_pct)),
      mer_percentile: percentileRank(sku.mer, peerSkus.map((peer) => peer.mer)),
      inventory_percentile: percentileRank(sku.inventory_value, peerSkus.map((peer) => peer.inventory_value)),
      customer_score_percentile: percentileRank(sku.customer_score, peerSkus.map((peer) => peer.customer_score)),
      potential_percentile: percentileRank(sku.potential_score, peerSkus.map((peer) => peer.potential_score)),
      repeat_purchase_percentile: percentileRank(
        sku.repeat_purchase_rate_pct,
        peerSkus.map((peer) => peer.repeat_purchase_rate_pct)
      ),
      return_rate_percentile: percentileRank(sku.return_rate_pct, peerSkus.map((peer) => peer.return_rate_pct))
    },
    signal_inputs: {
      monthly_units: sku.monthly_units,
      monthly_profit: sku.monthly_profit,
      margin_pct: sku.margin_pct,
      mer: sku.mer,
      inventory_value: sku.inventory_value,
      customer_score: sku.customer_score,
      potential_score: sku.potential_score,
      avg_rating: sku.avg_rating,
      repeat_purchase_rate_pct: sku.repeat_purchase_rate_pct,
      return_rate_pct: sku.return_rate_pct,
      thresholds_used: benchmarks,
      signals
    },
    classification_trigger_conditions: buildClassificationTrace(sku, signals, benchmarks, classification)
  };
}

function money(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(value);
}

export function generateReason(sku: DerivedSKU, signals: Signals, classification: Classification): string {
  if (classification === "ZOMBIE") {
    if (signals.inventoryHealth === "HIGH") return `Inventory capital remains blocked at ${money(sku.inventory_value)} despite weak sales velocity.`;
    if (signals.customerHealth === "WEAK") return "Customer quality is weak while demand and profitability sit below peer benchmarks.";
    return "Marketing spend is inefficient on a SKU that is already below peer demand and profitability.";
  }

  if (classification === "HIDDEN GEM") {
    return "Strong customer love and efficient unit economics are not yet translating into category-relative demand.";
  }

  if (classification === "ROI CHAMPION") {
    return "High demand, high profitability, efficient acquisition, and strong customer health make this a proven scale candidate.";
  }

  if (signals.demand === "HIGH" && signals.customerHealth === "WEAK") return "Demand is strong, but returns or ratings create scaling risk.";
  if (signals.profitability === "HIGH" && signals.marketingEfficiency === "POOR") return "Profit exists, but acquisition efficiency is weak enough to watch before adding spend.";
  if (signals.inventoryHealth === "HIGH" && signals.demand !== "HIGH") return "Inventory value is elevated without enough sales velocity to justify more working capital.";
  return "Signals are mixed, so the SKU needs weekly monitoring before aggressive capital allocation.";
}

function recommendedActions(classification: Classification): string[] {
  if (classification === "ZOMBIE") return ["Discontinue", "Reduce inventory", "Stop ads", "Exit weak channels"];
  if (classification === "HIDDEN GEM") return ["Increase marketing allocation", "Improve visibility", "Expand channels", "Prioritize bundles", "Prevent stockouts"];
  if (classification === "ROI CHAMPION") return ["Protect inventory", "Increase ad allocation", "Avoid stockouts", "Expand variants", "Prioritize channel expansion"];
  return ["Monitor weekly", "Optimize pricing", "Investigate reviews", "Test channels", "Improve product experience"];
}

function addChannelExtremes(skus: EnrichedSKU[]): EnrichedSKU[] {
  const bySku = new Map<string, EnrichedSKU[]>();
  for (const sku of skus) bySku.set(sku.sku_id, [...(bySku.get(sku.sku_id) ?? []), sku]);

  return skus.map((sku) => {
    const peers = bySku.get(sku.sku_id) ?? [sku];
    const sorted = [...peers].sort((a, b) => b.monthly_profit - a.monthly_profit);
    return {
      ...sku,
      strongest_channel: sorted[0]?.channel,
      weakest_channel: sorted[sorted.length - 1]?.channel
    };
  });
}

function buildChannelInsights(skus: EnrichedSKU[]): ChannelInsight[] {
  const channels = new Map<string, EnrichedSKU[]>();
  for (const sku of skus) channels.set(sku.channel, [...(channels.get(sku.channel) ?? []), sku]);

  return [...channels.entries()]
    .map(([channel, channelSkus]) => ({
      channel,
      skuCount: channelSkus.length,
      monthlyProfit: channelSkus.reduce((sum, sku) => sum + sku.monthly_profit, 0),
      monthlyUnits: channelSkus.reduce((sum, sku) => sum + sku.monthly_units, 0),
      avgMer: channelSkus.reduce((sum, sku) => sum + sku.mer, 0) / Math.max(channelSkus.length, 1),
      inefficientAdSpendSkus: channelSkus.filter((sku) => sku.signals.marketingEfficiency === "POOR").length,
      zombieCount: channelSkus.filter((sku) => sku.classification === "ZOMBIE").length,
      roiChampionCount: channelSkus.filter((sku) => sku.classification === "ROI CHAMPION").length
    }))
    .sort((a, b) => b.monthlyProfit - a.monthlyProfit);
}

function buildSummary(skus: EnrichedSKU[]) {
  const zombies = skus.filter((sku) => sku.classification === "ZOMBIE");
  const hiddenGems = skus.filter((sku) => sku.classification === "HIDDEN GEM");
  const champions = skus.filter((sku) => sku.classification === "ROI CHAMPION");
  const weakCustomer = skus.filter((sku) => sku.signals.customerHealth === "WEAK");
  const zombieLosses = zombies.reduce((sum, sku) => sum + Math.abs(Math.min(0, sku.monthly_profit)), 0);
  const totalInventory = skus.reduce((sum, sku) => sum + sku.inventory_value, 0);
  const score = Math.round(
    clamp(65 + (champions.length / Math.max(skus.length, 1)) * 35 - (zombies.length / Math.max(skus.length, 1)) * 30 - (weakCustomer.length / Math.max(skus.length, 1)) * 20)
  );

  return {
    totalSkus: skus.length,
    monthlyZombieLosses: zombieLosses,
    zombieCount: zombies.length,
    totalInventoryCapitalBlocked: totalInventory,
    portfolioHealthScore: score,
    topHiddenGems: hiddenGems.sort((a, b) => b.potential_score - a.potential_score).slice(0, 5),
    highestMerSkus: [...skus].sort((a, b) => b.mer - a.mer).slice(0, 5),
    highestInventoryRiskSkus: [...skus].sort((a, b) => b.inventory_value - a.inventory_value).slice(0, 5),
    highestRepeatPurchaseSkus: [...skus].sort((a, b) => b.repeat_purchase_rate_pct - a.repeat_purchase_rate_pct).slice(0, 5),
    weakestCustomerHealthSkus: [...skus].sort((a, b) => a.customer_score - b.customer_score).slice(0, 5)
  };
}

export async function buildPortfolioDataset(): Promise<PortfolioDataset> {
  const raw = await fetchAllSKUs();
  const clean = cleanData(raw);
  const derived = addDerivedMetrics(clean);
  const counts = buildPeerCounts(clean);
  const benchmarksByScope = computeBenchmarks(derived);
  const peerGroups = new Map<string, DerivedSKU[]>();

  for (const sku of derived) {
    const subcategoryKey = `${sku.normalized_category}::${sku.normalized_subcategory}`;
    peerGroups.set(subcategoryKey, [...(peerGroups.get(subcategoryKey) ?? []), sku]);
    peerGroups.set(sku.normalized_category, [...(peerGroups.get(sku.normalized_category) ?? []), sku]);
  }

  const enriched = derived.map((sku) => {
    const scope = selectBenchmarkScope(sku, counts.subcategoryCounts, counts.categoryCounts);
    const benchmarks = benchmarksByScope.get(scope.key) ?? benchmarksByScope.get(sku.normalized_category);
    if (!benchmarks) throw new Error(`Missing benchmark scope for ${sku.sku_id}`);

    const skuWithPotential = {
      ...sku,
      potential_signal: potentialSignal(sku.potential_score, benchmarks.potential_score)
    };
    const signals = assignSignals(skuWithPotential, benchmarks);
    const classification = classifySKU(skuWithPotential, signals, benchmarks);
    const peerSkus = peerGroups.get(scope.key) ?? [skuWithPotential];

    return {
      ...skuWithPotential,
      benchmark_scope: scope,
      benchmarks,
      signals,
      classification,
      deterministic_reason: generateReason(skuWithPotential, signals, classification),
      recommended_actions: recommendedActions(classification),
      deterministic_trace: buildDeterministicTrace(skuWithPotential, signals, benchmarks, classification, scope, peerSkus)
    };
  });

  const skus = addChannelExtremes(enriched);

  return {
    skus,
    summary: buildSummary(skus),
    channelInsights: buildChannelInsights(skus),
    generatedAt: new Date().toISOString(),
    source: raw.length > 0 ? "live-api" : "empty"
  };
}
