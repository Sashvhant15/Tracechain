export type Role = "supplier" | "logistics" | "retailer" | "consumer";
export type Category = "Produce" | "Dairy" | "Meat";
export type BatchStatus =
  | "Harvested / Ready for Transit"
  | "In Transit"
  | "Shelved"
  | "Rerouted to NGO";

export interface TransitLog {
  temperature: number;
  departure: string;
  destination: string;
  txHash: string;
  timestamp: string;
}

export interface FoodBatch {
  id: string;
  name: string;
  category: Category;
  weight: number;
  harvestDate: string;
  expiryDate: string;
  location: string;
  image: string;
  hash: string;
  status: BatchStatus;
  freshnessScore: number;
  createdAt: string;
  transit?: TransitLog;
  retailer?: { receivedAt: string; discount?: number };
  rerouted?: { txHash: string; ngo: string; timestamp: string };
}

export interface ImpactMetrics {
  co2Saved: number;
  wastePrevented: number;
  batchesTracked: number;
}