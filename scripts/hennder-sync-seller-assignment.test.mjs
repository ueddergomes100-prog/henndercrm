import assert from "node:assert/strict";
import test from "node:test";

import { assignSaleSeller } from "../src/hennder-sync/seller-assignment.mjs";

const reassignments = new Map([[7, 9]]);

test("vendedor unico recebe todas as vendas, inclusive sem vendedor", () => {
  assert.deepEqual(assignSaleSeller({ id: 1, sellerId: 7 }, { singleSellerId: 3, sellerReassignments: reassignments }), {
    id: 1,
    sellerId: 3,
    originalSellerId: 7,
  });
  assert.deepEqual(assignSaleSeller({ id: 2, sellerId: undefined }, { singleSellerId: 3 }), {
    id: 2,
    sellerId: 3,
    originalSellerId: null,
  });
  const ownSale = { id: 3, sellerId: 3 };
  assert.equal(assignSaleSeller(ownSale, { singleSellerId: 3 }), ownSale);
});

test("sem vendedor unico mantem as reatribuicoes configuradas", () => {
  assert.deepEqual(assignSaleSeller({ id: 1, sellerId: 7 }, { sellerReassignments: reassignments }), {
    id: 1,
    sellerId: 9,
    originalSellerId: 7,
  });
  const untouched = { id: 2, sellerId: 5 };
  assert.equal(assignSaleSeller(untouched, { sellerReassignments: reassignments }), untouched);
  const withoutSeller = { id: 3, sellerId: null };
  assert.equal(assignSaleSeller(withoutSeller, {}), withoutSeller);
});
