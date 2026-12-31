import assert from "node:assert/strict";
import test from "node:test";
import { deleteOrphanAccount, prepareCompanyOwner } from "./orphan-accounts.server";

type Orphan = { user_id: string; email: string; pode_excluir: boolean };

function fakeAdmin(orphans: Orphan[], profileId: string | null = null) {
  const calls: string[] = [];
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: async () => ({ data: profileId ? { user_id: profileId } : null, error: null }),
  };
  const admin = {
    rpc: async () => ({ data: orphans, error: null }),
    from: () => query,
    auth: {
      admin: {
        deleteUser: async (id: string) => { calls.push(`delete:${id}`); return { error: null }; },
        createUser: async () => { calls.push("create"); return { data: { user: { id: "novo" } }, error: null }; },
        updateUserById: async (id: string) => { calls.push(`password:${id}`); return { error: null }; },
      },
    },
  };
  return { admin, calls };
}

const orphan: Orphan = { user_id: "u1", email: "teste@example.com", pode_excluir: true };

test("reaproveita o e-mail já cadastrado sem empresa e entrega uma senha nova", async () => {
  const { admin, calls } = fakeAdmin([orphan]);
  const result = await prepareCompanyOwner(admin, "teste@example.com", null);
  assert.equal(result.ownerId, "u1");
  assert.ok(result.tempPassword);
  assert.deepEqual(calls, ["password:u1"]);
});

test("não troca a senha de um login que já usa outra empresa", async () => {
  const { admin, calls } = fakeAdmin([], "u2");
  assert.deepEqual(await prepareCompanyOwner(admin, "dono@example.com", null), { ownerId: "u2", tempPassword: null });
  assert.deepEqual(calls, []);
});

test("exclui somente cadastro sem empresa e sem dados", async () => {
  const { admin, calls } = fakeAdmin([orphan, { ...orphan, user_id: "u3", pode_excluir: false }]);
  await assert.rejects(deleteOrphanAccount(admin, "master"));
  await assert.rejects(deleteOrphanAccount(admin, "u3"));
  assert.deepEqual(calls, []);
  await deleteOrphanAccount(admin, "u1");
  assert.deepEqual(calls, ["delete:u1"]);
});
