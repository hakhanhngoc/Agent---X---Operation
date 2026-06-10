import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Edit, Trash2, X, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Field, SelectInput } from "@/components/forms/FormFields";
import {
  useCredentialList, useCreateCredential, useDeleteCredential, useUpdateCredential
} from "@/hooks/useDiscovery";
import type { CredentialType, DiscoveryCredential } from "@/types/discovery";

const CRED_TYPES: CredentialType[] = ["SSH_PASSWORD", "SSH_KEY", "WINRM", "SNMP_V2", "SNMP_V3"];

export function DiscoveryCredentialsPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const { data: creds = [], error } = useCredentialList();
  const createMut = useCreateCredential();
  const updateMut = useUpdateCredential();
  const deleteMut = useDeleteCredential();

  const [editing, setEditing] = useState<DiscoveryCredential | "new" | null>(null);

  const [name, setName] = useState("");
  const [credType, setCredType] = useState<CredentialType>("SSH_PASSWORD");
  const [secret, setSecret] = useState("");
  const [username, setUsername] = useState("");
  const [scopeCidr, setScopeCidr] = useState("");
  const [scopeTag, setScopeTag] = useState("");
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    if (editing && editing !== "new") {
      setName(editing.name);
      setCredType(editing.credentialType);
      setSecret("");
      setUsername(editing.username ?? "");
      setScopeCidr(editing.scopeCidr ?? "");
      setScopeTag(editing.scopeTag ?? "");
      setEnabled(editing.enabled);
    } else if (editing === "new") {
      setName(""); setCredType("SSH_PASSWORD"); setSecret("");
      setUsername(""); setScopeCidr(""); setScopeTag(""); setEnabled(true);
    }
  }, [editing]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const req = {
      name: name.trim(),
      credentialType: credType,
      secret: secret || undefined,
      username: username.trim() || undefined,
      scopeCidr: scopeCidr.trim() || undefined,
      scopeTag: scopeTag.trim() || undefined,
      enabled,
    };
    try {
      if (editing === "new") {
        await createMut.mutateAsync(req);
        toast.success(t("credentials.created"));
      } else if (editing) {
        await updateMut.mutateAsync({ id: editing.id, req });
        toast.success(t("credentials.updated"));
      }
      setEditing(null);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const onDelete = async (c: DiscoveryCredential) => {
    if (!confirm(t("common.confirm_delete", { name: c.name }))) return;
    try {
      await deleteMut.mutateAsync(c.id);
      toast.success(t("common.deleted"));
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("credentials.title")}</h1>
        <Button onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4 mr-1" />{t("common.create")}
        </Button>
      </div>

      <p className="text-sm text-slate-600">{t("credentials.help")}</p>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-slate-700">{t("credentials.col_name")}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">{t("credentials.col_type")}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Username</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Scope</th>
              <th className="text-center px-3 py-2 font-medium text-slate-700">Enabled</th>
              <th className="px-3 py-2 w-24"></th>
            </tr>
          </thead>
          <tbody>
            {creds.map((c) => (
              <tr key={c.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 font-medium">{c.name}</td>
                <td className="px-3 py-2 font-mono text-xs">{c.credentialType}</td>
                <td className="px-3 py-2 text-xs">{c.username ?? "—"}</td>
                <td className="px-3 py-2 text-xs">{c.scopeCidr ?? c.scopeTag ?? "—"}</td>
                <td className="px-3 py-2 text-center">
                  {c.enabled ? <span className="text-emerald-600">✓</span> : <span className="text-slate-400">✗</span>}
                </td>
                <td className="px-3 py-2">
                  <div className="flex gap-1 justify-end">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(c)}>
                      <Edit className="h-3 w-3" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => onDelete(c)}>
                      <Trash2 className="h-3 w-3 text-red-600" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {creds.length === 0 && (
              <tr><td colSpan={6} className="text-center text-sm text-slate-400 py-6">{t("credentials.no_credential")}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setEditing(null)}>
          <div className="bg-white rounded-md shadow-xl w-full max-w-lg p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">
                {editing === "new" ? t("credentials.new_title") : t("credentials.edit_title")}
              </h3>
              <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={onSubmit} className="space-y-3">
              <Field label={t("credentials.name_label")} required>
                <Input value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t("credentials.type_label")} required>
                  <SelectInput
                    value={credType}
                    onChange={(e) => setCredType(e.target.value as CredentialType)}
                    options={CRED_TYPES as unknown as readonly string[]}
                  />
                </Field>
                <Field label="Username">
                  <Input value={username} onChange={(e) => setUsername(e.target.value)} />
                </Field>
              </div>
              <Field label={editing === "new" ? t("credentials.secret_label") : t("credentials.secret_label_edit")}>
                <Input
                  type="password"
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  placeholder={editing !== "new" && (editing as DiscoveryCredential).hasSecret ? t("credentials.secret_placeholder_kept") : ""}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Scope CIDR">
                  <Input value={scopeCidr} onChange={(e) => setScopeCidr(e.target.value)} placeholder="10.0.0.0/24" />
                </Field>
                <Field label="Scope tag">
                  <Input value={scopeTag} onChange={(e) => setScopeTag(e.target.value)} />
                </Field>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
                Enabled
              </label>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                  {t("common.cancel")}
                </Button>
                <Button type="submit" disabled={!name.trim()}>
                  <Save className="h-4 w-4 mr-1" />{t("common.save")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
