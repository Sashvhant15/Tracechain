import { useState } from "react";
import {
  BadgeCheck,
  Camera,
  Link2,
  Package,
  ScanLine,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

import { randomHash, useTraceChain } from "@/lib/tracechain-context";
import type { FoodBatch } from "@/lib/tracechain-types";

type TraceableFoodBatch = FoodBatch & {
  aiVerification?: {
    verified: boolean;
  };
};

function asTraceableBatch(batch: FoodBatch): TraceableFoodBatch {
  return batch as TraceableFoodBatch;
}

function TrustBadges({ batch }: { batch: FoodBatch }) {
  const traceable = asTraceableBatch(batch);

  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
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

export function LogisticsPortal() {
  const { batches, updateBatch } = useTraceChain();

  const [scanned, setScanned] = useState<FoodBatch | null>(null);
  const [scanning, setScanning] = useState(false);
  const [temp, setTemp] = useState("4");
  const [destination, setDestination] = useState("");

  const readyBatches = batches.filter(
    (batch) => batch.status === "Harvested / Ready for Transit",
  );

  const inTransit = batches.filter(
    (batch) => batch.status === "In Transit",
  );

  const simulateScan = (batch?: FoodBatch) => {
    const target = batch ?? readyBatches[0];

    if (!target) {
      toast.error("No batches available to scan");
      return;
    }

    setScanning(true);

    setTimeout(() => {
      setScanning(false);
      setScanned(target);
    }, 1200);
  };

  const signHandshake = () => {
    if (!scanned) {
      return;
    }

    if (!destination) {
      toast.error("Enter next destination");
      return;
    }

    const txHash = randomHash();

    updateBatch(scanned.id, {
      status: "In Transit",
      transit: {
        temperature: Number(temp),
        departure: new Date().toISOString(),
        destination,
        txHash,
        timestamp: new Date().toISOString(),
      },
    });

    toast.success("Custody transferred on-chain", {
      description: `Tx: ${txHash.slice(0, 10)}…${txHash.slice(-4)}`,
    });

    setScanned(null);
    setDestination("");
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">QR Scanner</CardTitle>
        </CardHeader>

        <CardContent className="space-y-3">
          <div className="relative flex h-56 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-primary/40 bg-slate-900">
            <div className="pointer-events-none absolute inset-6 rounded-lg border-2 border-primary/70" />

            {scanning && (
              <div className="scan-line absolute left-6 right-6 h-1 bg-primary shadow-[0_0_20px_4px_var(--primary)]" />
            )}

            <div className="text-center text-white">
              <Camera className="mx-auto mb-2 h-10 w-10 opacity-60" />
              <p className="text-xs opacity-70">
                {scanning ? "Scanning…" : "Point camera at batch QR"}
              </p>
            </div>
          </div>

          <Button className="w-full" onClick={() => simulateScan()}>
            <ScanLine className="mr-2 h-4 w-4" />
            Simulate Scan
          </Button>

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">
              Ready for pickup
            </p>

            {readyBatches.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No batches are ready.
              </p>
            )}

            {readyBatches.map((batch) => (
              <button
                key={batch.id}
                onClick={() => simulateScan(batch)}
                className="flex w-full items-center gap-2 rounded-xl border border-border p-2 text-left transition hover:border-primary"
              >
                <img
                  src={batch.image}
                  className="h-10 w-10 rounded-md object-cover"
                  alt={batch.name}
                />

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{batch.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {batch.id}
                  </p>
                  <TrustBadges batch={batch} />
                </div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            In Transit ({inTransit.length})
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-2">
          {inTransit.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No shipments in transit.
            </p>
          )}

          {inTransit.map((batch) => (
            <div
              key={batch.id}
              className="rounded-xl border border-border p-3"
            >
              <div className="flex items-start gap-2">
                <Package className="mt-0.5 h-4 w-4 text-primary" />

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {batch.name}
                  </p>

                  {batch.transit && (
                    <div className="mt-1 text-xs text-muted-foreground">
                      → {batch.transit.destination} ·{" "}
                      {batch.transit.temperature}°C
                      <div className="font-mono text-[10px]">
                        Tx: {batch.transit.txHash.slice(0, 14)}…
                      </div>
                    </div>
                  )}

                  <TrustBadges batch={batch} />
                </div>

                <Badge className="bg-primary text-primary-foreground">
                  In Transit
                </Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog
        open={!!scanned}
        onOpenChange={(open) => !open && setScanned(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Handshake Verification</DialogTitle>
          </DialogHeader>

          {scanned && (
            <div className="space-y-3">
              <div className="flex gap-3 rounded-lg bg-muted/40 p-3">
                <img
                  src={scanned.image}
                  className="h-16 w-16 rounded-md object-cover"
                  alt={scanned.name}
                />

                <div className="min-w-0 text-sm">
                  <p className="font-semibold">{scanned.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {scanned.weight}kg · {scanned.category}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    From: {scanned.location}
                  </p>
                  <TrustBadges batch={scanned} />
                  <p className="mt-2 break-all font-mono text-[10px] text-muted-foreground">
                    {scanned.hash.slice(0, 22)}…
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Storage Temp (°C)</Label>
                  <Input
                    type="number"
                    value={temp}
                    onChange={(event) => setTemp(event.target.value)}
                  />
                </div>

                <div>
                  <Label>Departure</Label>
                  <Input value={new Date().toLocaleString()} readOnly />
                </div>
              </div>

              <div>
                <Label>Next Destination</Label>
                <Input
                  value={destination}
                  onChange={(event) =>
                    setDestination(event.target.value)
                  }
                  placeholder="e.g. FreshMart Distribution Hub"
                />
              </div>

              <Button className="w-full" onClick={signHandshake}>
                Sign Cryptographic Handshake & Transfer Custody
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}