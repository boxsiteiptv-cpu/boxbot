export function scopeTemplatesToUser<T extends { eq: (column: string, value: string) => T }>(query: T, userId: string): T {
  return query.eq("user_id", userId);
}
