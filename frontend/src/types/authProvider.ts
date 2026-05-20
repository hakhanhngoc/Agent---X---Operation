export type ProviderType = "SAML" | "LDAP" | "OIDC" | "LOCAL";

export interface AuthProvider {
  id: number;
  code: string;
  displayName: string;
  providerType: ProviderType;
  enabled: boolean;
  samlEntityId: string | null;
  samlSsoUrl: string | null;
  samlSloUrl: string | null;
  hasSamlCert: boolean;
  ldapUrl: string | null;
  ldapBaseDn: string | null;
  ldapUserDnPattern: string | null;
  ldapBindDn: string | null;
  hasLdapPassword: boolean;
  ldapGroupSearchBase: string | null;
  ldapSyncCron: string | null;
  attributeMapping: Record<string, unknown>;
  groupRoleMapping: Record<string, unknown>;
  autoProvision: boolean;
  defaultRoles: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthProviderRequest {
  code: string;
  displayName: string;
  providerType: ProviderType;
  enabled?: boolean;
  samlEntityId?: string;
  samlSsoUrl?: string;
  samlSloUrl?: string;
  samlSigningCert?: string;
  ldapUrl?: string;
  ldapBaseDn?: string;
  ldapUserDnPattern?: string;
  ldapBindDn?: string;
  ldapBindPassword?: string;
  ldapGroupSearchBase?: string;
  ldapSyncCron?: string;
  attributeMapping?: Record<string, unknown>;
  groupRoleMapping?: Record<string, unknown>;
  autoProvision?: boolean;
  defaultRoles?: string;
}
