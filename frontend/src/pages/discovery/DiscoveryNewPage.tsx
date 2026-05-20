import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Play } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Field, SelectInput } from "@/components/forms/FormFields";
import { useRunSession } from "@/hooks/useDiscovery";
import type { ProbeType } from "@/types/discovery";

const PROBE_TYPES: ProbeType[] = ["FILE_IMPORT", "MANUAL_BATCH", "SNMP_SCAN", "SSH_PROBE", "WINRM_PROBE"];

const SAMPLE = `[
  {
    "type": "SERVER",
    "hostname": "srv-discovered-01",
    "fqdn": "srv-discovered-01.agentx.local",
    "ip": "10.99.0.10",
    "mac": "00:50:56:aa:bb:cc",
    "serial": "DSC-001-XYZ",
    "vendor": "Dell",
    "model": "PowerEdge R740",
    "fingerprint": { "cpu_cores": 16, "ram_gb": 64, "os": "Ubuntu 22.04" }
  }
]`;

export function DiscoveryNewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const runMut = useRunSession();

  const [name, setName] = useState("");
  const [probeType, setProbeType] = useState<ProbeType>("FILE_IMPORT");
  const [targetScope, setTargetScope] = useState("");
  const [inputJson, setInputJson] = useState(SAMPLE);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    let input: unknown = undefined;
    if (probeType === "FILE_IMPORT" || probeType === "MANUAL_BATCH") {
      try { input = JSON.parse(inputJson); }
      catch {
        toast.error(t("common.operation_failed"), "JSON không hợp lệ");
        return;
      }
    }
    try {
      const s = await runMut.mutateAsync({
        name: name.trim(),
        probeType,
        targetScope: targetScope.trim() || undefined,
        input,
      });
      toast.success(t("discovery.session_started"));
      navigate(`/discovery/${s.id}`);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const isStub = probeType === "SNMP_SCAN" || probeType === "SSH_PROBE" || probeType === "WINRM_PROBE";

  return (
    <div className="space-y-4 max-w-3xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("discovery.new_session")}</h1>
        <Button variant="outline" onClick={() => navigate("/discovery")}>
          <ArrowLeft className="h-4 w-4 mr-1" />{t("common.back")}
        </Button>
      </div>

      <form onSubmit={onSubmit} className="space-y-3 bg-white border border-slate-200 rounded-md p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tên session" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="vd: Scan DC1 servers" />
          </Field>
          <Field label="Probe type" required>
            <SelectInput
              value={probeType}
              onChange={(e) => setProbeType(e.target.value as ProbeType)}
              options={PROBE_TYPES as unknown as readonly string[]}
            />
          </Field>
          <Field label="Target scope (CIDR / hostlist)" className="col-span-2">
            <Input value={targetScope} onChange={(e) => setTargetScope(e.target.value)} placeholder="10.0.0.0/24" />
          </Field>
        </div>

        {isStub && (
          <Alert variant="destructive">
            {probeType} chưa được implement ở pilot. Vẫn có thể submit để xem error log, hoặc dùng FILE_IMPORT để upload JSON từ tool ngoài.
          </Alert>
        )}

        {(probeType === "FILE_IMPORT" || probeType === "MANUAL_BATCH") && (
          <Field label="Findings (JSON array)" required>
            <textarea
              value={inputJson}
              onChange={(e) => setInputJson(e.target.value)}
              rows={14}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </Field>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <Button type="button" variant="outline" onClick={() => navigate("/discovery")}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={!name.trim() || runMut.isPending}>
            <Play className="h-4 w-4 mr-1" />{t("discovery.start_scan")}
          </Button>
        </div>
      </form>
    </div>
  );
}
