import { OwnerDashboard } from "@/components/tracking/dashboard";
import { getOwner } from "@/lib/auth/auth.server";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ChevronRight,
  CircuitBoard,
  DollarSign,
  ShieldCheck,
  Tag,
  Wallet,
  Zap,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeading } from "@/components/layout/page-heading";
import { BudgetChart } from "@/components/dashboard/budget-chart";
import { BuildList } from "@/components/dashboard/build-list";
import { DealList } from "@/components/dashboard/deal-list";
import { budgetItems, budgetRemaining, demoBudget } from "@/config/demo";
import { formatCents } from "@/lib/validation/money";

export const metadata: Metadata = { title: "Dashboard" };

export default async function Dashboard() {
  if (await getOwner())
    return (
      <>
        <PageHeading
          title="Dashboard"
          description="Your builds, hardware, and purchase records."
          actions={
            <div className="draft-controls">
              <Button asChild>
                <Link href="/builder/shopping">Shopping Plan</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/builds">Resume saved build</Link>
              </Button>
            </div>
          }
        />
        <OwnerDashboard />
      </>
    );
  return (
    <>
      <PageHeading
        title="Dashboard"
        description="Your PC building workspace."
      />
      <section className="dashboard-start" aria-labelledby="hero-title">
        <div>
          <h2 id="hero-title">Plan your next PC</h2>
          <p>Pick your parts, check compatibility, and track what you spend.</p>
        </div>
        <div className="part-actions">
          <Button asChild>
            <Link href="/builder">
              Build with AI <ArrowRight size={17} />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/catalog">Browse Hardware</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/deals">Find Deals</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/builder/manual">Build manually</Link>
          </Button>
        </div>
      </section>
      <div className="dashboard-grid">
        <Card
          className="dashboard-panel"
          id="builds"
          aria-labelledby="builds-title"
        >
          <header className="panel-heading">
            <div>
              <h2 id="builds-title">
                <CircuitBoard size={18} /> Saved builds
              </h2>
              <p>Example configurations in your workspace</p>
            </div>
            <Link href="/compare" className="section-link">
              View builds <ChevronRight size={15} />
            </Link>
          </header>
          <BuildList />
        </Card>
        <Card
          className="dashboard-panel"
          id="budget"
          aria-labelledby="budget-title"
        >
          <header className="panel-heading">
            <div>
              <h2 id="budget-title">
                <Wallet size={18} /> Budget overview
              </h2>
              <p>{demoBudget.name} · sample estimate</p>
            </div>
          </header>
          <div className="budget-content">
            <BudgetChart
              percentage={Math.round(
                (demoBudget.priceCents / demoBudget.budgetCents) * 100,
              )}
            />
            <dl className="budget-legend">
              {budgetItems.map(({ label, cents, color }) => (
                <div key={label}>
                  <dt>
                    <span style={{ backgroundColor: color }} />
                    {label}
                  </dt>
                  <dd>{formatCents(cents)}</dd>
                </div>
              ))}
              <div>
                <dt>
                  <span className="legend-track" />
                  Remaining
                </dt>
                <dd>{formatCents(budgetRemaining)}</dd>
              </div>
            </dl>
          </div>
          <div className="budget-total">
            <span>
              <DollarSign size={15} /> Estimated parts total
            </span>
            <strong>{formatCents(demoBudget.priceCents)}</strong>
          </div>
        </Card>
        <Card
          className="dashboard-panel"
          id="deals"
          aria-labelledby="deals-title"
        >
          <header className="panel-heading">
            <div>
              <h2 id="deals-title">
                <Tag size={18} /> Recent deals
              </h2>
              <p>Illustrative prices and shipping</p>
            </div>
            <Link href="/deals" className="section-link">
              View deals <ChevronRight size={15} />
            </Link>
          </header>
          <DealList />
        </Card>
        <div className="secondary-panels">
          <Card
            className="dashboard-panel status-panel"
            aria-labelledby="compatibility-title"
          >
            <header className="panel-heading">
              <div>
                <h2 id="compatibility-title">
                  <ShieldCheck size={18} /> Compatibility status
                </h2>
                <p>Illustrative checks across saved builds</p>
              </div>
              <Link
                className="section-link section-icon"
                href="/compatibility"
                aria-label="Open compatibility checker"
              >
                <ChevronRight size={19} />
              </Link>
            </header>
            <div className="status-badges">
              <Badge tone="green">1 Sample compatible</Badge>
              <Badge tone="amber">1 Review needed</Badge>
              <Badge>1 Draft</Badge>
            </div>
          </Card>
          <Card
            className="dashboard-panel status-panel"
            id="usage"
            aria-labelledby="usage-title"
          >
            <header className="panel-heading">
              <div>
                <h2 id="usage-title">
                  <Zap size={18} /> API usage
                </h2>
                <p>0 AI requests · 0 retailer requests</p>
              </div>
              <Badge>Providers off</Badge>
            </header>
          </Card>
        </div>
      </div>
    </>
  );
}
