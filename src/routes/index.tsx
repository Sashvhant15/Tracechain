import { createFileRoute } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Header } from "@/components/tracechain/Header";
import { SupplierPortal } from "@/components/tracechain/SupplierPortal";
import { LogisticsPortal } from "@/components/tracechain/LogisticsPortal";
import { RetailerPortal } from "@/components/tracechain/RetailerPortal";
import { ConsumerPortal } from "@/components/tracechain/ConsumerPortal";
import { useTraceChain } from "@/lib/tracechain-context";
import type { Role } from "@/lib/tracechain-types";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const { role, setRole } = useTraceChain();
  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <main className="mx-auto max-w-6xl px-3 py-4 sm:px-6">
        <Tabs value={role} onValueChange={(v) => setRole(v as Role)}>
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-4">
            <TabsTrigger value="supplier" className="text-xs sm:text-sm">Supplier</TabsTrigger>
            <TabsTrigger value="logistics" className="text-xs sm:text-sm">Logistics</TabsTrigger>
            <TabsTrigger value="retailer" className="text-xs sm:text-sm">Retailer</TabsTrigger>
            <TabsTrigger value="consumer" className="text-xs sm:text-sm">Consumer</TabsTrigger>
          </TabsList>
          <TabsContent value="supplier" className="mt-4">
            <SupplierPortal />
          </TabsContent>
          <TabsContent value="logistics" className="mt-4">
            <LogisticsPortal />
          </TabsContent>
          <TabsContent value="retailer" className="mt-4">
            <RetailerPortal />
          </TabsContent>
          <TabsContent value="consumer" className="mt-4">
            <ConsumerPortal />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
