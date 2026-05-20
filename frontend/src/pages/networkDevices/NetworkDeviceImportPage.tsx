import { CiImportWizard } from "@/components/inventory/CiImportWizard";
import { networkDeviceApi } from "@/lib/api/networkDevices";

export function NetworkDeviceImportPage() {
  return (
    <CiImportWizard
      titleKey="network_devices.import_title"
      listPath="/inventory/network-devices"
      importFn={(file) => networkDeviceApi.importFile(file)}
      downloadTemplate={(lang) => networkDeviceApi.downloadTemplate(lang)}
      templateFilename="network-device-template"
    />
  );
}
