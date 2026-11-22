export function isCompanyDeletionConfirmed(companyName: string, confirmation: string): boolean {
  const expected = companyName.trim();
  return expected.length > 0 && confirmation.trim() === expected;
}
