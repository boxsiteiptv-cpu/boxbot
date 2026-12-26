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
  createdBy?: string | null;
}): string[] {
  const protectedUsers = new Set(input.protectedUserIds);
  const owners = input.memberships.filter((membership) => (
    membership.company_id === input.companyId && membership.role === "owner"
  ));
  // Older/incomplete registrations may have no owner membership at all.
  // A known staff membership is never promoted to an owner for deletion.
  const creatorIsStaff = input.memberships.some((membership) => (
    membership.company_id === input.companyId &&
    membership.user_id === input.createdBy && membership.role !== "owner"
  ));
  const candidates = owners.map((membership) => membership.user_id);
  if (owners.length === 0 && input.createdBy && !creatorIsStaff) {
    candidates.push(input.createdBy);
  }

  return [...new Set(candidates.filter((userId) => !protectedUsers.has(userId)))];
}
