import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { FoodBatch, Role } from "./tracechain-types";

const STORAGE_KEY = "tracechain-batches-v1";
const WALLET_KEY = "tracechain-wallet";

function daysBetween(a: Date, b: Date) {
  return Math.ceil((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function computeFreshness(batch: FoodBatch): number {
  const now = new Date();
  const harvest = new Date(batch.harvestDate);
  const expiry = new Date(batch.expiryDate);
  const total = Math.max(1, daysBetween(harvest, expiry));
  const remaining = daysBetween(now, expiry);
  const score = Math.max(0, Math.min(100, Math.round((remaining / total) * 100)));
  return score;
}

export function daysToExpiry(batch: FoodBatch): number {
  return daysBetween(new Date(), new Date(batch.expiryDate));
}

export function randomHash(prefix = "0x"): string {
  const chars = "0123456789abcdef";
  let s = "";
  for (let i = 0; i < 40; i++) s += chars[Math.floor(Math.random() * 16)];
  return prefix + s;
}

function seedBatches(): FoodBatch[] {
  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const daysFromNow = (n: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + n);
    return iso(d);
  };
  return [
    {
      id: "BATCH-STR-001",
      name: "Organic Cameron Highlands Strawberries",
      category: "Produce",
      weight: 45,
      harvestDate: daysFromNow(-4),
      expiryDate: daysFromNow(6),
      location: "Cameron Highlands, Pahang",
      image:
        "https://images.unsplash.com/photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=800&q=70",
      hash: randomHash(),
      status: "In Transit",
      freshnessScore: 88,
      createdAt: new Date().toISOString(),
      transit: {
        temperature: 4,
        departure: new Date().toISOString(),
        destination: "FreshMart KL Distribution Hub",
        txHash: randomHash(),
        timestamp: new Date().toISOString(),
      },
    },
    {
      id: "BATCH-EGG-002",
      name: "Farm Fresh Eggs",
      category: "Dairy",
      weight: 120,
      harvestDate: daysFromNow(-10),
      expiryDate: daysFromNow(1),
      location: "Ipoh Poultry Farm, Perak",
      image:
        "https://images.unsplash.com/photo-1518569656558-1f25e69d93d7?auto=format&fit=crop&w=800&q=70",
      hash: randomHash(),
      status: "Shelved",
      freshnessScore: 22,
      createdAt: new Date().toISOString(),
      transit: {
        temperature: 5,
        departure: new Date().toISOString(),
        destination: "FreshMart KL",
        txHash: randomHash(),
        timestamp: new Date().toISOString(),
      },
      retailer: { receivedAt: new Date().toISOString() },
    },
    {
      id: "BATCH-LET-003",
      name: "Hydroponic Lettuce",
      category: "Produce",
      weight: 30,
      harvestDate: daysFromNow(0),
      expiryDate: daysFromNow(10),
      location: "Vertical Greens, Selangor",
      image:
        "https://images.unsplash.com/photo-1622206151226-18ca2c9ab4a1?auto=format&fit=crop&w=800&q=70",
      hash: randomHash(),
      status: "Harvested / Ready for Transit",
      freshnessScore: 100,
      createdAt: new Date().toISOString(),
    },
  ];
}

interface Ctx {
  batches: FoodBatch[];
  addBatch: (b: FoodBatch) => void;
  updateBatch: (id: string, patch: Partial<FoodBatch>) => void;
  role: Role;
  setRole: (r: Role) => void;
  wallet: string | null;
  connectWallet: () => void;
  disconnectWallet: () => void;
  impact: { co2Saved: number; wastePrevented: number };
}

const TraceChainContext = createContext<Ctx | null>(null);

export function TraceChainProvider({ children }: { children: ReactNode }) {
  const [batches, setBatches] = useState<FoodBatch[]>([]);
  const [role, setRole] = useState<Role>("supplier");
  const [wallet, setWallet] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        setBatches(JSON.parse(raw));
      } else {
        const seed = seedBatches();
        setBatches(seed);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      }
      const w = localStorage.getItem(WALLET_KEY);
      if (w) setWallet(w);
    } catch {
      setBatches(seedBatches());
    }
  }, []);

  useEffect(() => {
    if (batches.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(batches));
    }
  }, [batches]);

  const addBatch = (b: FoodBatch) => setBatches((prev) => [b, ...prev]);
  const updateBatch = (id: string, patch: Partial<FoodBatch>) =>
    setBatches((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  const connectWallet = () => {
    const addr = "0x" + randomHash("").slice(0, 4) + "..." + randomHash("").slice(-4);
    setWallet(addr);
    localStorage.setItem(WALLET_KEY, addr);
  };
  const disconnectWallet = () => {
    setWallet(null);
    localStorage.removeItem(WALLET_KEY);
  };

  const impact = {
    co2Saved: batches.length * 3.2,
    wastePrevented: batches.reduce((acc, b) => acc + (b.rerouted ? b.weight : b.weight * 0.15), 0),
  };

  return (
    <TraceChainContext.Provider
      value={{ batches, addBatch, updateBatch, role, setRole, wallet, connectWallet, disconnectWallet, impact }}
    >
      {children}
    </TraceChainContext.Provider>
  );
}

export function useTraceChain() {
  const ctx = useContext(TraceChainContext);
  if (!ctx) throw new Error("useTraceChain must be used within TraceChainProvider");
  return ctx;
}