import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Edit, Trash2, CheckCircle2, ShieldCheck, ServerCog } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import {
  useAuthProviderList, useDeleteAuthProvider, useTestAuthProvider
} from "@/hooks/useAuthProviders";
import type { AuthProvider, ProviderType } from "@/types/authProvider";

const TYPE_COLOR: Record<ProviderType, string> = {
  SAML:  "bg-violet-100 text-violet-800",
  LDAP:  "bg-amber-100 text-amber-800",
  OIDC:  "bg-blue-100 text-blue-800",
  LOCAL: "bg-slate-100 text-slate-700",
};

export function AuthProvidersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: providers = [], error } = useAuthProviderList();
  const deleteMut = useDeleteAuthProvider();
  const testMut = useTestAuthProvider();

  const onDelete = async (p: AuthProvider) => {
    if (p.code === "LOCAL") {
      toast.error("Không thể xoá LOCAL provider");
      return;
    }
    if (!confirm(t("common.confirm_delete", { name: p.displayName }))) return;
    try {
      await deleteMut.mutateAsync(p.id);
      toast.success(t("common.deleted"));
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const onTest = async (p: AuthProvider) => {
    try {
      const r = await testMut.mutateAsync(p.id);
      if (r.ok) toast.success(t("auth_providers.test_ok"), r.message);
      else toast.warning(t("auth_providers.test_partial"), r.message);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-slate-500" />
          {t("auth_providers.title")}
        </h1>
        <Button onClick={() => navigate("/settings/auth-providers/new")}>
          <Plus className="h-4 w-4 mr-1" />{t("common.create")}
        </Button>
      </div>

      <p className="text-sm text-slate-600">{t("auth_providers.help")}</p>

      <Alert>
        SAML/LDAP/OIDC chỉ là scaffold ở pilot. Phase 9.5 sẽ implement Spring Security SAML2 + ldaptive bind. Hiện tại chỉ LOCAL hoạt động.
      </Alert>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Code</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Tên hiển thị</th>
              <th className="text-center px-3 py-2 font-medium text-slate-700">Loại</th>
              <th className="text-center px-3 py-2 font-medium text-slate-700">Enabled</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Endpoint</th>
              <th className="px-3 py-2 w-40"></th>
            </tr>
          </thead>
          <tbody>
            {providers.map((p) => (
              <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 font-mono text-xs">{p.code}</td>
                <td className="px-3 py-2 font-medium">{p.displayName}</td>
                <td className="px-3 py-2 text-center">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${TYPE_COLOR[p.providerType]}`}>
                    {p.providerType}
                  </span>
                </td>
                <td className="px-3 py-2 text-center">
                  {p.enabled ? <CheckCircle2 className="h-4 w-4 text-emerald-600 inline" /> : <span className="text-slate-400">—</span>}
                </td>
                <td className="px-3 py-2 text-xs text-slate-500 truncate max-w-[18rem]">
                  {p.providerType === "SAML" ? p.samlSsoUrl : p.providerType === "LDAP" ? p.ldapUrl : "—"}
                </td>
                <td className="px-3 py-2">
                  <div className="flex gap-1 justify-end">
                    <Button size="sm" variant="ghost" onClick={() => onTest(p)}>
                      <ServerCog className="h-3 w-3" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => navigate(`/settings/auth-providers/${p.id}/edit`)}>
                      <Edit className="h-3 w-3" />
                    </Button>
                    {p.code !== "LOCAL" && (
                      <Button size="sm" variant="ghost" onClick={() => onDelete(p)}>
                        <Trash2 className="h-3 w-3 text-red-600" />
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {providers.length === 0 && (
              <tr><td colSpan={6} className="text-center text-sm text-slate-400 py-6">Chưa có provider nào</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
