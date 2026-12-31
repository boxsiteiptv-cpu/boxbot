// Logins que se cadastraram mas não chegaram a ter uma empresa.
// Quem chama já confirmou que o usuário é Master.

export type OrphanAccount = {
  user_id: string;
  email: string | null;
  created_at: string;
  pode_excluir: boolean;
};

export async function listOrphanAccounts(admin: any): Promise<OrphanAccount[]> {
  const { data, error } = await admin.rpc("accounts_without_company");
  if (error) {
    console.error("[orphan-accounts.list]", error.message);
    throw new Error("Não foi possível carregar os cadastros sem empresa.");
  }
  return data ?? [];
}

export async function deleteOrphanAccount(admin: any, userId: string): Promise<void> {
  // Confere de novo no momento da exclusão: a pessoa pode ter criado a empresa nesse meio tempo.
  const account = (await listOrphanAccounts(admin)).find((item) => item.user_id === userId);
  if (!account) throw new Error("Este cadastro agora tem empresa ou é uma conta Master e não pode ser excluído aqui.");
  if (!account.pode_excluir) throw new Error("Este cadastro tem dados de uma empresa e não pode ser excluído.");
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    console.error("[orphan-accounts.delete]", error.message);
    throw new Error("Não foi possível excluir o cadastro.");
  }
}

/** Encontra ou cria o login do responsável. Cadastro sem empresa é reaproveitado com senha nova. */
export async function prepareCompanyOwner(
  admin: any,
  email: string,
  password: string | null,
): Promise<{ ownerId: string; tempPassword: string | null }> {
  const orphan = (await listOrphanAccounts(admin)).find((item) => item.email?.toLowerCase() === email);
  let ownerId = orphan?.user_id ?? null;
  if (!ownerId) {
    const { data, error } = await admin.from("profiles").select("user_id").eq("email", email).maybeSingle();
    if (error) throw new Error("Não foi possível conferir o e-mail do responsável.");
    ownerId = data?.user_id ?? null;
  }

  // Login que já usa outra empresa mantém a senha, a menos que o Master informe uma nova.
  const newPassword = password ?? (ownerId && !orphan ? null : `${crypto.randomUUID().slice(0, 13)}A1!`);

  if (!ownerId) {
    const { data, error } = await admin.auth.admin.createUser({ email, password: newPassword, email_confirm: true });
    if (error || !data.user) throw new Error(error?.message || "Falha ao criar usuário");
    return { ownerId: data.user.id, tempPassword: newPassword };
  }
  if (newPassword) {
    const { error } = await admin.auth.admin.updateUserById(ownerId, { password: newPassword, email_confirm: true });
    if (error) throw new Error("Não foi possível definir a senha do responsável.");
  }
  return { ownerId, tempPassword: newPassword };
}
