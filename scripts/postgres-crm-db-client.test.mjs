import assert from "node:assert/strict";
import test from "node:test";
import { PostgresCrmDbClient } from "../src/infrastructure/postgres/postgres-crm-db-client.mjs";

test("selectPage conta sem paginação numa transação de leitura e libera conexão", async () => {
  const calls = []; let released = false;
  const connection = { query: async (query) => {
    calls.push(query);
    return { rows: typeof query === "string" ? [] : query.text.includes("count(*)") ? [{ total: "12" }] : [{ id: "a" }] };
  }, release() { released = true; } };
  const db = new PostgresCrmDbClient({ connect: async () => connection });
  assert.deepEqual(await db.selectPage("t", { limit: 1, offset: 5 }), { data: [{ id: "a" }], total: 12 });
  assert.equal(calls[0], "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  assert.deepEqual(calls[2].values, []);
  assert.equal(calls[3], "COMMIT");
  assert.equal(released, true);
});
test("selectPage reverte transação em erro e libera conexão", async () => {
  const calls = []; let released = false;
  const error = Object.assign(new Error("tabela ausente"), { code: "42P01" });
  const db = new PostgresCrmDbClient({ connect: async () => ({ query: async (query) => {
    calls.push(query); if (typeof query !== "string") throw error;
  }, release() { released = true; } }) });
  await assert.rejects(db.selectPage("t"), (err) => err === error);
  assert.equal(calls.at(-1), "ROLLBACK"); assert.equal(released, true);
});
test("update e rpc parametrizam JSON, nomes de argumentos e filtros", async () => {
  const calls = [];
  const db = new PostgresCrmDbClient({ query: async (...args) => { calls.push(args); return { rows: [{ value: "" }], fields: [{ dataTypeID: 2278 }] }; } });
  await db.update("t", { id: "a" }, { payload: [1, 2] });
  assert.deepEqual(calls[0][1], ["[1,2]", "a"]);
  assert.equal(await db.rpc("crm_funcao", { p_evento: { text: "mensagem" } }), null);
  assert.equal(calls[1][0], 'SELECT public."crm_funcao"("p_evento" => $1) AS value');
  assert.deepEqual(calls[1][1], ['{"text":"mensagem"}']);
  await assert.rejects(db.rpc("nome;sql", {}));
});
test("rpc que retorna texto vazio conserva o valor", async () => {
  const db = new PostgresCrmDbClient({ query: async () => ({ rows: [{ value: "" }], fields: [{ dataTypeID: 25 }] }) });
  assert.equal(await db.rpc("crm_funcao", {}), "");
});
test("exclusão exige filtro; deleteMany preserva caracteres especiais", async () => {
  let captured;
  const db = new PostgresCrmDbClient({ query: async (...args) => { captured = args; return { rows: [] }; } });
  await assert.rejects(db.deleteFiltered("t", {}));
  await db.deleteMany("t", "nome", ['a,b', 'a"b']);
  assert.deepEqual(captured[1], ['a,b', 'a"b']);
});
