import { useState } from "react";
import { Camera, Package, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { useTraceChain, randomHash } from "@/lib/tracechain-context";
import type { FoodBatch } from "@/lib/tracechain-types";

export function LogisticsPortal() {
  const { batches, updateBatch } = useTraceChain();
  const [scanned, setScanned] = useState<FoodBatch | null>(null);
  const [scanning, setScanning] = useState(false);
  const [temp, setTemp] = useState("4");
  const [destination, setDestination] = useState("");

  const readyBatches = batches.filter((b) => b.status === "Harvested / Ready for Transit");
  const inTransit = batches.filter((b) => b.status === "In Transit");

  const simulateScan = (b?: FoodBatch) => {
    const target = b ?? readyBatches[0];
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
    if (!scanned) return;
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
            <p className="text-xs font-medium text-muted-foreground">Or tap a ready batch:</p>
            {readyBatches.length === 0 && (
              <p className="text-xs text-muted-foreground">None ready.</p>
            )}
            {readyBatches.map((b) => (
              <button
                key={b.id}
                onClick={() => simulateScan(b)}
                className="flex w-full items-center gap-2 rounded-lg border border-border p-2 text-left hover:border-primary"
              >
                <img src={b.image} className="h-10 w-10 rounded-md object-cover" alt="" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{b.name}</p>
                  <p className="text-xs text-muted-foreground">{b.id}</p>
                </div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">In Transit ({inTransit.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {inTransit.length === 0 && (
            <p className="text-sm text-muted-foreground">No shipments in transit.</p>
          )}
          {inTransit.map((b) => (
            <div key={b.id} className="rounded-lg border border-border p-2">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-primary" />
                <p className="flex-1 truncate text-sm font-medium">{b.name}</p>
                <Badge className="bg-primary text-primary-foreground">In Transit</Badge>
              </div>
              {b.transit && (
                <div className="mt-1 text-xs text-muted-foreground">
                  → {b.transit.destination} · {b.transit.temperature}°C
                  <div className="font-mono text-[10px]">Tx: {b.transit.txHash.slice(0, 14)}…</div>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={!!scanned} onOpenChange={(o) => !o && setScanned(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Handshake Verification</DialogTitle>
          </DialogHeader>
          {scanned && (
            <div className="space-y-3">
              <div className="flex gap-3 rounded-lg bg-muted/40 p-3">
                <img src={scanned.image} className="h-16 w-16 rounded-md object-cover" alt="" />
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">{scanned.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {scanned.weight}kg · {scanned.category}
                  </p>
                  <p className="text-xs text-muted-foreground">From: {scanned.location}</p>
                  <p className="break-all font-mono text-[10px] text-muted-foreground">
                    {scanned.hash.slice(0, 22)}…
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Storage Temp (°C)</Label>
                  <Input type="number" value={temp} onChange={(e) => setTemp(e.target.value)} />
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
                  onChange={(e) => setDestination(e.target.value)}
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