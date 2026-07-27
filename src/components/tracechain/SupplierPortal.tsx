import { useRef, useState } from "react";
import { Upload, Sparkles, QrCode as QrIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useTraceChain, randomHash } from "@/lib/tracechain-context";
import type { Category, FoodBatch } from "@/lib/tracechain-types";
import { QRCode } from "./QRCode";

export function SupplierPortal() {
  const { addBatch, batches } = useTraceChain();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    name: "",
    category: "Produce" as Category,
    weight: "",
    harvestDate: new Date().toISOString().slice(0, 10),
    expiryDate: "",
    location: "",
  });
  const [image, setImage] = useState<string>("");
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showQR, setShowQR] = useState<FoodBatch | null>(null);

  const handleImage = (f: File) => {
    const reader = new FileReader();
    reader.onload = () => setImage(reader.result as string);
    reader.readAsDataURL(f);
  };

  const runVerification = async () => {
    if (!form.name || !form.weight || !form.expiryDate || !form.location) {
      toast.error("Please fill all required fields");
      return;
    }
    setScanning(true);
    setProgress(0);
    await new Promise<void>((resolve) => {
      let p = 0;
      const t = setInterval(() => {
        p += 8;
        setProgress(p);
        if (p >= 100) {
          clearInterval(t);
          resolve();
        }
      }, 120);
    });

    const batch: FoodBatch = {
      id: `BATCH-${Date.now().toString(36).toUpperCase()}`,
      name: form.name,
      category: form.category,
      weight: Number(form.weight),
      harvestDate: form.harvestDate,
      expiryDate: form.expiryDate,
      location: form.location,
      image: image || "https://images.unsplash.com/photo-1610348725531-843dff563e2c?auto=format&fit=crop&w=800&q=70",
      hash: randomHash(),
      status: "Harvested / Ready for Transit",
      freshnessScore: 100,
      createdAt: new Date().toISOString(),
    };
    addBatch(batch);
    setScanning(false);
    setShowQR(batch);
    toast.success("Batch verified & minted on-chain");
    setForm({
      name: "",
      category: "Produce",
      weight: "",
      harvestDate: new Date().toISOString().slice(0, 10),
      expiryDate: "",
      location: "",
    });
    setImage("");
  };

  const myBatches = batches.filter((b) => b.status === "Harvested / Ready for Transit");

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Create New Food Batch</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>Batch Name</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Organic Tomatoes"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Category</Label>
              <Select
                value={form.category}
                onValueChange={(v) => setForm({ ...form, category: v as Category })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Produce">Produce</SelectItem>
                  <SelectItem value="Dairy">Dairy</SelectItem>
                  <SelectItem value="Meat">Meat</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Weight (kg)</Label>
              <Input
                type="number"
                value={form.weight}
                onChange={(e) => setForm({ ...form, weight: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Harvest Date</Label>
              <Input
                type="date"
                value={form.harvestDate}
                onChange={(e) => setForm({ ...form, harvestDate: e.target.value })}
              />
            </div>
            <div>
              <Label>Expiry Date</Label>
              <Input
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Location</Label>
            <Input
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="Farm origin"
            />
          </div>
          <div>
            <Label>Food Image</Label>
            <div
              onClick={() => fileRef.current?.click()}
              className="relative mt-1 flex h-32 cursor-pointer items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-border bg-muted/40 hover:border-primary"
            >
              {image ? (
                <img src={image} className="h-full w-full object-cover" alt="preview" />
              ) : (
                <div className="text-center text-xs text-muted-foreground">
                  <Upload className="mx-auto mb-1 h-5 w-5" />
                  Upload image
                </div>
              )}
              {scanning && (
                <div className="absolute inset-0 bg-primary/10">
                  <div className="scan-line absolute left-0 right-0 h-1 bg-primary shadow-[0_0_16px_2px_var(--primary)]" />
                </div>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleImage(e.target.files[0])}
            />
          </div>
          {scanning && (
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-xs text-primary">
                <Sparkles className="h-3 w-3" /> AI Freshness & Verification…
              </div>
              <Progress value={progress} />
            </div>
          )}
          <Button onClick={runVerification} disabled={scanning} className="w-full">
            {scanning ? "Verifying…" : "Verify & Mint Batch"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ready for Transit ({myBatches.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {myBatches.length === 0 && (
            <p className="text-sm text-muted-foreground">No batches awaiting transit.</p>
          )}
          {myBatches.map((b) => (
            <div
              key={b.id}
              className="flex items-center gap-3 rounded-lg border border-border p-2"
            >
              <img src={b.image} alt="" className="h-12 w-12 rounded-md object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{b.name}</p>
                <p className="text-xs text-muted-foreground">{b.weight}kg · {b.category}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => setShowQR(b)}>
                <QrIcon className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={!!showQR} onOpenChange={(o) => !o && setShowQR(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Dynamic Batch QR</DialogTitle>
          </DialogHeader>
          {showQR && (
            <div className="space-y-3 text-center">
              <div className="mx-auto w-fit rounded-xl border border-border p-3">
                <QRCode value={showQR.hash + showQR.id} />
              </div>
              <div className="space-y-1 text-left text-xs">
                <p className="font-semibold">{showQR.name}</p>
                <Badge variant="secondary">{showQR.id}</Badge>
                <p className="break-all font-mono text-[10px] text-muted-foreground">
                  Hash: {showQR.hash}
                </p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}