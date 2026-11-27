import assert from "node:assert/strict";
import test from "node:test";

import { hashPassword, verifyPassword } from "../src/lib/password-hash.mjs";

test("gera hash scrypt com sal e confere a senha", async () => {
  const hash = await hashPassword("Senha@Forte1");
  assert.match(hash, /^scrypt\$16384\$8\$1\$[\w-]+\$[\w-]+$/);
  assert.notEqual(hash, await hashPassword("Senha@Forte1"));
  assert.equal(await verifyPassword("Senha@Forte1", hash), true);
  assert.equal(await verifyPassword("senha@forte1", hash), false);
});

test("recusa hash ausente ou malformado", async () => {
  assert.equal(await verifyPassword("qualquer", null), false);
  assert.equal(await verifyPassword("qualquer", ""), false);
  assert.equal(await verifyPassword("qualquer", "bcrypt$abc"), false);
  assert.equal(await verifyPassword("qualquer", "scrypt$x$8$1$abc$def"), false);
});
