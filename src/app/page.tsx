import { Dashboard } from "@/components/Dashboard";
import { buildPortfolioDataset } from "@/lib/portfolio/pipeline";

export const dynamic = "force-dynamic";

export default async function Home() {
  const dataset = await buildPortfolioDataset();
  return <Dashboard dataset={dataset} />;
}
