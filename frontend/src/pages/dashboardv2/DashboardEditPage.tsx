import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Save, Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Field, SelectInput } from "@/components/forms/FormFields";
import {
  useCreateDashboard, useDashboardDetail, useUpdateDashboard
} from "@/hooks/useDashboardsV2";
import type { WidgetRequest, WidgetType } from "@/types/dashboardv2";

const WIDGET_TYPES: WidgetType[] = [
  "KPI_CARD", "COUNT_BY_DIMENSION", "EXPIRING_LIST",
  "INCIDENT_LIST", "RECENT_ACTIVITY", "TEXT_BLOCK"
];

const KPI_METRICS = [
  "ci.total", "incident.open",
  "ssl.expiring_60", "license.expiring_60", "contract.expiring_60",
];

const DIMENSIONS = [
  "status", "environment", "criticality", "resource_type",
  "incident_severity", "incident_status",
];

export function DashboardEditPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const isEdit = id != null;
  const navigate = useNavigate();
  const toast = useToast();
  const { data: existing } = useDashboardDetail(isEdit ? Number(id) : undefined);
  const createMut = useCreateDashboard();
  const updateMut = useUpdateDashboard();

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [shared, setShared] = useState(false);
  const [widgets, setWidgets] = useState<WidgetRequest[]>([]);

  useEffect(() => {
    if (existing) {
      setCode(existing.code);
      setName(existing.name);
      setDescription(existing.description ?? "");
      setShared(existing.isShared);
      setWidgets(existing.widgets.map((w) => ({
        widgetType: w.widgetType,
        title: w.title,
        position: w.position,
        cols: w.cols,
        rows: w.rows,
        config: w.config,
      })));
    }
  }, [existing]);

  const addWidget = () => {
    setWidgets((ws) => [...ws, {
      widgetType: "KPI_CARD", title: t("dashboards.new_widget_title"), position: ws.length, cols: 4, rows: 1,
      config: { metric: "ci.total" },
    }]);
  };

  const updateWidget = (i: number, patch: Partial<WidgetRequest>) => {
    setWidgets((ws) => ws.map((w, idx) => idx === i ? { ...w, ...patch } : w));
  };

  const moveWidget = (i: number, dir: -1 | 1) => {
    setWidgets((ws) => {
      const next = [...ws];
      const j = i + dir;
      if (j < 0 || j >= next.length) return ws;
      const a = next[i]!;
      const b = next[j]!;
      next[i] = b;
      next[j] = a;
      return next.map((w, idx) => ({ ...w, position: idx }));
    });
  };

  const removeWidget = (i: number) => {
    setWidgets((ws) => ws.filter((_, idx) => idx !== i));
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    const req = {
      code: code.trim(),
      name: name.trim(),
      description: description.trim() || undefined,
      shared,
      widgets,
    };
    try {
      if (isEdit) {
        await updateMut.mutateAsync({ id: Number(id), req });
        toast.success(t("dashboards.updated"));
      } else {
        await createMut.mutateAsync(req);
        toast.success(t("dashboards.created"));
      }
      navigate("/dashboards");
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">
          {isEdit ? t("dashboards.edit_title") : t("dashboards.new_title")}
        </h1>
        <Button variant="outline" onClick={() => navigate("/dashboards")}>
          <ArrowLeft className="h-4 w-4 mr-1" />{t("common.back")}
        </Button>
      </div>

      <form onSubmit={onSubmit} className="space-y-4 bg-white border border-slate-200 rounded-md p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("dashboards.field_code")} required>
            <Input value={code} onChange={(e) => setCode(e.target.value)} disabled={isEdit} />
          </Field>
          <Field label={t("dashboards.field_name")} required>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t("dashboards.field_description")} className="col-span-2">
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label={t("dashboards.field_share")} className="col-span-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
              {shared ? t("dashboards.shared_label") : t("dashboards.private_label")}
            </label>
          </Field>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <h3 className="text-sm font-semibold">Widgets ({widgets.length})</h3>
          <Button type="button" size="sm" onClick={addWidget}>
            <Plus className="h-4 w-4 mr-1" />Thêm widget
          </Button>
        </div>

        <ul className="space-y-3">
          {widgets.map((w, i) => (
            <li key={i} className="border border-slate-200 rounded-md p-3 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-slate-500">#{i}</span>
                <Input value={w.title} onChange={(e) => updateWidget(i, { title: e.target.value })} className="flex-1" />
                <Button type="button" size="sm" variant="ghost" onClick={() => moveWidget(i, -1)}><ArrowUp className="h-3 w-3" /></Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => moveWidget(i, 1)}><ArrowDown className="h-3 w-3" /></Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => removeWidget(i)}>
                  <Trash2 className="h-3 w-3 text-red-600" />
                </Button>
              </div>
              <div className="grid grid-cols-4 gap-2 text-xs">
                <label className="block">
                  <span className="text-slate-600">{t("dashboards.widget_type_label")}</span>
                  <SelectInput
                    value={w.widgetType}
                    onChange={(e) => updateWidget(i, {
                      widgetType: e.target.value as WidgetType,
                      config: defaultConfig(e.target.value as WidgetType),
                    })}
                    options={WIDGET_TYPES as unknown as readonly string[]}
                  />
                </label>
                <label className="block">
                  <span className="text-slate-600">Cols (1-12)</span>
                  <Input type="number" min="1" max="12" value={w.cols ?? 4}
                    onChange={(e) => updateWidget(i, { cols: Number(e.target.value) })} />
                </label>
                <label className="block">
                  <span className="text-slate-600">Rows (1-12)</span>
                  <Input type="number" min="1" max="12" value={w.rows ?? 2}
                    onChange={(e) => updateWidget(i, { rows: Number(e.target.value) })} />
                </label>
                <WidgetConfigEditor widget={w} onChange={(cfg) => updateWidget(i, { config: cfg })} />
              </div>
            </li>
          ))}
        </ul>

        {(!code.trim() || !name.trim()) && (
          <Alert>{t("dashboards.code_name_required")}</Alert>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <Button type="button" variant="outline" onClick={() => navigate("/dashboards")}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={!code.trim() || !name.trim()}>
            <Save className="h-4 w-4 mr-1" />{t("common.save")}
          </Button>
        </div>
      </form>
    </div>
  );
}

function defaultConfig(type: WidgetType): Record<string, unknown> {
  switch (type) {
    case "KPI_CARD": return { metric: "ci.total" };
    case "COUNT_BY_DIMENSION": return { dimension: "status" };
    case "EXPIRING_LIST": return { days: 90, types: ["ssl", "license", "contract"], limit: 20 };
    case "INCIDENT_LIST": return { limit: 10 };
    case "RECENT_ACTIVITY": return { limit: 10 };
    case "TEXT_BLOCK": return { markdown: "" };
  }
}

function WidgetConfigEditor({ widget, onChange }: {
  widget: WidgetRequest;
  onChange: (cfg: Record<string, unknown>) => void;
}) {
  const cfg = widget.config ?? {};
  switch (widget.widgetType) {
    case "KPI_CARD":
      return (
        <label className="block">
          <span className="text-slate-600">Metric</span>
          <SelectInput
            value={String(cfg.metric ?? "")}
            onChange={(e) => onChange({ ...cfg, metric: e.target.value })}
            options={KPI_METRICS as unknown as readonly string[]}
          />
        </label>
      );
    case "COUNT_BY_DIMENSION":
      return (
        <label className="block">
          <span className="text-slate-600">Dimension</span>
          <SelectInput
            value={String(cfg.dimension ?? "status")}
            onChange={(e) => onChange({ ...cfg, dimension: e.target.value })}
            options={DIMENSIONS as unknown as readonly string[]}
          />
        </label>
      );
    case "EXPIRING_LIST":
      return (
        <label className="block">
          <span className="text-slate-600">Days</span>
          <Input
            type="number"
            value={Number(cfg.days ?? 90)}
            onChange={(e) => onChange({ ...cfg, days: Number(e.target.value) })}
          />
        </label>
      );
    case "INCIDENT_LIST":
    case "RECENT_ACTIVITY":
      return (
        <label className="block">
          <span className="text-slate-600">Limit</span>
          <Input
            type="number"
            value={Number(cfg.limit ?? 10)}
            onChange={(e) => onChange({ ...cfg, limit: Number(e.target.value) })}
          />
        </label>
      );
    case "TEXT_BLOCK":
      return null;
  }
}
