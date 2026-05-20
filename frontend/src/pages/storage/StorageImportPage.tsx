import { CiImportWizard } from "@/components/inventory/CiImportWizard";
import { storageApi } from "@/lib/api/storage";

export function StorageImportPage() {
  return (
    <CiImportWizard
      titleKey="storage.import_title"
      listPath="/inventory/storage"
      importFn={(file) => storageApi.importFile(file)}
      downloadTemplate={(lang) => storageApi.downloadTemplate(lang)}
      templateFilename="storage-template"
    />
  );
}
