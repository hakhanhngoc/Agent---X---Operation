import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Search as SearchIcon, Lock, Unlock, Trash2, KeyRound, Edit2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import {
  useDeleteUser,
  useResetUserPassword,
  useUpdateUserStatus,
  useUserList,
} from "@/hooks/useUsers";
import type { UserDetail } from "@/lib/api/users";
import { ResetPasswordDialog } from "./ResetPasswordDialog";

export function UserListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [filterQ, setFilterQ] = useState<string | undefined>(undefined);
  const [page, setPage] = useState(0);
  const [size] = useState(25);
  const [resetTarget, setResetTarget] = useState<UserDetail | null>(null);

  const { data, isLoading, error } = useUserList(filterQ, page, size, "username,asc");
  const statusMut = useUpdateUserStatus();
  const deleteMut = useDeleteUser();
  const resetMut = useResetUserPassword();

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setFilterQ(q || undefined);
    setPage(0);
  };

  // Live-search: tự update filterQ sau 350ms khi user dừng gõ.
  useEffect(() => {
    const id = setTimeout(() => {
      setFilterQ(q || undefined);
      setPage(0);
    }, 350);
    return () => clearTimeout(id);
  }, [q]);

  const toggleStatus = async (u: UserDetail) => {
    const next = u.status === "ACTIVE" ? "LOCKED" : "ACTIVE";
    try {
      await statusMut.mutateAsync({ id: u.id, req: { status: next, lockedUntil: null } });
      toast.success(
        next === "LOCKED" ? t("users.lock") : t("users.unlock"),
        u.username
      );
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const onDelete = async (u: UserDetail) => {
    if (!confirm(t("users.confirm_delete", { username: u.username }))) return;
    try {
      await deleteMut.mutateAsync(u.id);
      toast.success(t("common.deleted"), u.username);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const columns: Column<UserDetail>[] = [
    {
      key: "username",
      header: t("users.username"),
      cell: (u) => (
        <button
          type="button"
          className="text-slate-900 font-medium hover:underline"
          onClick={() => navigate(`/users/${u.id}/edit`)}
        >
          {u.username}
        </button>
      ),
      width: "12rem",
    },
    { key: "fullName", header: t("users.full_name"), cell: (u) => u.fullName ?? "—" },
    { key: "email", header: t("users.email"), cell: (u) => u.email, width: "16rem" },
    {
      key: "roles",
      header: t("users.roles"),
      cell: (u) => (
        <div className="flex flex-wrap gap-1">
          {u.roles.map((r) => (
            <span key={r} className="inline-flex px-2 py-0.5 rounded text-xs bg-slate-100 text-slate-700">
              {r}
            </span>
          ))}
        </div>
      ),
      width: "14rem",
    },
    {
      key: "status",
      header: t("users.status"),
      cell: (u) => <StatusBadge status={u.status} />,
      width: "7rem",
    },
    {
      key: "mfa",
      header: "MFA",
      cell: (u) => (
        <span className={u.mfaEnabled ? "text-emerald-700 text-xs" : "text-slate-400 text-xs"}>
          {u.mfaEnabled ? "ON" : "OFF"}
        </span>
      ),
      width: "5rem",
    },
    {
      key: "lastLogin",
      header: t("users.last_login"),
      cell: (u) => (u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : "—"),
      width: "14rem",
    },
    {
      key: "actions",
      header: "",
      width: "13rem",
      cell: (u) => (
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" title={t("common.edit")} onClick={() => navigate(`/users/${u.id}/edit`)}>
            <Edit2 className="h-3 w-3" />
          </Button>
          <Button size="sm" variant="ghost" title={t("users.reset_password")} onClick={() => setResetTarget(u)}>
            <KeyRound className="h-3 w-3" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            title={u.status === "ACTIVE" ? t("users.lock") : t("users.unlock")}
            onClick={() => toggleStatus(u)}
            disabled={statusMut.isPending}
          >
            {u.status === "ACTIVE" ? <Lock className="h-3 w-3 text-amber-600" /> : <Unlock className="h-3 w-3 text-emerald-600" />}
          </Button>
          <Button size="sm" variant="ghost" title={t("common.delete")} onClick={() => onDelete(u)}>
            <Trash2 className="h-3 w-3 text-red-600" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("nav.users")}</h1>
        <Button onClick={() => navigate("/users/new")}>
          <Plus className="h-4 w-4 mr-1" />
          {t("users.create")}
        </Button>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("users.search_placeholder")}
            className="pl-9"
          />
        </div>
        <Button type="submit" variant="outline">{t("common.search")}</Button>
      </form>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <DataTable<UserDetail>
        data={data?.content ?? []}
        columns={columns}
        rowKey={(u) => u.id}
        loading={isLoading}
      />

      {data && (
        <Pagination
          page={data.page}
          totalPages={data.totalPages}
          totalElements={data.totalElements}
          onPageChange={setPage}
        />
      )}

      {resetTarget && (
        <ResetPasswordDialog
          user={resetTarget}
          onClose={() => setResetTarget(null)}
          onSubmit={async (req) => {
            await resetMut.mutateAsync({ id: resetTarget.id, req });
            toast.success(t("users.reset_password_done"), resetTarget.username);
            setResetTarget(null);
          }}
        />
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: "ACTIVE" | "LOCKED" | "DISABLED" }) {
  const cfg: Record<string, string> = {
    ACTIVE: "bg-emerald-100 text-emerald-800",
    LOCKED: "bg-amber-100 text-amber-800",
    DISABLED: "bg-slate-200 text-slate-700",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${cfg[status]}`}>
      {status}
    </span>
  );
}
