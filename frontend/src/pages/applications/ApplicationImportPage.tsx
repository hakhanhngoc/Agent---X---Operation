import { CiImportWizard } from "@/components/inventory/CiImportWizard";
import { applicationApi } from "@/lib/api/applications";

export function ApplicationImportPage() {
  return (
    <CiImportWizard
      titleKey="applications.import_title"
      listPath="/inventory/applications"
      importFn={(file) => applicationApi.importFile(file)}
      downloadTemplate={(lang) => applicationApi.downloadTemplate(lang)}
      templateFilename="application-template"
    />
  );
}
