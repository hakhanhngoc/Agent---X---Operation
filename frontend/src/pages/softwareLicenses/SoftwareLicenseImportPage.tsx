import { CiImportWizard } from "@/components/inventory/CiImportWizard";
import { softwareLicenseApi } from "@/lib/api/softwareLicenses";

export function SoftwareLicenseImportPage() {
  return (
    <CiImportWizard
      titleKey="software_licenses.import_title"
      listPath="/inventory/software-licenses"
      importFn={(file) => softwareLicenseApi.importFile(file)}
      downloadTemplate={(lang) => softwareLicenseApi.downloadTemplate(lang)}
      templateFilename="software-license-template"
    />
  );
}
