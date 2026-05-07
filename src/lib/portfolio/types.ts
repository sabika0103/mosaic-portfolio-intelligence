export type Classification = "ZOMBIE" | "HIDDEN GEM" | "ROI CHAMPION" | "WATCHLIST";
export type TernarySignal = "LOW" | "MEDIUM" | "HIGH";
export type CustomerHealthSignal = "WEAK" | "MODERATE" | "STRONG";
export type MarketingEfficiencySignal = "POOR" | "OK" | "STRONG";
export type InventoryHealthSignal = "LOW" | "MODERATE" | "HIGH";
export type PotentialSignal = "LOW" | "MEDIUM" | "HIGH";

export type BenchmarkScope = {
  type: "subcategory" | "category";
  key: string;
  peerCount: number;
};

export type Percentiles = {
  p25: number;
  p50: number;
  p75: number;
};

export type MetricBenchmarks = Record<string, Percentiles>;

export type RawSKU = Record<string, unknown>;

export type CleanSKU = {
  sku_id: string;
  brand: string;
  category: string;
  subcategory: string;
  normalized_category: string;
  normalized_subcategory: string;
  channel: string;
  margin_pct: number;
  margin_per_unit: number;
  monthly_profit: number;
  monthly_units: number;
  repeat_purchase_rate_pct: number;
  avg_rating: number;
  return_rate_pct: number;
  days_of_inventory: number;
  cogs: number;
  marketing_cost_per_unit: number;
};

export type DerivedSKU = CleanSKU & {
  mer: number;
  inventory_value: number;
  customer_score: number;
  potential_score: number;
  potential_signal: PotentialSignal;
};

export type Signals = {
  demand: TernarySignal;
  profitability: TernarySignal;
  customerHealth: CustomerHealthSignal;
  inventoryHealth: InventoryHealthSignal;
  marketingEfficiency: MarketingEfficiencySignal;
};

export type PercentileValuesUsed = {
  demand_percentile: number;
  profitability_percentile: number;
  margin_percentile: number;
  mer_percentile: number;
  inventory_percentile: number;
  customer_score_percentile: number;
  potential_percentile: number;
  repeat_purchase_percentile: number;
  return_rate_percentile: number;
};

export type SignalInputs = {
  monthly_units: number;
  monthly_profit: number;
  margin_pct: number;
  mer: number;
  inventory_value: number;
  customer_score: number;
  potential_score: number;
  avg_rating: number;
  repeat_purchase_rate_pct: number;
  return_rate_pct: number;
  thresholds_used: MetricBenchmarks;
  signals: Signals;
};

export type ClassificationTriggerConditions = {
  classification: Classification;
  zombie: {
    monthly_profit_below_peer_p25: boolean;
    demand_low: boolean;
    has_capital_or_quality_or_efficiency_drag: boolean;
    triggered: boolean;
  };
  hidden_gem: {
    potential_high: boolean;
    demand_low_or_medium: boolean;
    customer_health_strong: boolean;
    mer_strong: boolean;
    triggered: boolean;
  };
  roi_champion: {
    demand_high: boolean;
    profitability_high: boolean;
    mer_strong: boolean;
    customer_health_strong: boolean;
    triggered: boolean;
  };
  watchlist: {
    triggered: boolean;
    reason: string;
  };
};

export type DeterministicTrace = {
  benchmark_scope_used: string;
  benchmark_scope_type: BenchmarkScope["type"];
  benchmark_peer_count: number;
  percentile_values_used: PercentileValuesUsed;
  signal_inputs: SignalInputs;
  classification_trigger_conditions: ClassificationTriggerConditions;
};

export type EnrichedSKU = DerivedSKU & {
  benchmark_scope: BenchmarkScope;
  benchmarks: MetricBenchmarks;
  signals: Signals;
  classification: Classification;
  deterministic_reason: string;
  recommended_actions: string[];
  deterministic_trace: DeterministicTrace;
  strongest_channel?: string;
  weakest_channel?: string;
};

export type ChannelInsight = {
  channel: string;
  skuCount: number;
  monthlyProfit: number;
  monthlyUnits: number;
  avgMer: number;
  inefficientAdSpendSkus: number;
  zombieCount: number;
  roiChampionCount: number;
};

export type ExecutiveSummary = {
  totalSkus: number;
  monthlyZombieLosses: number;
  zombieCount: number;
  totalInventoryCapitalBlocked: number;
  portfolioHealthScore: number;
  topHiddenGems: EnrichedSKU[];
  highestMerSkus: EnrichedSKU[];
  highestInventoryRiskSkus: EnrichedSKU[];
  highestRepeatPurchaseSkus: EnrichedSKU[];
  weakestCustomerHealthSkus: EnrichedSKU[];
};

export type PortfolioDataset = {
  skus: EnrichedSKU[];
  summary: ExecutiveSummary;
  channelInsights: ChannelInsight[];
  generatedAt: string;
  source: "live-api" | "empty";
};
