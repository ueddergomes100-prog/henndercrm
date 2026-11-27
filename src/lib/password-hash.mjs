// Hash de senha do login local. Formato: scrypt$N$r$p$<sal>$<hash> (base64url).
// Em .mjs para ser usado tanto pelo Next.js quanto pelos scripts de linha de comando.
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const COST = 16384;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;
const KEY_LENGTH = 64;
const SALT_BYTES = 16;

/** @param {string} password */
export async function hashPassword(password) {
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(password, salt, COST, BLOCK_SIZE, PARALLELIZATION, KEY_LENGTH);
  return [
    "scrypt",
    COST,
    BLOCK_SIZE,
    PARALLELIZATION,
    salt.toString("base64url"),
    key.toString("base64url"),
  ].join("$");
}

/**
 * @param {string} password
 * @param {string | null | undefined} storedHash
 */
export async function verifyPassword(password, storedHash) {
  const parts = storedHash?.split("$") ?? [];
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [cost, blockSize, parallelization] = parts.slice(1, 4).map((value) => Number.parseInt(value, 10));
  if (![cost, blockSize, parallelization].every(Number.isFinite)) return false;

  const salt = Buffer.from(parts[4], "base64url");
  const expected = Buffer.from(parts[5], "base64url");
  if (salt.length === 0 || expected.length === 0) return false;

  const key = await deriveKey(password, salt, cost, blockSize, parallelization, expected.length);
  return timingSafeEqual(key, expected);
}

function deriveKey(password, salt, cost, blockSize, parallelization, keyLength) {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize("NFKC"),
      salt,
      keyLength,
      { N: cost, r: blockSize, p: parallelization, maxmem: 64 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}
