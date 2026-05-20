import { CiImportWizard } from "@/components/inventory/CiImportWizard";
import { sslCertificateApi } from "@/lib/api/sslCertificates";

export function SslCertificateImportPage() {
  return (
    <CiImportWizard
      titleKey="ssl_certificates.import_title"
      listPath="/inventory/ssl-certificates"
      importFn={(file) => sslCertificateApi.importFile(file)}
      downloadTemplate={(lang) => sslCertificateApi.downloadTemplate(lang)}
      templateFilename="ssl-certificate-template"
    />
  );
}
