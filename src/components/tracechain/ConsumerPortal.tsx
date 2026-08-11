import { useState } from "react";
import {
  BadgeCheck,
  CheckCircle2,
  Leaf,
  Link2,
  MapPin,
  ScanLine,
  Sprout,
  Store,
  Truck,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { daysToExpiry, useTraceChain } from "@/lib/tracechain-context";
import type { FoodBatch } from "@/lib/tracechain-types";

type TraceableFoodBatch = FoodBatch & {
  onChain?: boolean;
  aiVerification?: {
    verified: boolean;
    confidence?: number;
    qualityGrade?: string;
  };
};

function asTraceableBatch(batch: FoodBatch): TraceableFoodBatch {
  return batch as TraceableFoodBatch;
}

function formatExpiry(days: number): string {
  if (days < 0) {
    const overdue = Math.abs(days);
    return `Expired ${overdue} ${overdue === 1 ? "day" : "days"} ago`;
  }

  if (days === 0) {
    return "Expires today";
  }

  if (days === 1) {
    return "1 day left";
  }

  return `${days} days left`;
}

function TrustBadges({ batch }: { batch: FoodBatch }) {
  const traceable = asTraceableBatch(batch);

  return (
    <div className="flex flex-wrap gap-1.5">
      {traceable.aiVerification?.verified && (
        <Badge
          variant="secondary"
          className="gap-1 bg-emerald-50 text-[10px] text-emerald-700"
        >
          <BadgeCheck className="h-3 w-3" />
          AI Verified
        </Badge>
      )}

      {!!batch.hash && (
        <Badge variant="outline" className="gap-1 text-[10px]">
          <Link2 className="h-3 w-3" />
          On-chain
        </Badge>
      )}
    </div>
  );
}

export function ConsumerPortal() {
  const { batches } = useTraceChain();
  const [selected, setSelected] = useState<FoodBatch | null>(null);

  if (selected) {
    return (
      <Provenance
        batch={selected}
        onBack={() => setSelected(null)}
      />
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Verify a Food Batch</CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="relative flex h-40 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-primary/40 bg-slate-900 text-white">
          <ScanLine className="mr-2 h-6 w-6 opacity-70" />
          <span className="text-sm opacity-80">
            Tap a batch below to scan
          </span>
        </div>

        <div className="grid gap-2">
          {batches.map((batch) => (
            <button
              key={batch.id}
              onClick={() => setSelected(batch)}
              className="flex items-center gap-3 rounded-xl border border-border p-2 text-left transition-colors hover:border-primary"
            >
              <img
                src={batch.image}
                className="h-12 w-12 rounded-md object-cover"
                alt={batch.name}
              />

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {batch.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {batch.id}
                </p>
                <div className="mt-1.5">
                  <TrustBadges batch={batch} />
                </div>
              </div>

              <Badge variant="secondary">
                {batch.status.split(" ")[0]}
              </Badge>
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function Node({
  icon,
  title,
  children,
  done = true,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
  done?: boolean;
}) {
  return (
    <div className="relative flex gap-3 pb-5 last:pb-0">
      <div className="flex flex-col items-center">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
          {icon}
        </div>
        <div className="mt-1 w-px flex-1 bg-primary/30" />
      </div>

      <div className="min-w-0 flex-1 pt-1">
        <div className="flex items-center gap-2">
          <h4 className="text-sm font-semibold">{title}</h4>
          {done && (
            <CheckCircle2 className="h-4 w-4 text-primary" />
          )}
        </div>

        <div className="mt-1 text-xs text-muted-foreground">
          {children}
        </div>
      </div>
    </div>
  );
}

function Provenance({
  batch,
  onBack,
}: {
  batch: FoodBatch;
  onBack: () => void;
}) {
  const days = daysToExpiry(batch);
  const co2 = (batch.weight * 0.4).toFixed(1);
  const waste = batch.rerouted
    ? batch.weight
    : (batch.weight * 0.15).toFixed(1);

  const traceable = asTraceableBatch(batch);

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack}>
        ← Back to scanner
      </Button>

      <Card>
        <CardHeader className="pb-2">
          <div className="flex gap-3">
            <img
              src={batch.image}
              className="h-16 w-16 rounded-lg object-cover"
              alt={batch.name}
            />

            <div className="min-w-0 flex-1">
              <CardTitle className="truncate text-base">
                {batch.name}
              </CardTitle>

              <p className="text-xs text-muted-foreground">
                {batch.weight}kg · {batch.category}
              </p>

              <div className="mt-2">
                <TrustBadges batch={batch} />
              </div>

              <p className="mt-2 break-all font-mono text-[10px] text-muted-foreground">
                {batch.hash.slice(0, 26)}…
              </p>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {traceable.aiVerification?.verified && (
            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                <BadgeCheck className="h-4 w-4" />
                AI quality verification passed
              </div>

              {(traceable.aiVerification.confidence !== undefined ||
                traceable.aiVerification.qualityGrade) && (
                <p className="mt-1 text-[11px] text-emerald-800/80">
                  {traceable.aiVerification.confidence !== undefined &&
                    `${(traceable.aiVerification.confidence * 100).toFixed(1)}% confidence`}
                  {traceable.aiVerification.confidence !== undefined &&
                    traceable.aiVerification.qualityGrade &&
                    " · "}
                  {traceable.aiVerification.qualityGrade &&
                    `Grade ${traceable.aiVerification.qualityGrade}`}
                </p>
              )}
            </div>
          )}

          <Node
            icon={<Sprout className="h-4 w-4" />}
            title="Origin Farm"
          >
            <div className="flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              {batch.location}
            </div>
            Harvested{" "}
            {new Date(batch.harvestDate).toLocaleDateString()}
          </Node>

          <Node
            icon={<Truck className="h-4 w-4" />}
            title="Logistics Transit"
            done={!!batch.transit}
          >
            {batch.transit ? (
              <>
                → {batch.transit.destination} ·{" "}
                {batch.transit.temperature}°C cold-chain
                <div className="font-mono text-[10px]">
                  Tx: {batch.transit.txHash.slice(0, 18)}…
                </div>
              </>
            ) : (
              "Awaiting handshake"
            )}
          </Node>

          <Node
            icon={<Store className="h-4 w-4" />}
            title="Retailer & Expiry"
            done={!!batch.retailer || !!batch.rerouted}
          >
            {batch.retailer && (
              <>
                Shelved{" "}
                {new Date(
                  batch.retailer.receivedAt,
                ).toLocaleDateString()}{" "}
                ·{" "}
              </>
            )}

            <span
              className={
                days <= 1
                  ? "font-medium text-red-600"
                  : days <= 3
                    ? "font-medium text-amber-600"
                    : ""
              }
            >
              {formatExpiry(days)}
            </span>

            {batch.rerouted && (
              <div className="mt-1 text-primary">
                Rerouted to {batch.rerouted.ngo}
              </div>
            )}
          </Node>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">
            Environmental Impact
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-primary/10 p-3">
              <div className="text-xs text-muted-foreground">
                CO₂ Saved
              </div>
              <div className="text-xl font-bold text-primary">
                {co2} kg
              </div>
            </div>

            <div className="rounded-lg bg-accent/20 p-3">
              <div className="text-xs text-muted-foreground">
                Waste Prevented
              </div>
              <div className="text-xl font-bold text-foreground">
                {waste} kg
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge className="bg-primary text-primary-foreground">
              <Leaf className="mr-1 h-3 w-3" />
              UN SDG 12
            </Badge>

            <Badge className="bg-primary text-primary-foreground">
              UN SDG 2 — Zero Hunger
            </Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}