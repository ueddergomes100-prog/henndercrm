import pg from "pg";
import { identifier, insertQuery, parameter, selectQuery, whereClause } from "./query-builder.mjs";

// Cada processo reaproveita sua conexão; o hot reload também conserva o Pool.
export function getCrmPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error("DATABASE_URL não configurado.");
  const pools = globalThis.__hennderCrmPools ??= new Map();
  if (!pools.has(connectionString)) {
    const pool = new pg.Pool({ connectionString, max: 6, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000,
      types: { getTypeParser(oid, format) {
        if (oid === 20) return (value) => {
          const number = Number(value);
          if (!Number.isSafeInteger(number)) throw new Error("Inteiro do banco fora da faixa suportada pelo CRM.");
          return number;
        };
        if (oid === 1082) return (value) => value;
        if (oid === 1114 || oid === 1184) return (value) => new Date(value).toISOString();
        return pg.types.getTypeParser(oid, format);
      } },
    });
    pool.on("error", () => { /* A próxima consulta retorna o erro ao chamador. */ });
    pools.set(connectionString, pool);
  }
  return pools.get(connectionString);
}

export class PostgresCrmDbClient {
  constructor(pool = getCrmPool()) { this.pool = pool; }
  async select(table, query = {}) { return (await this.pool.query(selectQuery(table, query))).rows; }
  async selectPage(table, query = {}) {
    // Mesma fotografia para dados e contagem, mesmo durante uma sincronização.
    const connection = await this.pool.connect();
    try {
      await connection.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const data = (await connection.query(selectQuery(table, query))).rows;
      const count = (await connection.query(selectQuery(table, query, true))).rows;
      await connection.query("COMMIT");
      return { data, total: Number(count[0].total) };
    } catch (error) { await connection.query("ROLLBACK"); throw error; }
    finally { connection.release(); }
  }
  async insert(table, rows, returning = true) {
    const query = insertQuery(table, rows, undefined, returning);
    return query ? (await this.pool.query(query)).rows : [];
  }
  async upsert(table, rows, conflictColumn) {
    const query = insertQuery(table, rows, conflictColumn);
    return query ? (await this.pool.query(query)).rows : [];
  }
  async update(table, filters, patch) {
    const values = [];
    const fields = Object.entries(patch).map(([key, value]) => { values.push(parameter(value)); return `${identifier(key)} = $${values.length}`; });
    if (!fields.length) throw new Error("Atualização vazia.");
    const query = Object.fromEntries(Object.entries(filters).map(([key, value]) => [key, `eq.${value}`]));
    return (await this.pool.query(`UPDATE public.${identifier(table)} SET ${fields.join(", ")}${whereClause(query, values)} RETURNING *`, values)).rows;
  }
  async delete(table, filters) {
    await this.deleteFiltered(table, Object.fromEntries(Object.entries(filters).map(([key, value]) => [key, `eq.${value}`])));
  }
  async deleteFiltered(table, filters) {
    if (!Object.keys(filters).length) throw new Error("Exclusão exige filtro.");
    const values = [];
    await this.pool.query(`DELETE FROM public.${identifier(table)}${whereClause(filters, values)}`, values);
  }
  async deleteMany(table, column, values) {
    if (!values.length) return;
    await this.deleteFiltered(table, { [column]: `in.(${values.map((value) => JSON.stringify(String(value))).join(",")})` });
  }
  async rpc(name, args) {
    const values = [];
    const params = Object.entries(args).map(([key, value]) => { values.push(parameter(value)); return `${identifier(key)} => $${values.length}`; });
    const result = await this.pool.query(`SELECT public.${identifier(name)}(${params.join(", ")}) AS value`, values);
    return result.fields?.[0]?.dataTypeID === 2278 ? null : result.rows[0]?.value ?? null;
  }
}
