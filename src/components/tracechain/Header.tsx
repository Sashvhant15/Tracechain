import {
  BadgeCheck,
  ChevronDown,
  HeartHandshake,
  Leaf,
  PackageCheck,
  Sparkles,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { useTraceChain } from "@/lib/tracechain-context";
import type { FoodBatch, Role } from "@/lib/tracechain-types";

const roleLabels: Record<Role, string> = {
  supplier: "Supplier / Farmer",
  logistics: "Distributor / Logistics",
  retailer: "Retailer / Supermarket",
  consumer: "Consumer / Public",
};

type TraceableFoodBatch = FoodBatch & {
  aiVerification?: {
    verified: boolean;
  };
};

function isAiVerified(batch: FoodBatch): boolean {
  return !!(batch as TraceableFoodBatch).aiVerification?.verified;
}

function Stat({
  icon,
  value,
  label,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg border bg-white px-3 py-2">
      <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-foreground">{value}</p>
        <p className="truncate text-[10px] text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

export function Header() {
  const {
    wallet,
    connectWallet,
    disconnectWallet,
    role,
    setRole,
    impact,
    batches,
  } = useTraceChain();

  const aiVerified = batches.filter(isAiVerified).length;
  const rescuedWeight = batches
    .filter((batch) => !!batch.rerouted)
    .reduce((total, batch) => total + batch.weight, 0);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Leaf className="h-5 w-5" />
          </div>

          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold text-foreground sm:text-base">
              TraceChain
            </h1>
            <p className="hidden text-[10px] text-muted-foreground sm:block">
              Dynamic Food Supply Chain
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-xs font-medium text-primary md:block">
            🌱 {impact.co2Saved.toFixed(1)} kg CO₂ saved
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1">
                <span className="hidden sm:inline">{roleLabels[role]}</span>
                <span className="sm:hidden">
                  {roleLabels[role].split(" ")[0]}
                </span>
                <ChevronDown className="h-3 w-3" />
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end">
              {(Object.keys(roleLabels) as Role[]).map((currentRole) => (
                <DropdownMenuItem
                  key={currentRole}
                  onClick={() => setRole(currentRole)}
                >
                  {roleLabels[currentRole]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {wallet ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={disconnectWallet}
              className="gap-1 text-xs"
            >
              <span className="h-2 w-2 rounded-full bg-primary" />
              <span className="hidden sm:inline">{wallet}</span>
              <span className="sm:hidden">Connected</span>
            </Button>
          ) : (
            <Button size="sm" onClick={connectWallet} className="gap-1">
              <Wallet className="h-4 w-4" />
              Connect
            </Button>
          )}
        </div>
      </div>

      <div className="border-t border-border/60 bg-slate-50/70">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-2 px-4 py-2 sm:grid-cols-4">
          <Stat
            icon={<PackageCheck className="h-4 w-4" />}
            value={String(batches.length)}
            label="Total batches"
          />
          <Stat
            icon={<BadgeCheck className="h-4 w-4" />}
            value={String(aiVerified)}
            label="AI verified"
          />
          <Stat
            icon={<HeartHandshake className="h-4 w-4" />}
            value={`${rescuedWeight.toFixed(1)} kg`}
            label="Food rescued"
          />
          <Stat
            icon={<Sparkles className="h-4 w-4" />}
            value={`${impact.co2Saved.toFixed(1)} kg`}
            label="CO₂ saved"
          />
        </div>
      </div>
    </header>
  );
}