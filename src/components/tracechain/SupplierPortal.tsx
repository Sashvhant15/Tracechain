import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Link2,
  QrCode as QrIcon,
  ShieldCheck,
  Sparkles,
  Upload,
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
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

import { randomHash, useTraceChain } from "@/lib/tracechain-context";
import type { Category, FoodBatch } from "@/lib/tracechain-types";

import {
  predictFoodQuality,
  type FoodQualityPrediction,
} from "@/services/foodQualityApi";

import { QRCode } from "./QRCode";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];

type TraceableFoodBatch = FoodBatch & {
  onChain?: boolean;
  aiVerification?: {
    verified: boolean;
    classification: "fresh" | "spoiled";
    confidence: number;
    qualityGrade: string;
    modelVersion: string;
    imageHash: string;
    predictionHash: string;
    verifiedAt: string;
  };
};

function asTraceableBatch(batch: FoodBatch): TraceableFoodBatch {
  return batch as TraceableFoodBatch;
}

function formatPercentage(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}

function getRecommendedActionText(
  action: FoodQualityPrediction["recommended_action"],
): string {
  switch (action) {
    case "ALLOW_REGISTRATION":
      return "AI check passed. This batch is eligible for blockchain registration.";

    case "BLOCK_REGISTRATION":
      return "Spoilage risk is too high. Blockchain registration is blocked.";

    case "MANUAL_REVIEW":
      return "The result is uncertain. A manual quality inspection is required.";

    default:
      return "No recommendation is available.";
  }
}

function VerificationStep({
  number,
  label,
  active,
  complete,
}: {
  number: number;
  label: string;
  active?: boolean;
  complete?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${
          complete
            ? "bg-primary text-primary-foreground"
            : active
              ? "border border-primary bg-primary/10 text-primary"
              : "bg-muted text-muted-foreground"
        }`}
      >
        {complete ? <CheckCircle2 className="h-3.5 w-3.5" /> : number}
      </div>
      <span
        className={`truncate text-xs ${
          active || complete ? "font-medium text-foreground" : "text-muted-foreground"
        }`}
      >
        {label}
      </span>
    </div>
  );
}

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

  const [image, setImage] = useState("");
  const [selectedImageFile, setSelectedImageFile] =
    useState<File | null>(null);

  const [aiResult, setAiResult] =
    useState<FoodQualityPrediction | null>(null);

  const [scanning, setScanning] = useState(false);
  const [minting, setMinting] = useState(false);
  const [progress, setProgress] = useState(0);

  const [showQR, setShowQR] =
    useState<TraceableFoodBatch | null>(null);

  const isAiApproved =
    !!aiResult &&
    !aiResult.requires_manual_review &&
    aiResult.classification === "fresh" &&
    aiResult.recommended_action === "ALLOW_REGISTRATION";

  const resetForm = (): void => {
    setForm({
      name: "",
      category: "Produce",
      weight: "",
      harvestDate: new Date().toISOString().slice(0, 10),
      expiryDate: "",
      location: "",
    });

    setImage("");
    setSelectedImageFile(null);
    setAiResult(null);
    setProgress(0);

    if (fileRef.current) {
      fileRef.current.value = "";
    }
  };

  const handleImage = (file: File): void => {
    setAiResult(null);
    setProgress(0);

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setImage("");
      setSelectedImageFile(null);

      if (fileRef.current) {
        fileRef.current.value = "";
      }

      toast.error("Please select a JPG, JPEG, PNG or WebP image.");
      return;
    }

    if (file.size === 0) {
      setImage("");
      setSelectedImageFile(null);
      toast.error("The selected image is empty.");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setImage("");
      setSelectedImageFile(null);

      if (fileRef.current) {
        fileRef.current.value = "";
      }

      toast.error("The image must be 5 MB or smaller.");
      return;
    }

    setSelectedImageFile(file);

    const reader = new FileReader();

    reader.onload = () => {
      setImage(reader.result as string);
    };

    reader.onerror = () => {
      setImage("");
      setSelectedImageFile(null);
      toast.error("The selected image could not be read.");
    };

    reader.readAsDataURL(file);
  };

  const removeImage = (): void => {
    setImage("");
    setSelectedImageFile(null);
    setAiResult(null);
    setProgress(0);

    if (fileRef.current) {
      fileRef.current.value = "";
    }
  };

  const validateBatchDetails = (): number | null => {
    if (
      !form.name.trim() ||
      !form.weight ||
      !form.harvestDate ||
      !form.expiryDate ||
      !form.location.trim()
    ) {
      toast.error("Please fill in all required fields.");
      return null;
    }

    const weight = Number(form.weight);

    if (!Number.isFinite(weight) || weight <= 0) {
      toast.error("Weight must be greater than zero.");
      return null;
    }

    const harvestDate = new Date(form.harvestDate);
    const expiryDate = new Date(form.expiryDate);

    if (expiryDate <= harvestDate) {
      toast.error("The expiry date must be later than the harvest date.");
      return null;
    }

    if (!selectedImageFile || !image) {
      toast.error("Please upload a food image before verification.");
      return null;
    }

    return weight;
  };

  const runVerification = async (): Promise<void> => {
    const weight = validateBatchDetails();
    if (weight === null || !selectedImageFile) {
      return;
    }

    setScanning(true);
    setProgress(10);
    setAiResult(null);

    const progressTimer = window.setInterval(() => {
      setProgress((currentProgress) =>
        Math.min(currentProgress + 8, 90),
      );
    }, 180);

    try {
      const result = await predictFoodQuality(selectedImageFile);

      window.clearInterval(progressTimer);
      setProgress(100);
      setAiResult(result);

      if (
        result.requires_manual_review ||
        result.recommended_action === "MANUAL_REVIEW"
      ) {
        toast.warning(
          "AI verification is uncertain. Manual review is required before minting.",
        );
        return;
      }

      if (
        result.classification === "spoiled" ||
        result.recommended_action === "BLOCK_REGISTRATION"
      ) {
        toast.error(
          "Spoilage was detected. This batch is not eligible for blockchain registration.",
        );
        return;
      }

      toast.success(
        `AI verification passed with ${formatPercentage(result.confidence)} confidence.`,
      );
    } catch (error) {
      window.clearInterval(progressTimer);
      setProgress(0);

      const message =
        error instanceof Error
          ? error.message
          : "The AI verification could not be completed.";

      toast.error(message);
    } finally {
      setScanning(false);
    }
  };

  const mintVerifiedBatch = async (): Promise<void> => {
    const weight = validateBatchDetails();

    if (weight === null) {
      return;
    }

    if (!aiResult || !isAiApproved) {
      toast.error("Run and pass AI verification before minting this batch.");
      return;
    }

    setMinting(true);

    try {
      const batch: TraceableFoodBatch = {
        id: `BATCH-${Date.now().toString(36).toUpperCase()}`,
        name: form.name.trim(),
        category: form.category,
        weight,
        harvestDate: form.harvestDate,
        expiryDate: form.expiryDate,
        location: form.location.trim(),
        image,
        hash: randomHash(),
        status: "Harvested / Ready for Transit",
        freshnessScore: Math.round(aiResult.fresh_probability * 100),
        createdAt: new Date().toISOString(),
        onChain: true,
        aiVerification: {
          verified: true,
          classification: aiResult.classification,
          confidence: aiResult.confidence,
          qualityGrade: aiResult.quality_grade,
          modelVersion: aiResult.model_version,
          imageHash: aiResult.image_hash,
          predictionHash: aiResult.prediction_hash,
          verifiedAt: aiResult.predicted_at,
        },
      };

      addBatch(batch);
      setShowQR(batch);

      toast.success("AI-verified batch registered on-chain", {
        description: `${formatPercentage(aiResult.confidence)} confidence · Grade ${aiResult.quality_grade}`,
      });

      resetForm();
    } finally {
      setMinting(false);
    }
  };

  const myBatches = batches.filter(
    (batch) => batch.status === "Harvested / Ready for Transit",
  );

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Create New Food Batch
          </CardTitle>

          <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border bg-muted/30 p-3">
            <VerificationStep
              number={1}
              label="Batch details"
              active={!aiResult && !scanning}
              complete={!!aiResult}
            />
            <VerificationStep
              number={2}
              label="AI check"
              active={scanning || (!!aiResult && !isAiApproved)}
              complete={isAiApproved}
            />
            <VerificationStep
              number={3}
              label="On-chain"
              active={isAiApproved}
            />
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="batch-name">Batch Name</Label>
            <Input
              id="batch-name"
              value={form.name}
              disabled={scanning || minting}
              onChange={(event) =>
                setForm({
                  ...form,
                  name: event.target.value,
                })
              }
              placeholder="e.g. Organic Tomatoes"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Category</Label>
              <Select
                value={form.category}
                disabled={scanning || minting}
                onValueChange={(value) =>
                  setForm({
                    ...form,
                    category: value as Category,
                  })
                }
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
              <Label htmlFor="batch-weight">Weight (kg)</Label>
              <Input
                id="batch-weight"
                type="number"
                min="0.01"
                step="0.01"
                value={form.weight}
                disabled={scanning || minting}
                onChange={(event) =>
                  setForm({
                    ...form,
                    weight: event.target.value,
                  })
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="harvest-date">Harvest Date</Label>
              <Input
                id="harvest-date"
                type="date"
                value={form.harvestDate}
                disabled={scanning || minting}
                onChange={(event) =>
                  setForm({
                    ...form,
                    harvestDate: event.target.value,
                  })
                }
              />
            </div>

            <div>
              <Label htmlFor="expiry-date">Expiry Date</Label>
              <Input
                id="expiry-date"
                type="date"
                value={form.expiryDate}
                disabled={scanning || minting}
                onChange={(event) =>
                  setForm({
                    ...form,
                    expiryDate: event.target.value,
                  })
                }
              />
            </div>
          </div>

          <div>
            <Label htmlFor="batch-location">Location</Label>
            <Input
              id="batch-location"
              value={form.location}
              disabled={scanning || minting}
              onChange={(event) =>
                setForm({
                  ...form,
                  location: event.target.value,
                })
              }
              placeholder="Farm origin"
            />
          </div>

          <div>
            <Label>Food Image</Label>

            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                if (!scanning && !minting) {
                  fileRef.current?.click();
                }
              }}
              onKeyDown={(event) => {
                if (
                  !scanning &&
                  !minting &&
                  (event.key === "Enter" || event.key === " ")
                ) {
                  fileRef.current?.click();
                }
              }}
              className="relative mt-1 flex h-32 cursor-pointer items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-border bg-muted/40 transition hover:border-primary"
            >
              {image ? (
                <img
                  src={image}
                  className="h-full w-full object-cover"
                  alt="Food preview"
                />
              ) : (
                <div className="text-center text-xs text-muted-foreground">
                  <Upload className="mx-auto mb-1 h-5 w-5" />
                  Upload food image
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
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              disabled={scanning || minting}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  handleImage(file);
                }
              }}
            />

            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                JPG, PNG or WebP. Maximum size: 5 MB.
              </p>

              {image && !scanning && !minting && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={removeImage}
                >
                  Remove
                </Button>
              )}
            </div>
          </div>

          {scanning && (
            <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
                <Sparkles className="h-3.5 w-3.5" />
                AI freshness and spoilage analysis
              </div>
              <Progress value={progress} />
            </div>
          )}

          {aiResult && (
            <div
              className={`space-y-4 rounded-xl border p-4 ${
                aiResult.requires_manual_review
                  ? "border-amber-500/40 bg-amber-500/5"
                  : aiResult.classification === "fresh"
                    ? "border-emerald-500/40 bg-emerald-500/5"
                    : "border-destructive/40 bg-destructive/5"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                      isAiApproved
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {isAiApproved ? (
                      <ShieldCheck className="h-5 w-5" />
                    ) : (
                      <AlertTriangle className="h-5 w-5" />
                    )}
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      AI Quality Verification
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="text-xl font-bold">
                        {aiResult.classification.toUpperCase()}
                      </span>
                      {isAiApproved && (
                        <Badge className="bg-emerald-600 text-white">
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          AI Verified
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {getRecommendedActionText(aiResult.recommended_action)}
                    </p>
                  </div>
                </div>

                <Badge
                  variant={
                    aiResult.quality_grade === "REJECT"
                      ? "destructive"
                      : "secondary"
                  }
                >
                  Grade {aiResult.quality_grade}
                </Badge>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg border bg-background p-3">
                  <p className="text-muted-foreground">Confidence</p>
                  <p className="mt-1 text-base font-bold">
                    {formatPercentage(aiResult.confidence)}
                  </p>
                </div>

                <div className="rounded-lg border bg-background p-3">
                  <p className="text-muted-foreground">Freshness</p>
                  <p className="mt-1 text-base font-bold text-emerald-600">
                    {formatPercentage(aiResult.fresh_probability)}
                  </p>
                </div>

                <div className="rounded-lg border bg-background p-3">
                  <p className="text-muted-foreground">Spoilage risk</p>
                  <p className="mt-1 text-base font-bold">
                    {formatPercentage(aiResult.spoiled_probability)}
                  </p>
                </div>
              </div>

              <details>
                <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                  Verification details
                </summary>

                <div className="mt-2 space-y-2 rounded-lg bg-background/80 p-3">
                  <p className="text-xs">
                    Model: <span className="font-medium">{aiResult.model_version}</span>
                  </p>
                  <p className="break-all font-mono text-[10px] text-muted-foreground">
                    Image: {aiResult.image_hash}
                  </p>
                  <p className="break-all font-mono text-[10px] text-muted-foreground">
                    Prediction: {aiResult.prediction_hash}
                  </p>
                </div>
              </details>
            </div>
          )}

          <Button
            type="button"
            onClick={runVerification}
            disabled={scanning || minting}
            variant={aiResult ? "outline" : "default"}
            className="w-full"
          >
            <Sparkles className="mr-2 h-4 w-4" />
            {scanning
              ? "Analysing Food…"
              : aiResult
                ? "Run AI Verification Again"
                : "Run AI Verification"}
          </Button>

          {isAiApproved && (
            <Button
              type="button"
              onClick={mintVerifiedBatch}
              disabled={minting || scanning}
              className="w-full"
            >
              <Link2 className="mr-2 h-4 w-4" />
              {minting ? "Registering On-chain…" : "Mint Verified Batch"}
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Ready for Transit ({myBatches.length})
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-2">
          {myBatches.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No batches awaiting transit.
            </p>
          )}

          {myBatches.map((batch) => {
            const traceable = asTraceableBatch(batch);

            return (
              <div
                key={batch.id}
                className="flex items-center gap-3 rounded-xl border border-border p-3"
              >
                <img
                  src={batch.image}
                  alt={batch.name}
                  className="h-12 w-12 rounded-lg object-cover"
                />

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {batch.name}
                  </p>

                  <p className="text-xs text-muted-foreground">
                    {batch.weight}kg · {batch.category}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {traceable.aiVerification?.verified && (
                      <Badge
                        variant="secondary"
                        className="gap-1 bg-emerald-50 text-[10px] text-emerald-700"
                      >
                        <ShieldCheck className="h-3 w-3" />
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

                    <span className="text-[11px] font-medium text-emerald-600">
                      {batch.freshnessScore}% fresh
                    </span>
                  </div>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowQR(traceable)}
                  aria-label={`Show QR for ${batch.name}`}
                >
                  <QrIcon className="h-4 w-4" />
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(showQR)}
        onOpenChange={(open) => {
          if (!open) {
            setShowQR(null);
          }
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Verified Batch QR</DialogTitle>
          </DialogHeader>

          {showQR && (
            <div className="space-y-3 text-center">
              <div className="mx-auto w-fit rounded-xl border border-border p-3">
                <QRCode value={showQR.hash + showQR.id} />
              </div>

              <div className="space-y-2 text-left text-xs">
                <div>
                  <p className="font-semibold">{showQR.name}</p>
                  <p className="text-muted-foreground">{showQR.id}</p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {showQR.aiVerification?.verified && (
                    <Badge className="gap-1 bg-emerald-600 text-white">
                      <ShieldCheck className="h-3 w-3" />
                      AI Verified
                    </Badge>
                  )}

                  <Badge variant="outline" className="gap-1">
                    <Link2 className="h-3 w-3" />
                    On-chain
                  </Badge>
                </div>

                {showQR.aiVerification && (
                  <div className="rounded-lg bg-muted/50 p-3">
                    <p>
                      AI confidence:{" "}
                      <strong>
                        {formatPercentage(showQR.aiVerification.confidence)}
                      </strong>
                    </p>
                    <p>
                      Quality grade:{" "}
                      <strong>{showQR.aiVerification.qualityGrade}</strong>
                    </p>
                  </div>
                )}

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