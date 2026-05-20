import { useEffect, useRef } from "react";
import cytoscape, { type Core, type ElementDefinition } from "cytoscape";
import type { GraphResponse } from "@/lib/api/relationships";

const NODE_COLOR: Record<string, string> = {
  server: "#0f766e",       // teal-700
  database: "#7c3aed",     // violet-600
  application: "#0369a1",  // sky-700
};

const RELATIONSHIP_STYLE: Record<string, { color: string; line: "solid" | "dashed" | "dotted" }> = {
  RUNS_ON:     { color: "#475569", line: "solid" },
  CONNECTS_TO: { color: "#2563eb", line: "solid" },
  DEPENDS_ON:  { color: "#b45309", line: "dashed" },
  HOSTS:       { color: "#0f766e", line: "solid" },
  USES:        { color: "#6b7280", line: "dotted" },
};

interface Props {
  graph: GraphResponse;
  rootId: number;
  onNodeClick?: (nodeId: number, resourceType: string) => void;
}

export function CytoscapeGraph({ graph, rootId, onNodeClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const elements: ElementDefinition[] = [
      ...graph.nodes.map((n) => ({
        data: {
          id: `n${n.id}`,
          nodeId: n.id,
          label: n.code,
          name: n.name,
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

    // Cytoscape style typings only allow string CSS values, but cytoscape itself
    // accepts function values at runtime — escape the type system here.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const style: any[] = [
      {
        selector: "node",
        style: {
          "background-color": (ele: cytoscape.NodeSingular) =>
            NODE_COLOR[ele.data("resourceType") as string] ?? "#475569",
          label: "data(label)",
          color: "#ffffff",
          "text-valign": "center",
          "text-halign": "center",
          "font-size": "11px",
          "font-weight": 600,
          "text-outline-width": 1,
          "text-outline-color": "#0f172a",
          width: 60,
          height: 60,
          "border-width": 2,
          "border-color": "#e2e8f0",
        },
      },
      {
        selector: "node[?isRoot]",
        style: {
          width: 80,
          height: 80,
          "border-width": 4,
          "border-color": "#f59e0b",
          "font-size": "13px",
        },
      },
      {
        selector: "edge",
        style: {
          width: 2,
          "line-color": (ele: cytoscape.EdgeSingular) =>
            RELATIONSHIP_STYLE[ele.data("relationshipType") as string]?.color ?? "#94a3b8",
          "line-style": (ele: cytoscape.EdgeSingular) =>
            RELATIONSHIP_STYLE[ele.data("relationshipType") as string]?.line ?? "solid",
          "target-arrow-color": (ele: cytoscape.EdgeSingular) =>
            RELATIONSHIP_STYLE[ele.data("relationshipType") as string]?.color ?? "#94a3b8",
          "target-arrow-shape": "triangle",
          "curve-style": "bezier",
          label: "data(relationshipType)",
          "font-size": "9px",
          color: "#475569",
          "text-background-color": "#ffffff",
          "text-background-opacity": 0.9,
          "text-background-padding": "2px",
        },
      },
      {
        selector: "node:selected",
        style: {
          "border-color": "#2563eb",
          "border-width": 4,
        },
      },
    ];

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      style,
      layout: {
        name: "breadthfirst",
        roots: [`n${rootId}`],
        directed: false,
        spacingFactor: 1.4,
        animate: false,
      },
      wheelSensitivity: 0.2,
      minZoom: 0.2,
      maxZoom: 3,
    });

    cy.on("tap", "node", (ev) => {
      const data = ev.target.data();
      if (onNodeClick) onNodeClick(data.nodeId, data.resourceType);
    });

    cyRef.current = cy;
    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [graph, rootId, onNodeClick]);

  return <div ref={containerRef} className="w-full h-full bg-slate-50 rounded-md border border-slate-200" />;
}
