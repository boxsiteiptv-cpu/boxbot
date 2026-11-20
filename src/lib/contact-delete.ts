export type ContactDeletionMembership = {
  company_id: string;
  ativo: boolean;
};

export function canDeleteCompanyContact(
  membership: ContactDeletionMembership | null | undefined,
  requestedCompanyId: string,
  isSuperAdmin = false,
): boolean {
  return isSuperAdmin || Boolean(
    membership?.ativo && membership.company_id === requestedCompanyId,
  );
}
