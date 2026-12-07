import assert from "node:assert/strict";
import test from "node:test";
import { canAccessCarteiraCustomer, getCarteiraCustomerIds, resolveCarteiraRecordSeller, scopeSnapshotForUser, resolveCustomerPreferredSellerId } from "../src/services/crm-carteira-service.ts";
const config = { days: 90, recoverySellerId: "daniel" };
const seller = { role: "vendedor", sellerId: "outro" };
const daniel = { role: "vendedor", sellerId: "daniel" };
test("a tela usa o id persistido do vendedor, inclusive bigint serializado", () => {
  assert.equal(resolveCustomerPreferredSellerId({ preferredSeller: { sellerId: 202 } }, [{ id: "uuid-real", uniplusId: "202" }]), "uuid-real");
  assert.equal(resolveCustomerPreferredSellerId({}, []), undefined);
});
test("89 dias fica com vendedor; 90 e 91 saem para Daniel", () => {
  assert.equal(canAccessCarteiraCustomer(seller, { daysWithoutPurchase: 89 }, true, config), true);
  for (const days of [90, 91]) {
    assert.equal(canAccessCarteiraCustomer(seller, { days }, true, config), false);
    assert.equal(canAccessCarteiraCustomer(daniel, { days }, false, config), true);
  }
});
test("Daniel mantém carteira própria abaixo de 90 e não recebe ativos alheios", () => {
  assert.equal(canAccessCarteiraCustomer(daniel, { days: 89 }, true, config), true);
  assert.equal(canAccessCarteiraCustomer(daniel, { days: 89 }, false, config), false);
});
test("administrador e supervisor veem tudo", () => {
  for (const role of ["administrador", "supervisor"]) for (const days of [0, 89, 90, 120]) assert.equal(canAccessCarteiraCustomer({ role }, { days }, false, config), true);
});
test("sem configuração preserva escopo normal; vendedor sem vínculo não vê", () => {
  assert.equal(canAccessCarteiraCustomer(seller, { days: 120 }, true), true);
  assert.equal(canAccessCarteiraCustomer(daniel, { days: 120 }, false, { days: 90 }), false);
  assert.equal(canAccessCarteiraCustomer({ role: "vendedor" }, { days: 120 }, true, config), false);
});
test("cliente volta automaticamente após nova compra; histórico segue cliente", () => {
  const snapshot = { carteiraConfig: config, sellers: [{ id: "outro", uniplusId: 1 }, { id: "daniel", uniplusId: 2 }],
    customers: [{ id: "a", daysWithoutPurchase: 90 }, { id: "b", daysWithoutPurchase: 20 }],
    sales: [{ customerId: "a", sellerId: "outro" }, { customerId: "b", sellerId: "daniel" }], alerts: [] };
  assert.deepEqual([...getCarteiraCustomerIds("daniel", snapshot)], ["a", "b"]);
  assert.deepEqual([...getCarteiraCustomerIds("outro", snapshot)], []);
  assert.equal(resolveCarteiraRecordSeller("a", "outro", snapshot), "daniel");
  snapshot.customers[0].daysWithoutPurchase = 0;
  assert.deepEqual([...getCarteiraCustomerIds("outro", snapshot)], ["a"]);
  assert.deepEqual([...getCarteiraCustomerIds("daniel", snapshot)], ["b"]);
  assert.equal(resolveCarteiraRecordSeller("a", "outro", snapshot), "outro");
});
test("snapshot transfere atividades e histórico, mantendo a autoria real das vendas", () => {
  const snapshot = { referenceDate: "2026-12-06", carteiraConfig: config, dashboard: {},
    sellers: [{ id: "outro", uniplusId: 1 }, { id: "daniel", uniplusId: 2 }],
    customers: [{ id: "antigo", daysWithoutPurchase: 90 }, { id: "ativo", daysWithoutPurchase: 89 }],
    sales: [{ id: "v1", customerId: "antigo", sellerId: "outro" }, { id: "v2", customerId: "ativo", sellerId: "outro" }],
    saleItems: [{ id: "i1", saleId: "v1" }, { id: "i2", saleId: "v2" }], products: [],
    alerts: [{ id: "a1", customerId: "antigo", sellerId: "outro" }, { id: "a2", customerId: "ativo", sellerId: "outro" }],
    opportunities: [{ id: "o1", customerId: "antigo", sellerId: "outro" }],
    agenda: [{ id: "e1", customerId: "antigo", sellerId: "outro" }] };
  const normal = scopeSnapshotForUser(snapshot, seller), recovery = scopeSnapshotForUser(snapshot, daniel);
  assert.deepEqual(normal.customers.map((c) => c.id), ["ativo"]);
  assert.deepEqual(normal.alerts.map((c) => c.id), ["a2"]);
  assert.deepEqual(normal.agenda, []);
  assert.deepEqual(normal.opportunities, []);
  assert.equal(normal.sales.length, 2); // Resultado de quem vendeu não muda.
  assert.deepEqual(recovery.customers.map((c) => c.id), ["antigo"]);
  assert.equal(recovery.sales[0].sellerId, "outro");
  assert.equal(recovery.saleItems[0].id, "i1");
  assert.equal(recovery.agenda[0].id, "e1");
  assert.equal(recovery.opportunities[0].id, "o1");
  for (const role of ["administrador", "supervisor"]) assert.equal(scopeSnapshotForUser(snapshot, { role }), snapshot);
});
test("nova compra devolve atividades ao vendedor preferencial, mantendo autoria do contato", () => {
  const snapshot = { carteiraConfig: config,
    sellers: [{ id: "outro", uniplusId: 1 }, { id: "daniel", uniplusId: 2 }],
    customers: [{ id: "a", daysWithoutPurchase: 0, preferredSeller: { sellerId: 1 } }],
    sales: [{ customerId: "a", sellerId: "daniel" }, { customerId: "a", sellerId: "outro" }], alerts: [] };
  assert.deepEqual([...getCarteiraCustomerIds("outro", snapshot)], ["a"]);
  assert.deepEqual([...getCarteiraCustomerIds("daniel", snapshot)], []);
  assert.equal(resolveCarteiraRecordSeller("a", "daniel", snapshot), "outro");
});
