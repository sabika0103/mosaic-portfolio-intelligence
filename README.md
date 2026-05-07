# Mosaic Portfolio Intelligence

Production-quality Product Portfolio Intelligence Dashboard for Mosaic Wellness category heads.

## Architecture

The app separates deterministic portfolio truth from AI interpretation:

- `src/lib/portfolio/pipeline.ts` fetches all SKU pages, cleans data, computes derived metrics, assigns signals, classifies SKUs, generates reasons, and builds executive/channel summaries.
- `src/lib/portfolio/benchmarks.ts` owns percentile benchmarking and the peer hierarchy: subcategory peers first, category fallback when subcategory peer count is below 15.
- `src/lib/portfolio/ai-prompts.ts` contains AI prompt structures. AI receives enriched deterministic outputs only and must not calculate metrics, percentiles, signals, or classifications.
- `src/components/*` renders the operating dashboard and does not recalculate SKU truth.

Every enriched SKU includes `deterministic_trace`:

- `benchmark_scope_used`
- `percentile_values_used`
- `signal_inputs`
- `classification_trigger_conditions`

This keeps every decision auditable and gives AI summaries deterministic evidence to cite instead of unsupported reasoning.

## Deterministic Logic

Signals use category/subcategory-relative percentiles:

- Demand: `monthly_units` against P25/P75.
- Profitability: `monthly_profit` against P25/P75.
- Marketing Efficiency: `MER = margin_per_unit / marketing_cost_per_unit` against P25/P75.
- Inventory Health: `inventory_value = (days_of_inventory / 30) * monthly_units * cogs` against P25/P75.
- Potential Score: weighted percentile score from `margin_pct`, `customer_score`, `MER`, and `monthly_profit`, then benchmarked against P25/P75.

Taxonomy is normalized during cleaning:

- `category` is normalized into `normalized_category`.
- `subcategory` and `sub_category` are normalized into `normalized_subcategory`.
- Missing subcategory values fall back to `Unknown`.
- Benchmarking, percentile computation, and peer grouping use only normalized taxonomy fields.

Customer health applies operational ecommerce standards:

- Strong: rating >= 4.5, repeat rate above peer median, return rate below peer median.
- Moderate: rating between 4.2 and 4.49.
- Weak: rating below 4.2 or return rate above peer P75.

## Run

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.
