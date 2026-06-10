import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { LoginPage } from "@/pages/LoginPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { ProfilePage } from "@/pages/ProfilePage";
import { ChangePasswordPage } from "@/pages/ChangePasswordPage";
import { AuditLogPage } from "@/pages/AuditLogPage";
import { ServerListPage } from "@/pages/servers/ServerListPage";
import { ServerDetailPage } from "@/pages/servers/ServerDetailPage";
import { ServerFormPage } from "@/pages/servers/ServerFormPage";
import { ServerImportPage } from "@/pages/servers/ServerImportPage";
import { DatabaseListPage } from "@/pages/databases/DatabaseListPage";
import { DatabaseDetailPage } from "@/pages/databases/DatabaseDetailPage";
import { DatabaseFormPage } from "@/pages/databases/DatabaseFormPage";
import { DatabaseImportPage } from "@/pages/databases/DatabaseImportPage";
import { ApplicationListPage } from "@/pages/applications/ApplicationListPage";
import { ApplicationDetailPage } from "@/pages/applications/ApplicationDetailPage";
import { ApplicationFormPage } from "@/pages/applications/ApplicationFormPage";
import { ApplicationImportPage } from "@/pages/applications/ApplicationImportPage";
import { UserListPage } from "@/pages/users/UserListPage";
import { UserFormPage } from "@/pages/users/UserFormPage";
import { DependencyGraphPage } from "@/pages/inventory/DependencyGraphPage";
import { InventoryDiscoveryPage } from "@/pages/inventory-discovery/InventoryDiscoveryPage";
import { NetworkDeviceListPage } from "@/pages/networkDevices/NetworkDeviceListPage";
import { NetworkDeviceDetailPage } from "@/pages/networkDevices/NetworkDeviceDetailPage";
import { NetworkDeviceFormPage } from "@/pages/networkDevices/NetworkDeviceFormPage";
import { NetworkDeviceImportPage } from "@/pages/networkDevices/NetworkDeviceImportPage";
import { StorageListPage } from "@/pages/storage/StorageListPage";
import { StorageDetailPage } from "@/pages/storage/StorageDetailPage";
import { StorageFormPage } from "@/pages/storage/StorageFormPage";
import { StorageImportPage } from "@/pages/storage/StorageImportPage";
import { SslCertificateListPage } from "@/pages/sslCertificates/SslCertificateListPage";
import { SslCertificateDetailPage } from "@/pages/sslCertificates/SslCertificateDetailPage";
import { SslCertificateFormPage } from "@/pages/sslCertificates/SslCertificateFormPage";
import { SslCertificateImportPage } from "@/pages/sslCertificates/SslCertificateImportPage";
import { SoftwareLicenseListPage } from "@/pages/softwareLicenses/SoftwareLicenseListPage";
import { SoftwareLicenseDetailPage } from "@/pages/softwareLicenses/SoftwareLicenseDetailPage";
import { SoftwareLicenseFormPage } from "@/pages/softwareLicenses/SoftwareLicenseFormPage";
import { SoftwareLicenseImportPage } from "@/pages/softwareLicenses/SoftwareLicenseImportPage";
import { CloudResourceListPage } from "@/pages/cloudResources/CloudResourceListPage";
import { CloudResourceDetailPage } from "@/pages/cloudResources/CloudResourceDetailPage";
import { CloudResourceFormPage } from "@/pages/cloudResources/CloudResourceFormPage";
import { CloudResourceImportPage } from "@/pages/cloudResources/CloudResourceImportPage";
import { InboxPage } from "@/pages/notifications/InboxPage";
import { SubscriptionSettingsPage } from "@/pages/notifications/SubscriptionSettingsPage";
import { ContractListPage } from "@/pages/contracts/ContractListPage";
import { ContractDetailPage } from "@/pages/contracts/ContractDetailPage";
import { ContractFormPage } from "@/pages/contracts/ContractFormPage";
import { IncidentListPage } from "@/pages/incidents/IncidentListPage";
import { IncidentDetailPage } from "@/pages/incidents/IncidentDetailPage";
import { IncidentNewPage } from "@/pages/incidents/IncidentNewPage";
import { RunbookListPage } from "@/pages/runbooks/RunbookListPage";
import { RunbookDetailPage } from "@/pages/runbooks/RunbookDetailPage";
import { RunbookFormPage } from "@/pages/runbooks/RunbookFormPage";
import { RcaRulesPage } from "@/pages/settings/RcaRulesPage";
import { RcaRuleFormPage } from "@/pages/settings/RcaRuleFormPage";
import { DashboardListPage } from "@/pages/dashboardv2/DashboardListPage";
import { DashboardViewPage } from "@/pages/dashboardv2/DashboardViewPage";
import { DashboardEditPage } from "@/pages/dashboardv2/DashboardEditPage";
import { ReportsPage } from "@/pages/reports/ReportsPage";
import { DiscoveryListPage } from "@/pages/discovery/DiscoveryListPage";
import { DiscoveryNewPage } from "@/pages/discovery/DiscoveryNewPage";
import { DiscoveryDetailPage } from "@/pages/discovery/DiscoveryDetailPage";
import { DiscoveryCredentialsPage } from "@/pages/settings/DiscoveryCredentialsPage";
import { AuthProvidersPage } from "@/pages/settings/AuthProvidersPage";
import { AuthProviderFormPage } from "@/pages/settings/AuthProviderFormPage";
import { SecurityEventsPage } from "@/pages/settings/SecurityEventsPage";
import { MonitoringSourceListPage } from "@/pages/monitoring/MonitoringSourceListPage";
import { MonitoringSourceFormPage } from "@/pages/monitoring/MonitoringSourceFormPage";
import { ItsmConfigListPage } from "@/pages/itsm/ItsmConfigListPage";
import { ItsmConfigFormPage } from "@/pages/itsm/ItsmConfigFormPage";
import { AgentOrchestrationsPage } from "@/pages/agents/AgentOrchestrationsPage";
import { ServerAgentPage } from "@/pages/agents/ServerAgentPage";
import { DatabaseAgentPage } from "@/pages/agents/DatabaseAgentPage";
import { ApplicationAgentPage } from "@/pages/agents/ApplicationAgentPage";
import { RedisAgentPage } from "@/pages/agents/RedisAgentPage";
import { KafkaAgentPage } from "@/pages/agents/KafkaAgentPage";
import { ServiceListPage } from "@/pages/services/ServiceListPage";
import { ServiceDetailPage } from "@/pages/services/ServiceDetailPage";
import { ServiceFormPage } from "@/pages/services/ServiceFormPage";
import { ServiceSpecificationListPage } from "@/pages/services/ServiceSpecificationListPage";
import { ServiceSpecificationFormPage } from "@/pages/services/ServiceSpecificationFormPage";

export const router = createBrowserRouter([
  {
    path: "/login",
    element: <LoginPage />,
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: "/", element: <DashboardPage /> },
          { path: "/profile", element: <ProfilePage /> },
          { path: "/profile/change-password", element: <ChangePasswordPage /> },

          { path: "/inventory/servers", element: <ServerListPage /> },
          { path: "/inventory/servers/new", element: <ServerFormPage /> },
          { path: "/inventory/servers/import", element: <ServerImportPage /> },
          { path: "/inventory/servers/:id", element: <ServerDetailPage /> },
          { path: "/inventory/servers/:id/edit", element: <ServerFormPage /> },

          { path: "/inventory/databases", element: <DatabaseListPage /> },
          { path: "/inventory/databases/new", element: <DatabaseFormPage /> },
          { path: "/inventory/databases/import", element: <DatabaseImportPage /> },
          { path: "/inventory/databases/:id", element: <DatabaseDetailPage /> },
          { path: "/inventory/databases/:id/edit", element: <DatabaseFormPage /> },

          { path: "/inventory/applications", element: <ApplicationListPage /> },
          { path: "/inventory/applications/new", element: <ApplicationFormPage /> },
          { path: "/inventory/applications/import", element: <ApplicationImportPage /> },
          { path: "/inventory/applications/:id", element: <ApplicationDetailPage /> },
          { path: "/inventory/applications/:id/edit", element: <ApplicationFormPage /> },

          { path: "/inventory/discovery", element: <InventoryDiscoveryPage /> },

          // Service Inventory (TMF638-lite)
          { path: "/services", element: <ServiceListPage /> },
          { path: "/services/new", element: <ServiceFormPage /> },
          { path: "/services/:id", element: <ServiceDetailPage /> },
          { path: "/services/:id/edit", element: <ServiceFormPage /> },
          { path: "/service-specifications", element: <ServiceSpecificationListPage /> },
          { path: "/service-specifications/new", element: <ServiceSpecificationFormPage /> },
          { path: "/service-specifications/:id/edit", element: <ServiceSpecificationFormPage /> },

          { path: "/inventory/network-devices", element: <NetworkDeviceListPage /> },
          { path: "/inventory/network-devices/new", element: <NetworkDeviceFormPage /> },
          { path: "/inventory/network-devices/import", element: <NetworkDeviceImportPage /> },
          { path: "/inventory/network-devices/:id", element: <NetworkDeviceDetailPage /> },
          { path: "/inventory/network-devices/:id/edit", element: <NetworkDeviceFormPage /> },

          { path: "/inventory/storage", element: <StorageListPage /> },
          { path: "/inventory/storage/new", element: <StorageFormPage /> },
          { path: "/inventory/storage/import", element: <StorageImportPage /> },
          { path: "/inventory/storage/:id", element: <StorageDetailPage /> },
          { path: "/inventory/storage/:id/edit", element: <StorageFormPage /> },

          { path: "/inventory/ssl-certificates", element: <SslCertificateListPage /> },
          { path: "/inventory/ssl-certificates/new", element: <SslCertificateFormPage /> },
          { path: "/inventory/ssl-certificates/import", element: <SslCertificateImportPage /> },
          { path: "/inventory/ssl-certificates/:id", element: <SslCertificateDetailPage /> },
          { path: "/inventory/ssl-certificates/:id/edit", element: <SslCertificateFormPage /> },

          { path: "/inventory/software-licenses", element: <SoftwareLicenseListPage /> },
          { path: "/inventory/software-licenses/new", element: <SoftwareLicenseFormPage /> },
          { path: "/inventory/software-licenses/import", element: <SoftwareLicenseImportPage /> },
          { path: "/inventory/software-licenses/:id", element: <SoftwareLicenseDetailPage /> },
          { path: "/inventory/software-licenses/:id/edit", element: <SoftwareLicenseFormPage /> },

          { path: "/inventory/cloud-resources", element: <CloudResourceListPage /> },
          { path: "/inventory/cloud-resources/new", element: <CloudResourceFormPage /> },
          { path: "/inventory/cloud-resources/import", element: <CloudResourceImportPage /> },
          { path: "/inventory/cloud-resources/:id", element: <CloudResourceDetailPage /> },
          { path: "/inventory/cloud-resources/:id/edit", element: <CloudResourceFormPage /> },

          { path: "/audit", element: <AuditLogPage /> },

          { path: "/notifications", element: <InboxPage /> },
          { path: "/notifications/settings", element: <SubscriptionSettingsPage /> },

          { path: "/contracts", element: <ContractListPage /> },
          { path: "/contracts/new", element: <ContractFormPage /> },
          { path: "/contracts/:id", element: <ContractDetailPage /> },
          { path: "/contracts/:id/edit", element: <ContractFormPage /> },

          { path: "/incidents", element: <IncidentListPage /> },
          { path: "/incidents/new", element: <IncidentNewPage /> },
          { path: "/incidents/:id", element: <IncidentDetailPage /> },

          { path: "/agents", element: <AgentOrchestrationsPage /> },
          { path: "/agents/server", element: <ServerAgentPage /> },
          { path: "/agents/database", element: <DatabaseAgentPage /> },
          { path: "/agents/application", element: <ApplicationAgentPage /> },
          { path: "/agents/redis", element: <RedisAgentPage /> },
          { path: "/agents/kafka", element: <KafkaAgentPage /> },

          { path: "/runbooks", element: <RunbookListPage /> },
          { path: "/runbooks/new", element: <RunbookFormPage /> },
          { path: "/runbooks/:id", element: <RunbookDetailPage /> },
          { path: "/runbooks/:id/edit", element: <RunbookFormPage /> },

          { path: "/settings/rca-rules", element: <RcaRulesPage /> },
          { path: "/settings/rca-rules/new", element: <RcaRuleFormPage /> },
          { path: "/settings/rca-rules/:id/edit", element: <RcaRuleFormPage /> },

          { path: "/dashboards", element: <DashboardListPage /> },
          { path: "/dashboards/new", element: <DashboardEditPage /> },
          { path: "/dashboards/:id", element: <DashboardViewPage /> },
          { path: "/dashboards/:id/edit", element: <DashboardEditPage /> },

          { path: "/reports", element: <ReportsPage /> },

          { path: "/discovery", element: <DiscoveryListPage /> },
          { path: "/discovery/new", element: <DiscoveryNewPage /> },
          { path: "/discovery/:id", element: <DiscoveryDetailPage /> },
          { path: "/settings/discovery-credentials", element: <DiscoveryCredentialsPage /> },

          { path: "/settings/auth-providers", element: <AuthProvidersPage /> },
          { path: "/settings/auth-providers/new", element: <AuthProviderFormPage /> },
          { path: "/settings/auth-providers/:id/edit", element: <AuthProviderFormPage /> },
          { path: "/settings/security-events", element: <SecurityEventsPage /> },

          { path: "/settings/monitoring", element: <MonitoringSourceListPage /> },
          { path: "/settings/monitoring/new", element: <MonitoringSourceFormPage /> },
          { path: "/settings/monitoring/:id/edit", element: <MonitoringSourceFormPage /> },

          { path: "/settings/itsm", element: <ItsmConfigListPage /> },
          { path: "/settings/itsm/new", element: <ItsmConfigFormPage /> },
          { path: "/settings/itsm/:id/edit", element: <ItsmConfigFormPage /> },
        ],
      },
      {
        element: <AppShell />,
        children: [
          { path: "/inventory/dependency-graph", element: <DependencyGraphPage /> },
          { path: "/inventory/dependency-graph/:type/:id", element: <DependencyGraphPage /> },
        ],
      },
      {
        element: <ProtectedRoute requireRole="ADMIN" />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: "/users", element: <UserListPage /> },
              { path: "/users/new", element: <UserFormPage /> },
              { path: "/users/:id/edit", element: <UserFormPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
], {
  // Opt-in v7 future flags ở router-level. `v7_startTransition` thuộc RouterProvider
  // (đặt ở App.tsx). Phase 9.5 upgrade RR v7 sẽ không cần đổi gì thêm.
  future: {
    v7_relativeSplatPath: true,
    v7_fetcherPersist: true,
    v7_normalizeFormMethod: true,
    v7_partialHydration: true,
    v7_skipActionErrorRevalidation: true,
  },
});
