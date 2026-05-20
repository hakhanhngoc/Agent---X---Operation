import { CiImportWizard } from "@/components/inventory/CiImportWizard";
import { databaseApi } from "@/lib/api/databases";

export function DatabaseImportPage() {
  return (
    <CiImportWizard
      titleKey="databases.import_title"
      listPath="/inventory/databases"
      importFn={(file) => databaseApi.importFile(file)}
      downloadTemplate={(lang) => databaseApi.downloadTemplate(lang)}
      templateFilename="database-template"
    />
  );
}
