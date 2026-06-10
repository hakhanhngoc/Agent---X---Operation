import { useEffect, useMemo, useRef } from "react";
import cytoscape, { type Core, type ElementDefinition } from "cytoscape";
import dagre from "cytoscape-dagre";
import type { GraphResponse } from "@/lib/api/relationships";

// Register layout plugins once. cytoscape-dagre throws if registered twice
// on hot-reload — guard with a global flag.
const PLUGIN_KEY = "__agentx_cy_dagre_registered__";
if (typeof window !== "undefined" && !(window as unknown as Record<string, boolean>)[PLUGIN_KEY]) {
  cytoscape.use(dagre);
  (window as unknown as Record<string, boolean>)[PLUGIN_KEY] = true;
}

export type GraphLayoutName = "dagre-lr" | "dagre-tb" | "breadthfirst" | "concentric";

const NODE_COLOR: Record<string, string> = {
  server: "#0f766e",
  database: "#7c3aed",
  application: "#0369a1",
};

const RELATIONSHIP_STYLE: Record<string, { color: string; line: "solid" | "dashed" | "dotted" }> = {
  RUNS_ON: { color: "#475569", line: "solid" },
  CONNECTS_TO: { color: "#2563eb", line: "solid" },
  DEPENDS_ON: { color: "#b45309", line: "dashed" },
  HOSTS: { color: "#0f766e", line: "solid" },
  USES: { color: "#6b7280", line: "dotted" },
};

interface Props {
  graph: GraphResponse;
  rootId: number;
  layout?: GraphLayoutName;
  onNodeClick?: (nodeId: number, resourceType: string) => void;
}

/** Cắt tên dài để label gọn — full name vẫn xem được trong tooltip. */
function truncateLabel(name: string, maxLen = 28): string {
  if (!name) return "";
  if (name.length <= maxLen) return name;
  return name.slice(0, maxLen - 1) + "…";
}

export function CytoscapeGraph({ graph, rootId, layout = "dagre-lr", onNodeClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);

  // Stabilize callback so layout effect doesn't re-run on every parent render.
  const onNodeClickRef = useRef(onNodeClick);
  useEffect(() => {
    onNodeClickRef.current = onNodeClick;
  }, [onNodeClick]);

  const elements = useMemo<ElementDefinition[]>(() => {
    return [
      ...graph.nodes.map((n) => ({
        data: {
          id: `n${n.id}`,
          nodeId: n.id,
          // Label = `name` rút gọn (đặt cạnh node). Full info trong tooltip.
          label: truncateLabel(n.name || n.code),
          fullName: n.name || "",
          code: n.code,
          resourceType: n.resourceType,
          status: n.status,
          environment: n.environment,
          depth: n.depth,
          isRoot: n.id === rootId,
        },
      })),
      ...graph.edges.map((e) => ({
        data: {
          id: `e${e.id}`,
          source: `n${e.source}`,
          target: `n${e.target}`,
          relationshipType: e.relationshipType,
        },
      })),
    ];
  }, [graph, rootId]);

  useEffect(() => {
    if (!containerRef.current) return;
    const tooltipEl = tooltipRef.current;

    // Label position outside node depends on layout direction.
    const labelHalign: "right" | "center" =
      layout === "dagre-lr" ? "right" : "center";
    const labelValign: "center" | "bottom" =
      layout === "dagre-lr" ? "center" : "bottom";
    const marginX = layout === "dagre-lr" ? 6 : 0;
    const marginY = layout === "dagre-lr" ? 0 : 8;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const style: any[] = [
      {
        selector: "node",
        style: {
          "background-color": (ele: cytoscape.NodeSingular) =>
            NODE_COLOR[ele.data("resourceType") as string] ?? "#475569",
          label: "data(label)",
          color: "#0f172a",
          "text-valign": labelValign,
          "text-halign": labelHalign,
          "text-margin-x": marginX,
          "text-margin-y": marginY,
          "font-size": "11px",
          "font-weight": 600,
          "text-wrap": "wrap",
          "text-max-width": "180px",
          // Subtle outline so labels stay readable over edges/background.
          "text-outline-width": 2,
          "text-outline-color": "#f8fafc",
          width: 30,
          height: 30,
          "border-width": 2,
          "border-color": "#e2e8f0",
        },
      },
      {
        selector: "node[?isRoot]",
        style: {
          width: 44,
          height: 44,
          "border-width": 4,
          "border-color": "#f59e0b",
          "font-size": "12px",
          "font-weight": 700,
        },
      },
      {
        selector: "edge",
        style: {
          width: 1.5,
          "line-color": (ele: cytoscape.EdgeSingular) =>
            RELATIONSHIP_STYLE[ele.data("relationshipType") as string]?.color ?? "#94a3b8",
          "line-style": (ele: cytoscape.EdgeSingular) =>
            RELATIONSHIP_STYLE[ele.data("relationshipType") as string]?.line ?? "solid",
          "target-arrow-color": (ele: cytoscape.EdgeSingular) =>
            RELATIONSHIP_STYLE[ele.data("relationshipType") as string]?.color ?? "#94a3b8",
          "target-arrow-shape": "triangle",
          "arrow-scale": 0.9,
          "curve-style": "bezier",
          opacity: 0.6,
        },
      },
      // Edge label hidden by default — chỉ hiện khi hover hoặc edge:selected.
      {
        selector: "edge.show-label",
        style: {
          label: "data(relationshipType)",
          "font-size": "10px",
          "font-weight": 600,
          color: "#1e293b",
          "text-background-color": "#ffffff",
          "text-background-opacity": 0.95,
          "text-background-padding": "3px",
          "text-background-shape": "round-rectangle",
          "text-border-width": 1,
          "text-border-color": "#cbd5e1",
          "text-border-opacity": 1,
        },
      },
      {
        selector: "edge.highlighted",
        style: {
          width: 3,
          opacity: 1,
        },
      },
      {
        selector: "node:selected",
        style: {
          "border-color": "#2563eb",
          "border-width": 4,
        },
      },
      {
        selector: "node.dimmed",
        style: {
          opacity: 0.25,
        },
      },
      {
        selector: "edge.dimmed",
        style: {
          opacity: 0.1,
        },
      },
    ];

    const layoutOpts = computeLayoutOpts(layout, rootId);

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      style,
      layout: layoutOpts,
      wheelSensitivity: 0.2,
      minZoom: 0.15,
      maxZoom: 3,
    });

    // Click handler — uses ref to avoid re-running effect on callback change.
    cy.on("tap", "node", (ev) => {
      const data = ev.target.data();
      onNodeClickRef.current?.(data.nodeId, data.resourceType);
    });

    // Hover effects: highlight neighborhood + show edge label + show tooltip.
    cy.on("mouseover", "node", (ev) => {
      const node = ev.target;
      const neighborhood = node.closedNeighborhood();
      cy.elements().difference(neighborhood).addClass("dimmed");
      neighborhood.edges().addClass("highlighted show-label");

      // Tooltip
      if (tooltipEl) {
        const d = node.data();
        const status = d.status ? `<div><span class="text-slate-400">Status:</span> ${escapeHtml(d.status)}</div>` : "";
        const env = d.environment ? `<div><span class="text-slate-400">Env:</span> ${escapeHtml(d.environment)}</div>` : "";
        tooltipEl.innerHTML = `
          <div class="font-semibold mb-1">${escapeHtml(d.fullName || d.label)}</div>
          <div class="font-mono text-[10px] text-slate-500">${escapeHtml(d.code)}</div>
          <div class="text-[10px] text-slate-500 capitalize mt-0.5">${escapeHtml(d.resourceType)}</div>
          ${status}
          ${env}
        `;
        const pos = ev.renderedPosition || node.renderedPosition();
        const rect = containerRef.current!.getBoundingClientRect();
        let leftPx = pos.x + 24;
        // Keep tooltip inside container horizontally
        const maxLeft = rect.width - 240;
        if (leftPx > maxLeft) leftPx = pos.x - 250;
        tooltipEl.style.left = `${leftPx}px`;
        tooltipEl.style.top = `${Math.max(8, pos.y - 12)}px`;
        tooltipEl.classList.remove("hidden");
      }
    });

    cy.on("mouseout", "node", () => {
      cy.elements().removeClass("dimmed highlighted show-label");
      if (tooltipEl) tooltipEl.classList.add("hidden");
    });

    cy.on("mouseover", "edge", (ev) => {
      ev.target.addClass("show-label highlighted");
    });
    cy.on("mouseout", "edge", (ev) => {
      ev.target.removeClass("show-label highlighted");
    });

    cyRef.current = cy;
    return () => {
      cy.destroy();
      cyRef.current = null;
      if (tooltipEl) tooltipEl.classList.add("hidden");
    };
  }, [elements, rootId, layout]);

  return (
    <div className="relative w-full h-full bg-slate-50 rounded-md border border-slate-200">
      <div ref={containerRef} className="w-full h-full" />
      <div
        ref={tooltipRef}
        className="hidden absolute z-10 pointer-events-none bg-white border border-slate-300 shadow-lg rounded-md p-2 text-xs text-slate-700 max-w-[240px]"
      />
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function computeLayoutOpts(layout: GraphLayoutName, rootId: number): any {
  switch (layout) {
    case "dagre-lr":
      return {
        name: "dagre",
        rankDir: "LR",
        nodeSep: 24,
        rankSep: 110,
        edgeSep: 12,
        animate: false,
        fit: true,
        padding: 30,
      };
    case "dagre-tb":
      return {
        name: "dagre",
        rankDir: "TB",
        nodeSep: 60,
        rankSep: 90,
        edgeSep: 12,
        animate: false,
        fit: true,
        padding: 30,
      };
    case "breadthfirst":
      return {
        name: "breadthfirst",
        roots: [`n${rootId}`],
        directed: false,
        spacingFactor: 2.2,
        animate: false,
        fit: true,
        padding: 30,
      };
    case "concentric":
      return {
        name: "concentric",
        animate: false,
        fit: true,
        padding: 40,
        minNodeSpacing: 60,
        equidistant: true,
        avoidOverlap: true,
        startAngle: -Math.PI / 2, // bắt đầu từ đỉnh (12 giờ)
        sweep: 2 * Math.PI,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        concentric: (node: any) => (node.data("isRoot") ? 999 : -node.data("depth")),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        levelWidth: () => 1,
      };
  }
}

function escapeHtml(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
