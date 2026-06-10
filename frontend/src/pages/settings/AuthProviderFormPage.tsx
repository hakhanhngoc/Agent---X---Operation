import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Field, SelectInput } from "@/components/forms/FormFields";
import {
  useAuthProviderDetail, useCreateAuthProvider, useUpdateAuthProvider
} from "@/hooks/useAuthProviders";
import type { ProviderType } from "@/types/authProvider";

const TYPES: ProviderType[] = ["SAML", "LDAP", "OIDC", "LOCAL"];

export function AuthProviderFormPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const isEdit = id != null;
  const navigate = useNavigate();
  const toast = useToast();
  const { data: existing } = useAuthProviderDetail(isEdit ? Number(id) : undefined);
  const createMut = useCreateAuthProvider();
  const updateMut = useUpdateAuthProvider();

  const [code, setCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [type, setType] = useState<ProviderType>("SAML");
  const [enabled, setEnabled] = useState(false);
  const [autoProvision, setAutoProvision] = useState(true);
  const [defaultRoles, setDefaultRoles] = useState("VIEWER");
  // SAML
  const [samlEntityId, setSamlEntityId] = useState("");
  const [samlSsoUrl, setSamlSsoUrl] = useState("");
  const [samlSloUrl, setSamlSloUrl] = useState("");
  const [samlSigningCert, setSamlSigningCert] = useState("");
  // LDAP
  const [ldapUrl, setLdapUrl] = useState("");
  const [ldapBaseDn, setLdapBaseDn] = useState("");
  const [ldapUserDnPattern, setLdapUserDnPattern] = useState("");
  const [ldapBindDn, setLdapBindDn] = useState("");
  const [ldapBindPassword, setLdapBindPassword] = useState("");
  const [ldapGroupSearchBase, setLdapGroupSearchBase] = useState("");
  const [ldapSyncCron, setLdapSyncCron] = useState("0 0 3 * * *");
  // Mapping JSON
  const [attrMapping, setAttrMapping] = useState("{\n  \"username\": \"NameID\",\n  \"email\": \"mail\",\n  \"fullName\": \"displayName\"\n}");
  const [groupMapping, setGroupMapping] = useState("{\n  \"agentx-admin\": \"ADMIN\",\n  \"agentx-owner\": \"OWNER\"\n}");

  useEffect(() => {
    if (existing) {
      setCode(existing.code);
      setDisplayName(existing.displayName);
      setType(existing.providerType);
      setEnabled(existing.enabled);
      setAutoProvision(existing.autoProvision);
      setDefaultRoles(existing.defaultRoles ?? "");
      setSamlEntityId(existing.samlEntityId ?? "");
      setSamlSsoUrl(existing.samlSsoUrl ?? "");
      setSamlSloUrl(existing.samlSloUrl ?? "");
      setSamlSigningCert("");
      setLdapUrl(existing.ldapUrl ?? "");
      setLdapBaseDn(existing.ldapBaseDn ?? "");
      setLdapUserDnPattern(existing.ldapUserDnPattern ?? "");
      setLdapBindDn(existing.ldapBindDn ?? "");
      setLdapBindPassword("");
      setLdapGroupSearchBase(existing.ldapGroupSearchBase ?? "");
      setLdapSyncCron(existing.ldapSyncCron ?? "0 0 3 * * *");
      try { setAttrMapping(JSON.stringify(existing.attributeMapping, null, 2)); } catch { /* ignore — malformed JSONB */ }
      try { setGroupMapping(JSON.stringify(existing.groupRoleMapping, null, 2)); } catch { /* ignore — malformed JSONB */ }
    }
  }, [existing]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !displayName.trim()) return;
    let attributeMapping = {};
    let groupRoleMapping = {};
    try { attributeMapping = JSON.parse(attrMapping); }
    catch { toast.error(t("auth_providers.attribute_mapping_invalid")); return; }
    try { groupRoleMapping = JSON.parse(groupMapping); }
    catch { toast.error(t("auth_providers.group_mapping_invalid")); return; }

    const req = {
      code: code.trim(), displayName: displayName.trim(),
      providerType: type, enabled, autoProvision,
      defaultRoles: defaultRoles.trim() || undefined,
      samlEntityId: samlEntityId || undefined,
      samlSsoUrl: samlSsoUrl || undefined,
      samlSloUrl: samlSloUrl || undefined,
      samlSigningCert: samlSigningCert || undefined,
      ldapUrl: ldapUrl || undefined,
      ldapBaseDn: ldapBaseDn || undefined,
      ldapUserDnPattern: ldapUserDnPattern || undefined,
      ldapBindDn: ldapBindDn || undefined,
      ldapBindPassword: ldapBindPassword || undefined,
      ldapGroupSearchBase: ldapGroupSearchBase || undefined,
      ldapSyncCron: ldapSyncCron || undefined,
      attributeMapping,
      groupRoleMapping,
    };

    try {
      if (isEdit) {
        await updateMut.mutateAsync({ id: Number(id), req });
        toast.success(t("auth_providers.updated"));
      } else {
        await createMut.mutateAsync(req);
        toast.success(t("auth_providers.created"));
      }
      navigate("/settings/auth-providers");
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">
          {isEdit ? t("auth_providers.edit_title") : t("auth_providers.new_title")}
        </h1>
        <Button variant="outline" onClick={() => navigate("/settings/auth-providers")}>
          <ArrowLeft className="h-4 w-4 mr-1" />{t("common.back")}
        </Button>
      </div>

      <form onSubmit={onSubmit} className="space-y-4 bg-white border border-slate-200 rounded-md p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Code" required>
            <Input value={code} onChange={(e) => setCode(e.target.value)} disabled={isEdit} />
          </Field>
          <Field label={t("auth_providers.display_name_label")} required>
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </Field>
          <Field label={t("auth_providers.type_label")} required>
            <SelectInput
              value={type}
              onChange={(e) => setType(e.target.value as ProviderType)}
              options={TYPES as unknown as readonly string[]}
            />
          </Field>
          <Field label="Default roles (csv)">
            <Input value={defaultRoles} onChange={(e) => setDefaultRoles(e.target.value)} placeholder="VIEWER,OWNER" />
          </Field>
        </div>

        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />Enabled
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={autoProvision} onChange={(e) => setAutoProvision(e.target.checked)} />
            Auto-provision user khi first login
          </label>
        </div>

        {type === "SAML" && (
          <div className="space-y-3 border border-slate-100 rounded-md p-3 bg-violet-50/30">
            <h3 className="text-sm font-semibold">SAML config</h3>
            <Field label="Entity ID">
              <Input value={samlEntityId} onChange={(e) => setSamlEntityId(e.target.value)} />
            </Field>
            <Field label="SSO URL">
              <Input value={samlSsoUrl} onChange={(e) => setSamlSsoUrl(e.target.value)} placeholder="https://login.microsoftonline.com/.../saml2" />
            </Field>
            <Field label="SLO URL (logout)">
              <Input value={samlSloUrl} onChange={(e) => setSamlSloUrl(e.target.value)} />
            </Field>
            <Field label={isEdit && existing?.hasSamlCert ? t("auth_providers.signing_cert_label_edit") : t("auth_providers.signing_cert_label")}>
              <textarea
                value={samlSigningCert}
                onChange={(e) => setSamlSigningCert(e.target.value)}
                rows={5}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                placeholder="-----BEGIN CERTIFICATE-----..."
              />
            </Field>
          </div>
        )}

        {type === "LDAP" && (
          <div className="space-y-3 border border-slate-100 rounded-md p-3 bg-amber-50/30">
            <h3 className="text-sm font-semibold">LDAP config</h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="URL">
                <Input value={ldapUrl} onChange={(e) => setLdapUrl(e.target.value)} placeholder="ldap://ldap.fpt.com:389" />
              </Field>
              <Field label="Base DN">
                <Input value={ldapBaseDn} onChange={(e) => setLdapBaseDn(e.target.value)} placeholder="DC=fpt,DC=com" />
              </Field>
              <Field label="User DN pattern">
                <Input value={ldapUserDnPattern} onChange={(e) => setLdapUserDnPattern(e.target.value)} placeholder="cn={0},ou=users" />
              </Field>
              <Field label="Bind DN">
                <Input value={ldapBindDn} onChange={(e) => setLdapBindDn(e.target.value)} />
              </Field>
              <Field label={isEdit && existing?.hasLdapPassword ? t("auth_providers.bind_password_label_edit") : t("auth_providers.bind_password_label")}>
                <Input type="password" value={ldapBindPassword} onChange={(e) => setLdapBindPassword(e.target.value)} />
              </Field>
              <Field label="Group search base">
                <Input value={ldapGroupSearchBase} onChange={(e) => setLdapGroupSearchBase(e.target.value)} />
              </Field>
              <Field label="Sync cron" className="col-span-2">
                <Input value={ldapSyncCron} onChange={(e) => setLdapSyncCron(e.target.value)} placeholder="0 0 3 * * *" />
              </Field>
            </div>
          </div>
        )}

        <Field label="Attribute mapping (JSON)">
          <textarea
            value={attrMapping}
            onChange={(e) => setAttrMapping(e.target.value)}
            rows={6}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
          />
        </Field>

        <Field label="Group → role mapping (JSON)">
          <textarea
            value={groupMapping}
            onChange={(e) => setGroupMapping(e.target.value)}
            rows={6}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
          />
        </Field>

        {(!code.trim() || !displayName.trim()) && (
          <Alert>{t("auth_providers.code_name_required")}</Alert>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <Button type="button" variant="outline" onClick={() => navigate("/settings/auth-providers")}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={!code.trim() || !displayName.trim()}>
            <Save className="h-4 w-4 mr-1" />{t("common.save")}
          </Button>
        </div>
      </form>
    </div>
  );
}
