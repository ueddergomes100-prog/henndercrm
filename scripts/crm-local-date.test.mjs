import test from "node:test";
import assert from "node:assert/strict";
import { crmLocalDate } from "../src/lib/crm-local-date.mjs";
test("a data comercial não avança com a meia-noite UTC", () => {
  assert.equal(crmLocalDate(new Date("2026-12-07T00:00:00Z")), "2026-12-06");
  assert.equal(crmLocalDate(new Date("2026-12-07T02:59:59Z")), "2026-12-06");
  assert.equal(crmLocalDate(new Date("2026-12-07T03:00:00Z")), "2026-12-07");
});
