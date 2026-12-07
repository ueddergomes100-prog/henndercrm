import { test } from "node:test";
import assert from "node:assert/strict";
import { identifier, insertQuery, selectQuery } from "../src/infrastructure/postgres/query-builder.mjs";

for (const [op, sql] of Object.entries({ eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "LIKE", ilike: "ILIKE" })) {
  test(`filtro ${op} usa parâmetro`, () => {
    const result = selectQuery("crm_clientes", { nome: `${op}.*d'água*` });
    assert.ok(result.text.includes(`"nome" ${sql} $1`));
    assert.deepEqual(result.values, [op.includes("like") ? "%d'água%" : "*d'água*"]);
    assert.ok(!result.text.includes("água"));
  });
}
for (const value of ["null", "true", "false"]) test(`is.${value} e negação`, () => {
  assert.ok(selectQuery("t", { col: `is.${value}` }).text.endsWith(`"col" IS ${value.toUpperCase()}`));
  assert.ok(selectQuery("t", { col: `not.is.${value}` }).text.endsWith(`NOT ("col" IS ${value.toUpperCase()})`));
});
test("and/or aninhado preserva parâmetros e datas", () => {
  const q = selectQuery("crm_vendas", { and: '(data_venda.gte.2026-03-01,or.(data_venda.lt.2026-04-01,status.eq."x,y"))' });
  assert.ok(q.text.includes('("data_venda" >= $1 AND ("data_venda" < $2 OR "status" = $3))'));
  assert.deepEqual(q.values, ["2026-03-01", "2026-04-01", "x,y"]);
});
test("in aceita vírgula, aspas e barra escapadas", () => {
  const strings = ["a,b", 'a"b', "a\\b", "(texto)"];
  assert.deepEqual(selectQuery("t", { nome: `in.(1,${strings.map(JSON.stringify).join(",")})` }).values, ["1", ...strings]);
  assert.ok(selectQuery("t", { nome: "in.()" }).text.endsWith("WHERE FALSE"));
});
test("ordenação múltipla, nulls e paginação; total ignora paginação", () => {
  const query = { order: "nome.asc.nullsfirst,id.desc.nullslast", limit: 10, offset: 20 };
  assert.ok(selectQuery("t", query).text.endsWith('ORDER BY "nome" ASC NULLS FIRST, "id" DESC NULLS LAST LIMIT $1 OFFSET $2'));
  assert.deepEqual(selectQuery("t", query).values, [10, 20]);
  assert.equal(selectQuery("t", query, true).text, 'SELECT count(*) AS total FROM public."t"');
});
test("upsert une chaves, DEFAULT para ausentes, serializa JSON", () => {
  const q = insertQuery("t", [{ id: 1, nome: "A", dados: { a: 1 } }, { id: 2, ativo: true, dados: [1] }], "id");
  assert.ok(q.text.includes('VALUES ($1, $2, $3, DEFAULT), ($4, DEFAULT, $5, $6)'));
  assert.ok(q.text.includes('ON CONFLICT ("id") DO UPDATE SET "nome" = EXCLUDED."nome"'));
  assert.deepEqual(q.values, [1, "A", '{"a":1}', 2, "[1]", true]);
  assert.equal(insertQuery("t", []), null);
});
test("identificadores e sintaxes perigosas são rejeitados", () => {
  for (const name of ['t;drop table t', 'public.t', 'x"', 'X', '1']) assert.throws(() => identifier(name));
  for (const query of [{ id: "in.(a" }, { id: "is.evil" }, { id: "foo.x" }, { order: "id.desc;drop" }, { limit: "1;drop" }, { or: '(id.eq."x)' }]) assert.throws(() => selectQuery("t", query));
});
test("upsert de destinatários aceita chave composta validada", () => {
  const q = insertQuery("crm_notificacao_destinatarios", [{ notificacao_id: "a", usuario_id: "b", vendedor_id: "c" }], "notificacao_id,usuario_id");
  assert.ok(q.text.includes('ON CONFLICT ("notificacao_id", "usuario_id") DO UPDATE SET "vendedor_id" = EXCLUDED."vendedor_id"'));
  assert.throws(() => insertQuery("t", [{ id: 1 }], "id,x);drop"));
});
