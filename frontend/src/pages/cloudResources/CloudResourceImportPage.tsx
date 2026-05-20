import { CiImportWizard } from "@/components/inventory/CiImportWizard";
import { cloudResourceApi } from "@/lib/api/cloudResources";

export function CloudResourceImportPage() {
  return (
    <CiImportWizard
      titleKey="cloud_resources.import_title"
      listPath="/inventory/cloud-resources"
      importFn={(file) => cloudResourceApi.importFile(file)}
      downloadTemplate={(lang) => cloudResourceApi.downloadTemplate(lang)}
      templateFilename="cloud-resource-template"
    />
  );
}
