"use client";

import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  type ChartOptions,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip
} from "chart.js";
import { Bar } from "react-chartjs-2";
import type { EnrichedSKU, PortfolioDataset } from "@/lib/portfolio/types";

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Tooltip, Legend);

const mutedGrid = "rgba(17, 24, 39, 0.08)";
const textColor = "#334155";

const chartOptions: ChartOptions<"bar"> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      labels: {
        boxWidth: 9,
        boxHeight: 9,
        color: textColor,
        font: { size: 11 }
      }
    },
    tooltip: {
      backgroundColor: "#0f172a",
      padding: 10,
      titleFont: { size: 12 },
      bodyFont: { size: 12 }
    }
  },
  scales: {
    x: {
      grid: { display: false },
      ticks: { color: textColor, font: { size: 11 } }
    },
    y: {
      grid: { color: mutedGrid },
      ticks: { color: textColor, font: { size: 11 } }
    }
  }
};

function topByMetric(skus: EnrichedSKU[], metric: keyof EnrichedSKU) {
  return [...skus]
    .sort((a, b) => Number(b[metric]) - Number(a[metric]))
    .slice(0, 8);
}

export function PortfolioCharts({ dataset }: { dataset: PortfolioDataset }) {
  const classificationCounts = ["ZOMBIE", "HIDDEN GEM", "ROI CHAMPION", "WATCHLIST"].map(
    (label) => dataset.skus.filter((sku) => sku.classification === label).length
  );
  const inventoryRisk = topByMetric(dataset.skus, "inventory_value");
  const channels = dataset.channelInsights.slice(0, 8);

  return (
    <section className="section-grid two">
      <div className="panel">
        <div className="panel-heading">
          <span>Portfolio Risk Overview</span>
          <small>Decision classes only</small>
        </div>
        <div className="chart-box">
          <Bar
            options={chartOptions}
            data={{
              labels: ["Zombies", "Hidden Gems", "ROI Champions", "Watchlist"],
              datasets: [
                {
                  label: "SKU count",
                  data: classificationCounts,
                  backgroundColor: ["#991b1b", "#0369a1", "#166534", "#92400e"],
                  borderRadius: 4
                }
              ]
            }}
          />
        </div>
      </div>
      <div className="panel">
        <div className="panel-heading">
          <span>Inventory Capital Risk</span>
          <small>Top blocked capital</small>
        </div>
        <div className="chart-box">
          <Bar
            options={chartOptions}
            data={{
              labels: inventoryRisk.map((sku) => sku.sku_id),
              datasets: [
                {
                  label: "Inventory value",
                  data: inventoryRisk.map((sku) => sku.inventory_value),
                  backgroundColor: "#475569",
                  borderRadius: 4
                }
              ]
            }}
          />
        </div>
      </div>
      <div className="panel wide">
        <div className="panel-heading">
          <span>Channel Intelligence</span>
          <small>Profitability and inefficient ad spend</small>
        </div>
        <div className="chart-box">
          <Bar
            options={chartOptions}
            data={{
              labels: channels.map((item) => item.channel),
              datasets: [
                {
                  label: "Monthly profit",
                  data: channels.map((item) => item.monthlyProfit),
                  backgroundColor: "#0f766e",
                  borderRadius: 4
                },
                {
                  label: "Poor MER SKUs",
                  data: channels.map((item) => item.inefficientAdSpendSkus),
                  backgroundColor: "#b45309",
                  borderRadius: 4
                }
              ]
            }}
          />
        </div>
      </div>
    </section>
  );
}
