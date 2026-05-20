import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Label } from "@/components/ui/Label";
import { Card, CardContent } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Alert";
import { CiSearchPicker, type PickedCi } from "@/components/inventory/CiSearchPicker";
import { CytoscapeGraph } from "@/components/inventory/CytoscapeGraph";
import { useGraph } from "@/hooks/useRelationships";

type Direction = "BOTH" | "OUTGOING" | "INCOMING";

export function DependencyGraphPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { type: routeType, id: routeId } = useParams<{ type?: string; id?: string }>();
  const [seed, setSeed] = useState<PickedCi | undefined>(undefined);
  const [depth, setDepth] = useState(2);
  const [direction, setDirection] = useState<Direction>("BOTH");

  useEffect(() => {
    if (routeId && routeType) {
      setSeed({
        id: Number(routeId),
        type: routeType as PickedCi["type"],
        code: `#${routeId}`,
        name: "",
      });
    }
  }, [routeId, routeType]);

  const { data, isLoading, error } = useGraph(seed?.id, depth, direction);

  const navigateToNode = (nodeId: number, resourceType: string) => {
    const pathByType: Record<string, string> = {
      server: "servers",
      database: "databases",
      application: "applications",
    };
    const segment = pathByType[resourceType];
    if (segment) navigate(`/inventory/${segment}/${nodeId}`);
  };

  return (
    <div className="space-y-4 flex flex-col h-[calc(100vh-7rem)]">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t("dependency_graph.title")}</h1>
        <p className="text-sm text-slate-500">{t("dependency_graph.subtitle")}</p>
      </div>

      <Card>
        <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-4 py-4">
          <div className="md:col-span-2 space-y-1">
            <Label>{t("dependency_graph.search_label")}</Label>
            <CiSearchPicker
              value={seed}
              onChange={setSeed}
              placeholder={t("dependency_graph.pick_seed")}
            />
          </div>
          <div className="space-y-1">
            <Label>{t("dependency_graph.depth")}</Label>
            <select
              value={depth}
              onChange={(e) => setDepth(Number(e.target.value))}
              className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {[1, 2, 3, 4, 5].map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label>{t("dependency_graph.direction")}</Label>
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as Direction)}
              className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="BOTH">{t("dependency_graph.both")}</option>
              <option value="OUTGOING">{t("dependency_graph.outgoing")}</option>
              <option value="INCOMING">{t("dependency_graph.incoming")}</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <div className="flex-1 min-h-[400px] relative">
        {!seed && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-300 rounded-md bg-slate-50">
            {t("dependency_graph.select_cta")}
          </div>
        )}

        {seed && isLoading && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">
            {t("common.loading")}
          </div>
        )}

        {seed && data && data.edges.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-300 rounded-md bg-slate-50">
            {t("dependency_graph.no_edges", { depth })}
          </div>
        )}

        {seed && data && data.edges.length > 0 && (
          <CytoscapeGraph graph={data} rootId={seed.id} onNodeClick={navigateToNode} />
        )}
      </div>

      {data && data.edges.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <Legend />
          <div className="flex gap-4">
            <span>{t("dependency_graph.node_count", { count: data.nodes.length })}</span>
            <span>{t("dependency_graph.edge_count", { count: data.edges.length })}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Swatch color="#0f766e" label="Server" />
      <Swatch color="#7c3aed" label="Database" />
      <Swatch color="#0369a1" label="Application" />
      <span className="text-slate-300">|</span>
      <span className="flex items-center gap-1">
        <span className="inline-block w-3 h-3 rounded-full border-2 border-amber-500" />
        Root
      </span>
    </div>
  );
}

function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className="inline-block w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}
