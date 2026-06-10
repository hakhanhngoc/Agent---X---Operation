import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Label } from "@/components/ui/Label";
import { Card, CardContent } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Alert";
import { CiSearchPicker, type PickedCi } from "@/components/inventory/CiSearchPicker";
import { CytoscapeGraph, type GraphLayoutName } from "@/components/inventory/CytoscapeGraph";
import { useGraph } from "@/hooks/useRelationships";

type Direction = "BOTH" | "OUTGOING" | "INCOMING";
type TypeFilter = "ALL" | "server" | "database" | "application";

export function DependencyGraphPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { type: routeType, id: routeId } = useParams<{ type?: string; id?: string }>();
  const [seed, setSeed] = useState<PickedCi | undefined>(undefined);
  const [depth, setDepth] = useState(2);
  const [direction, setDirection] = useState<Direction>("BOTH");
  const [layout, setLayout] = useState<GraphLayoutName>("concentric");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");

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

  // Apply type filter — luôn giữ root để graph không bị empty.
  const filteredGraph = useMemo(() => {
    if (!data) return data;
    if (typeFilter === "ALL") return data;
    const keep = new Set(
      data.nodes
        .filter((n) => n.resourceType === typeFilter || n.id === seed?.id)
        .map((n) => n.id),
    );
    return {
      ...data,
      nodes: data.nodes.filter((n) => keep.has(n.id)),
      edges: data.edges.filter((e) => keep.has(e.source) && keep.has(e.target)),
    };
  }, [data, typeFilter, seed?.id]);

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
        <CardContent className="grid grid-cols-1 md:grid-cols-6 gap-4 py-4">
          <div className="md:col-span-2 space-y-1">
            <Label htmlFor="dg-search">{t("dependency_graph.search_label")}</Label>
            <CiSearchPicker
              value={seed}
              onChange={setSeed}
              placeholder={t("dependency_graph.pick_seed")}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="dg-depth">{t("dependency_graph.depth")}</Label>
            <select
              id="dg-depth"
              aria-label={t("dependency_graph.depth")}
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
            <Label htmlFor="dg-direction">{t("dependency_graph.direction")}</Label>
            <select
              id="dg-direction"
              aria-label={t("dependency_graph.direction")}
              value={direction}
              onChange={(e) => setDirection(e.target.value as Direction)}
              className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="BOTH">{t("dependency_graph.both")}</option>
              <option value="OUTGOING">{t("dependency_graph.outgoing")}</option>
              <option value="INCOMING">{t("dependency_graph.incoming")}</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="dg-layout">{t("dependency_graph.layout")}</Label>
            <select
              id="dg-layout"
              aria-label={t("dependency_graph.layout")}
              value={layout}
              onChange={(e) => setLayout(e.target.value as GraphLayoutName)}
              className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="dagre-lr">{t("dependency_graph.layout_dagre_lr")}</option>
              <option value="dagre-tb">{t("dependency_graph.layout_dagre_tb")}</option>
              <option value="breadthfirst">{t("dependency_graph.layout_breadthfirst")}</option>
              <option value="concentric">{t("dependency_graph.layout_concentric")}</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="dg-type-filter">{t("dependency_graph.type_filter")}</Label>
            <select
              id="dg-type-filter"
              aria-label={t("dependency_graph.type_filter")}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ALL">{t("dependency_graph.type_all")}</option>
              <option value="server">{t("dependency_graph.type_server")}</option>
              <option value="database">{t("dependency_graph.type_database")}</option>
              <option value="application">{t("dependency_graph.type_application")}</option>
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

        {seed && filteredGraph && filteredGraph.edges.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-300 rounded-md bg-slate-50">
            {typeFilter !== "ALL" && data && data.edges.length > 0
              ? t("dependency_graph.no_edges_after_filter")
              : t("dependency_graph.no_edges", { depth })}
          </div>
        )}

        {seed && filteredGraph && filteredGraph.edges.length > 0 && (
          <CytoscapeGraph
            graph={filteredGraph}
            rootId={seed.id}
            layout={layout}
            onNodeClick={navigateToNode}
          />
        )}
      </div>

      {filteredGraph && filteredGraph.edges.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <Legend />
          <div className="flex gap-4">
            <span>{t("dependency_graph.node_count", { count: filteredGraph.nodes.length })}</span>
            <span>{t("dependency_graph.edge_count", { count: filteredGraph.edges.length })}</span>
            <span className="text-slate-400">
              {t("dependency_graph.hover_hint")}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Swatch dotClass="bg-teal-700" label="Server" />
      <Swatch dotClass="bg-violet-600" label="Database" />
      <Swatch dotClass="bg-sky-700" label="Application" />
      <span className="text-slate-300">|</span>
      <span className="flex items-center gap-1">
        <span className="inline-block w-3 h-3 rounded-full border-2 border-amber-500" />
        Root
      </span>
    </div>
  );
}

function Swatch({ dotClass, label }: { dotClass: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`inline-block w-3 h-3 rounded-full ${dotClass}`} />
      {label}
    </span>
  );
}
