import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  HeartHandshake,
  Link2,
  Sparkles,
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
import { toast } from "sonner";

import {
  computeFreshness,
  daysToExpiry,
  randomHash,
  useTraceChain,
} from "@/lib/tracechain-context";
import type { FoodBatch } from "@/lib/tracechain-types";

type TraceableFoodBatch = FoodBatch & {
  onChain?: boolean;
  aiVerification?: {
    verified: boolean;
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

function statusStyle(batch: FoodBatch) {
  const days = daysToExpiry(batch);

  if (batch.rerouted) {
    return {
      border: "border-primary/40",
      accent: "border-l-primary",
      label: "Rerouted",
      tone: "primary" as const,
    };
  }

  if (days < 0) {
    return {
      border: "border-red-200",
      accent: "border-l-red-500",
      label: "Expired",
      tone: "red" as const,
    };
  }

  if (days <= 1) {
    return {
      border: "border-red-200",
      accent: "border-l-red-500",
      label: "Critical",
      tone: "red" as const,
    };
  }

  if (days <= 3) {
    return {
      border: "border-amber-200",
      accent: "border-l-amber-500",
      label: "Near Expiry",
      tone: "amber" as const,
    };
  }

  return {
    border: "border-border",
    accent: "border-l-primary",
    label: "Fresh",
    tone: "fresh" as const,
  };
}

function getRecommendation(batch: FoodBatch, days: number) {
  if (batch.rerouted) {
    return {
      title: "Rescue completed",
      description: `Surplus was rerouted to ${batch.rerouted.ngo}.`,
      tone: "success" as const,
    };
  }

  if (batch.status === "In Transit") {
    return {
      title: "Receive and assess shipment",
      description:
        "Confirm arrival so TraceChain can begin shelf-life monitoring.",
      tone: "neutral" as const,
    };
  }

  if (days < 0) {
    return {
      title: "Remove from normal sale",
      description: `${formatExpiry(days)}. Manual food-safety review is required before any rescue action.`,
      tone: "danger" as const,
    };
  }

  if (days <= 1) {
    return {
      title: "Rescue surplus now",
      description:
        "The batch is at the critical threshold. Reroute eligible surplus to an NGO before expiry.",
      tone: "danger" as const,
    };
  }

  if (days <= 3) {
    return {
      title: "Apply 20% near-expiry discount",
      description:
        "Accelerate sale while the batch is still suitable for consumption.",
      tone: "warning" as const,
    };
  }

  return {
    title: "Continue normal sale",
    description:
      "Freshness is within the normal range. Keep monitoring the expiry window.",
    tone: "success" as const,
  };
}

function Recommendation({
  batch,
  days,
}: {
  batch: FoodBatch;
  days: number;
}) {
  const recommendation = getRecommendation(batch, days);

  const classes = {
    success: "border-emerald-200 bg-emerald-50/70 text-emerald-900",
    warning: "border-amber-200 bg-amber-50/70 text-amber-900",
    danger: "border-red-200 bg-red-50/70 text-red-900",
    neutral: "border-border bg-muted/40 text-foreground",
  }[recommendation.tone];

  return (
    <div className={`rounded-lg border p-3 ${classes}`}>
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="text-xs font-semibold">Smart recommendation</p>
          <p className="mt-0.5 text-xs font-medium">
            {recommendation.title}
          </p>
          <p className="mt-1 text-[11px] opacity-80">
            {recommendation.description}
          </p>
        </div>
      </div>
    </div>
  );
}

export function RetailerPortal() {
  const { batches, updateBatch } = useTraceChain();

  const shelf = batches.filter(
    (batch) =>
      batch.status === "In Transit" ||
      batch.status === "Shelved" ||
      batch.status === "Rerouted to NGO",
  );

  const receiveShipment = (batch: FoodBatch) => {
    updateBatch(batch.id, {
      status: "Shelved",
      retailer: { receivedAt: new Date().toISOString() },
    });

    toast.success(`${batch.name} received on shelf`);
  };

  const reroute = (batch: FoodBatch) => {
    const txHash = randomHash();

    updateBatch(batch.id, {
      status: "Rerouted to NGO",
      rerouted: {
        txHash,
        ngo: "Kechara Food Bank",
        timestamp: new Date().toISOString(),
      },
    });

    toast.success("Surplus rerouted to NGO", {
      description: `Smart contract: ${txHash.slice(0, 10)}…`,
    });
  };

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {shelf.length === 0 && (
        <Card className="sm:col-span-2">
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            No inbound shipments yet.
          </CardContent>
        </Card>
      )}

      {shelf.map((batch) => {
        const style = statusStyle(batch);
        const freshness = computeFreshness(batch);
        const days = daysToExpiry(batch);
        const traceable = asTraceableBatch(batch);

        return (
          <Card
            key={batch.id}
            className={`border ${style.border} border-l-4 ${style.accent} bg-white`}
          >
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 gap-3">
                  <img
                    src={batch.image}
                    className="h-14 w-14 shrink-0 rounded-lg object-cover"
                    alt={batch.name}
                  />

                  <div className="min-w-0">
                    <CardTitle className="truncate text-sm">
                      {batch.name}
                    </CardTitle>

                    <p className="text-xs text-muted-foreground">
                      {batch.weight}kg · {batch.category}
                    </p>

                    <div className="mt-2 flex flex-wrap gap-1.5">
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
                        <Badge
                          variant="outline"
                          className="gap-1 text-[10px]"
                        >
                          <Link2 className="h-3 w-3" />
                          On-chain
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                {style.tone === "red" && (
                  <Badge className="bg-red-500 text-white">
                    <AlertTriangle className="mr-1 h-3 w-3" />
                    {style.label}
                  </Badge>
                )}

                {style.tone === "amber" && (
                  <Badge className="bg-amber-500 text-white">
                    {style.label}
                  </Badge>
                )}

                {style.tone === "fresh" && (
                  <Badge className="bg-primary text-primary-foreground">
                    Fresh
                  </Badge>
                )}

                {style.tone === "primary" && (
                  <Badge variant="secondary">NGO</Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border bg-muted/20 p-3">
                  <div className="text-muted-foreground">Freshness</div>
                  <div className="mt-1 text-lg font-bold text-foreground">
                    {freshness}%
                  </div>
                </div>

                <div className="rounded-lg border bg-muted/20 p-3">
                  <div className="text-muted-foreground">Expiry</div>
                  <div
                    className={`mt-1 text-sm font-bold ${
                      days <= 1
                        ? "text-red-600"
                        : days <= 3
                          ? "text-amber-600"
                          : "text-foreground"
                    }`}
                  >
                    {formatExpiry(days)}
                  </div>
                </div>
              </div>

              <Recommendation batch={batch} days={days} />

              {batch.status === "In Transit" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  onClick={() => receiveShipment(batch)}
                >
                  <Truck className="mr-1 h-4 w-4" />
                  Receive Shipment
                </Button>
              )}

              {batch.status === "Shelved" && days <= 3 && days > 1 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                  20% near-expiry discount applied on POS
                </div>
              )}

              {batch.status === "Shelved" && days >= 0 && days <= 1 && (
                <Button
                  size="sm"
                  className="w-full bg-red-500 hover:bg-red-600"
                  onClick={() => reroute(batch)}
                >
                  <HeartHandshake className="mr-1 h-4 w-4" />
                  Reroute Eligible Surplus to NGO
                </Button>
              )}

              {batch.status === "Shelved" && days < 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-800">
                  Expired stock is blocked from automatic donation. Complete a
                  manual food-safety review first.
                </div>
              )}

              {batch.rerouted && (
                <div className="rounded-lg border border-primary/20 bg-primary/5 p-2 text-xs text-primary">
                  <CheckCircle2 className="mr-1 inline h-3 w-3" />
                  Sent to {batch.rerouted.ngo}
                  <div className="font-mono text-[10px]">
                    Tx: {batch.rerouted.txHash.slice(0, 14)}…
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}