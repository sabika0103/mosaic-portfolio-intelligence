"use client";

import { ArrowDownUp, Search, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import { PortfolioCharts } from "./PortfolioCharts";
import type { Classification, EnrichedSKU, PortfolioDataset } from "@/lib/portfolio/types";

type SortKey =
  | "monthly_profit"
  | "monthly_units"
  | "margin_pct"
  | "mer"
  | "customer_score"
  | "inventory_value"
  | "repeat_purchase_rate_pct";

const classifications: Array<Classification | "ALL"> = ["ALL", "ZOMBIE", "HIDDEN GEM", "ROI CHAMPION", "WATCHLIST"];

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(value);
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);
}

function formatDecimal(value: number, digits = 1) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: digits }).format(value);
}

function unique(items: string[]): string[] {
  return [...new Set(items)].sort();
}

function classNameForClassification(classification: Classification) {
  return `badge classification ${classification.toLowerCase().replace(/\s/g, "-")}`;
}

function signalClass(signal: string) {
  return `signal ${signal.toLowerCase().replace(/\s/g, "-")}`;
}

function SummaryList({ title, items, metric }: { title: string; items: EnrichedSKU[]; metric: (sku: EnrichedSKU) => string }) {
  return (
    <div className="insight-list">
      <div className="panel-heading compact">
        <span>{title}</span>
      </div>
      {items.length === 0 ? (
        <p className="empty-copy">No SKUs currently meet this decision pattern.</p>
      ) : (
        items.map((sku) => (
          <div className="insight-row" key={`${title}-${sku.sku_id}-${sku.channel}`}>
            <div>
              <strong>{sku.sku_id}</strong>
              <span>
                {sku.brand} | {sku.channel}
              </span>
            </div>
            <b>{metric(sku)}</b>
          </div>
        ))
      )}
    </div>
  );
}

export function Dashboard({ dataset }: { dataset: PortfolioDataset }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("ALL");
  const [channel, setChannel] = useState("ALL");
  const [classification, setClassification] = useState<Classification | "ALL">("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("monthly_profit");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");

  const categories = useMemo(() => ["ALL", ...unique(dataset.skus.map((sku) => sku.normalized_category))], [dataset.skus]);
  const channels = useMemo(() => ["ALL", ...unique(dataset.skus.map((sku) => sku.channel))], [dataset.skus]);

  const filteredSkus = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return dataset.skus
      .filter((sku) => {
        const matchesSearch =
          normalizedQuery.length === 0 ||
          [
            sku.sku_id,
            sku.brand,
            sku.category,
            sku.subcategory,
            sku.normalized_category,
            sku.normalized_subcategory,
            sku.channel,
            sku.deterministic_reason
          ]
            .join(" ")
            .toLowerCase()
            .includes(normalizedQuery);
        return (
          matchesSearch &&
          (category === "ALL" || sku.normalized_category === category) &&
          (channel === "ALL" || sku.channel === channel) &&
          (classification === "ALL" || sku.classification === classification)
        );
      })
      .sort((a, b) => {
        const direction = sortDirection === "desc" ? -1 : 1;
        return (Number(a[sortKey]) - Number(b[sortKey])) * direction;
      });
  }, [category, channel, classification, dataset.skus, query, sortDirection, sortKey]);

  const visible = filteredSkus.slice(0, 120);

  function updateSort(key: SortKey) {
    if (sortKey === key) {
      setSortDirection((current) => (current === "desc" ? "asc" : "desc"));
      return;
    }
    setSortKey(key);
    setSortDirection("desc");
  }

  return (
    <main className="dashboard-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Mosaic Wellness | Portfolio OS</p>
          <h1>Product Portfolio Intelligence</h1>
          <p className="subhead">
            Deterministic SKU truth for kill, scale, and monitor decisions across channels.
          </p>
        </div>
        <div className="status-block">
          <span>{dataset.source === "live-api" ? "Live API" : "No API records"}</span>
          <strong>{formatNumber(dataset.summary.totalSkus)} SKUs</strong>
          <small>Updated {new Date(dataset.generatedAt).toLocaleString("en-IN")}</small>
        </div>
      </header>

      <section className="summary-grid">
        <div className="summary-card urgent">
          <span>Zombie Monthly Losses</span>
          <strong>{formatMoney(dataset.summary.monthlyZombieLosses)}</strong>
          <small>{dataset.summary.zombieCount} SKUs require capital-release review</small>
        </div>
        <div className="summary-card">
          <span>Inventory Capital Blocked</span>
          <strong>{formatMoney(dataset.summary.totalInventoryCapitalBlocked)}</strong>
          <small>Estimated from days of inventory, units, and COGS</small>
        </div>
        <div className="summary-card">
          <span>Decision Focus</span>
          <strong>{formatNumber(filteredSkus.length)}</strong>
          <small>SKUs in current operating view</small>
        </div>
      </section>

      <section className="section-grid five">
        <SummaryList
          title="Top Hidden Gem Opportunities"
          items={dataset.summary.topHiddenGems}
          metric={(sku) => `${sku.potential_score}/100`}
        />
        <SummaryList title="Highest MER SKUs" items={dataset.summary.highestMerSkus} metric={(sku) => `${formatDecimal(sku.mer, 2)}x`} />
        <SummaryList
          title="Highest Repeat Purchase"
          items={dataset.summary.highestRepeatPurchaseSkus}
          metric={(sku) => `${formatDecimal(sku.repeat_purchase_rate_pct)}%`}
        />
        <SummaryList
          title="Highest Inventory Risk"
          items={dataset.summary.highestInventoryRiskSkus}
          metric={(sku) => formatMoney(sku.inventory_value)}
        />
        <SummaryList
          title="Weakest Customer Health"
          items={dataset.summary.weakestCustomerHealthSkus}
          metric={(sku) => `${sku.customer_score}/100`}
        />
      </section>

      <PortfolioCharts dataset={dataset} />

      <section className="tabs-row">
        {classifications.map((item) => (
          <button
            className={classification === item ? "tab active" : "tab"}
            key={item}
            onClick={() => setClassification(item)}
            type="button"
          >
            {item}
            <span>
              {item === "ALL" ? dataset.skus.length : dataset.skus.filter((sku) => sku.classification === item).length}
            </span>
          </button>
        ))}
      </section>

      <section className="table-panel">
        <div className="table-toolbar">
          <div>
            <p className="eyebrow">SKU Intelligence Table</p>
            <h2>Deterministic Operating View</h2>
          </div>
          <div className="controls">
            <label className="search-field">
              <Search size={15} />
              <input placeholder="Search SKU, brand, category, reason" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <label className="select-field">
              <SlidersHorizontal size={14} />
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                {categories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="select-field">
              <SlidersHorizontal size={14} />
              <select value={channel} onChange={(event) => setChannel(event.target.value)}>
                {channels.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Brand</th>
                <th>Category</th>
                <th>Channel</th>
                <th>
                  <button onClick={() => updateSort("monthly_profit")} type="button">
                    Monthly Profit <ArrowDownUp size={12} />
                  </button>
                </th>
                <th>
                  <button onClick={() => updateSort("monthly_units")} type="button">
                    Units <ArrowDownUp size={12} />
                  </button>
                </th>
                <th>
                  <button onClick={() => updateSort("margin_pct")} type="button">
                    Margin % <ArrowDownUp size={12} />
                  </button>
                </th>
                <th>
                  <button onClick={() => updateSort("mer")} type="button">
                    MER <ArrowDownUp size={12} />
                  </button>
                </th>
                <th>
                  <button onClick={() => updateSort("customer_score")} type="button">
                    Customer <ArrowDownUp size={12} />
                  </button>
                </th>
                <th>
                  <button onClick={() => updateSort("inventory_value")} type="button">
                    Inventory <ArrowDownUp size={12} />
                  </button>
                </th>
                <th>Signals</th>
                <th>Classification</th>
                <th>Trace</th>
                <th>Reason</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((sku) => (
                <tr key={`${sku.sku_id}-${sku.channel}`}>
                  <td>
                    <strong>{sku.sku_id}</strong>
                    <span>{sku.normalized_subcategory}</span>
                  </td>
                  <td>{sku.brand}</td>
                  <td>
                    {sku.normalized_category}
                    <span className="benchmark-note">
                      {sku.benchmark_scope.type} | {sku.benchmark_scope.peerCount} peers
                    </span>
                  </td>
                  <td>
                    {sku.channel}
                    <span className="benchmark-note">
                      Best: {sku.strongest_channel ?? sku.channel} | Weak: {sku.weakest_channel ?? sku.channel}
                    </span>
                  </td>
                  <td>{formatMoney(sku.monthly_profit)}</td>
                  <td>{formatNumber(sku.monthly_units)}</td>
                  <td>{formatDecimal(sku.margin_pct)}%</td>
                  <td>{formatDecimal(sku.mer, 2)}x</td>
                  <td>{sku.customer_score}/100</td>
                  <td>{formatMoney(sku.inventory_value)}</td>
                  <td>
                    <div className="signal-stack">
                      <span className={signalClass(sku.signals.demand)}>Demand {sku.signals.demand}</span>
                      <span className={signalClass(sku.signals.customerHealth)}>Customer {sku.signals.customerHealth}</span>
                      <span className={signalClass(sku.signals.marketingEfficiency)}>MER {sku.signals.marketingEfficiency}</span>
                    </div>
                  </td>
                  <td>
                    <span className={classNameForClassification(sku.classification)}>{sku.classification}</span>
                  </td>
                  <td className="trace-cell">
                    <span>Scope: {sku.deterministic_trace.benchmark_scope_used}</span>
                    <span>
                      D{sku.deterministic_trace.percentile_values_used.demand_percentile} | P
                      {sku.deterministic_trace.percentile_values_used.profitability_percentile} | Pot
                      {sku.deterministic_trace.percentile_values_used.potential_percentile}
                    </span>
                    <span>
                      Trigger:{" "}
                      {sku.classification === "ZOMBIE"
                        ? String(sku.deterministic_trace.classification_trigger_conditions.zombie.triggered)
                        : sku.classification === "HIDDEN GEM"
                          ? String(sku.deterministic_trace.classification_trigger_conditions.hidden_gem.triggered)
                          : sku.classification === "ROI CHAMPION"
                            ? String(sku.deterministic_trace.classification_trigger_conditions.roi_champion.triggered)
                            : "fallback"}
                    </span>
                  </td>
                  <td className="reason-cell">{sku.deterministic_reason}</td>
                  <td className="action-cell">{sku.recommended_actions.slice(0, 2).join(" | ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          Showing {formatNumber(visible.length)} of {formatNumber(filteredSkus.length)} matching SKUs.
        </div>
      </section>

    </main>
  );
}
