// Subconjunto de PostgREST usado pelo CRM. Valores nunca entram no texto SQL.
export function identifier(name) {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error("Identificador SQL inválido.");
  return `"${name}"`;
}

export function splitList(input) {
  const parts = [];
  let start = 0, depth = 0, quoted = false, escaped = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (escaped) { escaped = false; continue; }
    if (quoted && char === "\\") { escaped = true; continue; }
    if (char === '"') quoted = !quoted;
    if (!quoted) {
      if (char === "(") depth++;
      if (char === ")" && --depth < 0) throw new Error("Filtro malformado.");
      if (char === "," && depth === 0) { parts.push(input.slice(start, i).trim()); start = i + 1; }
    }
  }
  if (quoted || depth !== 0) throw new Error("Filtro malformado.");
  parts.push(input.slice(start).trim());
  return parts;
}

function scalar(value) {
  return value.startsWith('"') ? JSON.parse(value) : value;
}

function predicate(column, expression, values) {
  const col = identifier(column);
  if (expression.startsWith("not.")) return `NOT (${predicate(column, expression.slice(4), values)})`;
  const separator = expression.indexOf(".");
  if (separator < 0) throw new Error("Operador ausente.");
  const op = expression.slice(0, separator), raw = expression.slice(separator + 1);
  const bind = (value) => { values.push(value); return `$${values.length}`; };
  if (op === "is") {
    const keyword = { null: "NULL", true: "TRUE", false: "FALSE" }[raw];
    if (!keyword) throw new Error("Valor inválido para is.");
    return `${col} IS ${keyword}`;
  }
  if (op === "in") {
    if (!raw.startsWith("(") || !raw.endsWith(")")) throw new Error("Lista in inválida.");
    const items = raw.slice(1, -1).trim();
    if (!items) return "FALSE";
    return `${col} IN (${splitList(items).map((item) => bind(scalar(item))).join(", ")})`;
  }
  const sqlOp = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "LIKE", ilike: "ILIKE" }[op];
  if (!sqlOp) throw new Error("Operador de filtro inválido.");
  const value = scalar(raw);
  return `${col} ${sqlOp} ${bind(op === "like" || op === "ilike" ? value.replaceAll("*", "%") : value)}`;
}

function group(operator, expression, values) {
  if (!expression.startsWith("(") || !expression.endsWith(")")) throw new Error("Grupo inválido.");
  const conditions = splitList(expression.slice(1, -1)).map((part) => {
    const nested = part.match(/^(and|or)\.(.*)$/s);
    if (nested) return group(nested[1], nested[2], values);
    const separator = part.indexOf(".");
    if (separator < 0) throw new Error("Condição inválida.");
    return predicate(part.slice(0, separator), part.slice(separator + 1), values);
  });
  return `(${conditions.join(operator === "and" ? " AND " : " OR ")})`;
}

export function whereClause(query, values = []) {
  const reserved = new Set(["select", "order", "limit", "offset"]);
  const clauses = Object.entries(query).filter(([key]) => !reserved.has(key)).map(([key, value]) =>
    key === "and" || key === "or" ? group(key, String(value), values) : predicate(key, String(value), values));
  return clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
}

export function selectQuery(table, query = {}, count = false) {
  const values = [];
  const columns = count ? "count(*) AS total" : !query.select || query.select === "*" ? "*" : String(query.select).split(",").map(identifier).join(", ");
  let text = `SELECT ${columns} FROM public.${identifier(table)}${whereClause(query, values)}`;
  if (!count && query.order) {
    text += " ORDER BY " + String(query.order).split(",").map((entry) => {
      const [name, direction = "asc", nulls, ...rest] = entry.split(".");
      if (!["asc", "desc"].includes(direction) || (nulls && !["nullsfirst", "nullslast"].includes(nulls)) || rest.length) throw new Error("Ordenação inválida.");
      return `${identifier(name)} ${direction.toUpperCase()}${nulls ? nulls === "nullsfirst" ? " NULLS FIRST" : " NULLS LAST" : ""}`;
    }).join(", ");
  }
  if (!count) for (const key of ["limit", "offset"]) {
    if (query[key] === undefined) continue;
    if (!/^\d+$/.test(String(query[key])) || !Number.isSafeInteger(Number(query[key]))) throw new Error("Paginação inválida.");
    values.push(Number(query[key])); text += ` ${key.toUpperCase()} $${values.length}`;
  }
  return { text, values };
}

export function parameter(value) {
  return value !== null && typeof value === "object" ? JSON.stringify(value) : value;
}

export function insertQuery(table, rows, conflictColumn, returning = true) {
  if (!rows.length) return null;
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  if (!columns.length) throw new Error("Registro vazio.");
  const values = [];
  const tuples = rows.map((row) => `(${columns.map((col) => {
    if (!Object.hasOwn(row, col) || row[col] === undefined) return "DEFAULT";
    values.push(parameter(row[col])); return `$${values.length}`;
  }).join(", ")})`);
  let text = `INSERT INTO public.${identifier(table)} (${columns.map(identifier).join(", ")}) VALUES ${tuples.join(", ")}`;
  if (conflictColumn) {
    const conflicts = conflictColumn.split(",");
    const updated = columns.filter((col) => !conflicts.includes(col));
    text += ` ON CONFLICT (${conflicts.map(identifier).join(", ")}) DO ${updated.length ? "UPDATE SET " + updated.map((col) => `${identifier(col)} = EXCLUDED.${identifier(col)}`).join(", ") : "NOTHING"}`;
  }
  return { text: text + (returning ? " RETURNING *" : ""), values };
}
