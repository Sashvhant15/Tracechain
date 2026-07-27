import { AlertTriangle, HeartHandshake, Truck, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  computeFreshness,
  daysToExpiry,
  randomHash,
  useTraceChain,
} from "@/lib/tracechain-context";
import type { FoodBatch } from "@/lib/tracechain-types";

function statusStyle(b: FoodBatch) {
  const d = daysToExpiry(b);
  if (b.rerouted) return { border: "border-primary/50 bg-primary/5", label: "Rerouted to NGO", tone: "primary" as const };
  if (d <= 1) return { border: "border-red-500 bg-red-50", label: `${d}d — Reroute Now`, tone: "red" as const };
  if (d <= 3) return { border: "border-amber-500 bg-amber-50", label: `${d}d — 20% Discount`, tone: "amber" as const };
  return { border: "border-border bg-white", label: `${d}d fresh`, tone: "fresh" as const };
}

export function RetailerPortal() {
  const { batches, updateBatch } = useTraceChain();
  const shelf = batches.filter(
    (b) => b.status === "In Transit" || b.status === "Shelved" || b.status === "Rerouted to NGO",
  );

  const receiveShipment = (b: FoodBatch) => {
    updateBatch(b.id, {
      status: "Shelved",
      retailer: { receivedAt: new Date().toISOString() },
    });
    toast.success(`${b.name} received on shelf`);
  };

  const reroute = (b: FoodBatch) => {
    const txHash = randomHash();
    updateBatch(b.id, {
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
      {shelf.map((b) => {
        const style = statusStyle(b);
        const freshness = computeFreshness(b);
        const days = daysToExpiry(b);
        return (
          <Card key={b.id} className={`border-2 ${style.border}`}>
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 gap-3">
                  <img src={b.image} className="h-14 w-14 shrink-0 rounded-md object-cover" alt="" />
                  <div className="min-w-0">
                    <CardTitle className="truncate text-sm">{b.name}</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {b.weight}kg · {b.category}
                    </p>
                  </div>
                </div>
                {style.tone === "red" && (
                  <Badge className="bg-red-500 text-white">
                    <AlertTriangle className="mr-1 h-3 w-3" /> Critical
                  </Badge>
                )}
                {style.tone === "amber" && (
                  <Badge className="bg-amber-500 text-white">Near Expiry</Badge>
                )}
                {style.tone === "fresh" && (
                  <Badge className="bg-primary text-primary-foreground">Fresh</Badge>
                )}
                {style.tone === "primary" && (
                  <Badge variant="secondary">NGO</Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-md bg-white/70 p-2">
                  <div className="text-muted-foreground">Freshness</div>
                  <div className="text-lg font-bold text-foreground">{freshness}%</div>
                </div>
                <div className="rounded-md bg-white/70 p-2">
                  <div className="text-muted-foreground">Days to Expiry</div>
                  <div className={`text-lg font-bold ${days <= 1 ? "text-red-600" : days <= 3 ? "text-amber-600" : "text-foreground"}`}>
                    {days}
                  </div>
                </div>
              </div>

              {b.status === "In Transit" && (
                <Button size="sm" variant="outline" className="w-full" onClick={() => receiveShipment(b)}>
                  <Truck className="mr-1 h-4 w-4" /> Receive Shipment
                </Button>
              )}
              {b.status === "Shelved" && days <= 3 && days > 1 && (
                <div className="rounded-md bg-amber-100 p-2 text-xs text-amber-900">
                  Auto-discount 20% applied on POS
                </div>
              )}
              {b.status === "Shelved" && days <= 1 && (
                <Button
                  size="sm"
                  className="w-full bg-red-500 hover:bg-red-600"
                  onClick={() => reroute(b)}
                >
                  <HeartHandshake className="mr-1 h-4 w-4" /> Reroute Surplus to NGO
                </Button>
              )}
              {b.rerouted && (
                <div className="rounded-md bg-primary/10 p-2 text-xs text-primary">
                  <CheckCircle2 className="mr-1 inline h-3 w-3" />
                  Sent to {b.rerouted.ngo}
                  <div className="font-mono text-[10px]">Tx: {b.rerouted.txHash.slice(0, 14)}…</div>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}