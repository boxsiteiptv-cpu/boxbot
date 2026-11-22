export function isCompanyDeletionConfirmed(companyName: string, confirmation: string): boolean {
  const expected = companyName.trim();
  return expected.length > 0 && confirmation.trim() === expected;
}

export type CompanyAccountMembership = {
  user_id: string;
  company_id: string;
  role: string;
};

export function companyOwnerAccountsToDelete(input: {
  companyId: string;
  memberships: readonly CompanyAccountMembership[];
  protectedUserIds: readonly string[];
}): string[] {
  const protectedUsers = new Set(input.protectedUserIds);

  return [...new Set(
    input.memberships
      .filter((membership) => (
        membership.company_id === input.companyId &&
        membership.role === "owner" &&
        !protectedUsers.has(membership.user_id)
      ))
      .map((membership) => membership.user_id),
  )];
}
