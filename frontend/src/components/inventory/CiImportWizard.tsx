import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Download, Upload } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { DataTable, type Column } from "@/components/ui/DataTable";
import type { ImportError, ImportResult } from "@/types/import";

interface Props {
  titleKey: string;
  listPath: string;
  importFn: (file: File) => Promise<ImportResult>;
  downloadTemplate: (lang: "vi" | "en") => Promise<Blob>;
  templateFilename: string;
}

export function CiImportWizard({ titleKey, listPath, importFn, downloadTemplate, templateFilename }: Props) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onDownloadTemplate = async () => {
    const blob = await downloadTemplate(i18n.language as "vi" | "en");
    download(blob, `${templateFilename}-${i18n.language}.xlsx`);
  };

  const onSubmit = async () => {
    if (!file) return;
    setError(null);
    setResult(null);
    setSubmitting(true);
    try {
      setResult(await importFn(file));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const errorColumns: Column<ImportError>[] = [
    { key: "row", header: t("import.row"), cell: (e) => e.rowNum, width: "5rem" },
    { key: "col", header: t("import.column"), cell: (e) => e.column ?? "—", width: "12rem" },
    { key: "msg", header: t("import.message"), cell: (e) => `${e.messageKey}${e.args.length ? ` (${e.args.join(", ")})` : ""}` },
  ];

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => navigate(listPath)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-2xl font-bold text-slate-900">{t(titleKey)}</h1>
      </div>

      <Card>
        <CardHeader><CardTitle>{t("import.step1")}</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm text-slate-600 mb-3">{t("import.step1_desc")}</p>
          <Button variant="outline" onClick={onDownloadTemplate}>
            <Download className="h-4 w-4 mr-1" />
            {t("import.download_template")} ({i18n.language})
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("import.step2")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx"
            className="block w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-slate-900 file:text-white hover:file:bg-slate-700"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setResult(null);
              setError(null);
            }}
          />
          <div className="flex gap-2">
            <Button onClick={onSubmit} disabled={!file || submitting}>
              <Upload className="h-4 w-4 mr-1" />
              {submitting ? t("common.loading") : t("import.upload")}
            </Button>
            {file && (
              <Button variant="ghost" onClick={() => {
                setFile(null); setResult(null);
                if (inputRef.current) inputRef.current.value = "";
              }}>{t("common.cancel")}</Button>
            )}
          </div>
          <p className="text-xs text-slate-500">{t("import.limit_hint")}</p>
        </CardContent>
      </Card>

      {error && <Alert variant="destructive">{error}</Alert>}

      {result && result.status === "SUCCESS" && (
        <Alert variant="info">
          {t("import.success", { count: result.successCount })}
          <Button variant="link" className="ml-2" onClick={() => navigate(listPath)}>
            {t("import.view_list")}
          </Button>
        </Alert>
      )}

      {result && result.status === "FAILED" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-red-700">{t("import.failed_title", { count: result.errorCount })}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-600 mb-3">{t("import.failed_desc")}</p>
            <DataTable<ImportError>
              data={result.errors}
              columns={errorColumns}
              rowKey={(e) => `${e.rowNum}-${e.column ?? "row"}-${e.messageKey}`}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
