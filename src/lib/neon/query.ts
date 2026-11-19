import "server-only";

import { withProfileTransaction } from "./database";

type Row = Record<string, unknown>;
type Result<T> = { data: T; error: null; count: number | null } | {
  data: null; error: { message: string }; count: null;
};

const relations: Record<string, string> = {
  clients: "client_id", projects: "project_id",
  material_items: "material_item_id", plans: "plan_id",
};

function identifier(name: string) {
  if (!/^[a-z][a-z_0-9]*$/.test(name)) throw new Error("Invalid SQL identifier");
  return '"' + name + '"';
}

function projection(columns: string) {
  if (columns === "*") return "t.*";
  return (columns.match(/[^,()]+\([^()]+\)|[^,()]+/g) ?? []).map((part) => {
    const relation = /^([a-z_]+)(?:![a-z_]+)?\(([^()]+)\)$/.exec(part.trim());
    if (!relation) return "t." + identifier(part.trim());
    const [, name, fields] = relation;
    if (!Object.hasOwn(relations, name)) throw new Error("Unknown relation");
    const select = fields.split(",").map((field) => "r." + identifier(field.trim())).join(", ");
    return "(select row_to_json(nested) from (select " + select + " from public."
      + identifier(name) + " r where r.id = t." + identifier(relations[name]) + ") nested) as "
      + identifier(name);
  }).join(", ");
}

async function result<T>(work: () => Promise<T>, count = false): Promise<Result<T>> {
  try {
    const data = await work();
    return { data, error: null, count: count ? Number((data as Row[])[0].total) : null };
  } catch (error) {
    return { data: null, error: { message: error instanceof Error ? error.message : "Database error" }, count: null };
  }
}

export class LedgerQuery implements PromiseLike<Result<Row[]>> {
  private columns = "*";
  private operation = "select";
  private rows: Row[] = [];
  private filters: string[] = [];
  private values: unknown[] = [];
  private ordering: string[] = [];
  private rowLimit: number | undefined;
  private countOnly = false;
  private returning = false;

  constructor(private profileId: string, private table: string) {}

  select(columns = "*", options?: { count: "exact"; head: true }) {
    this.columns = columns;
    this.countOnly = Boolean(options?.head);
    this.returning = true;
    return this;
  }

  insert(rows: Row | Row[]) { this.operation = "insert"; this.rows = [rows].flat(); return this; }
  update(row: Row) { this.operation = "update"; this.rows = [row]; return this; }
  delete() { this.operation = "delete"; return this; }
  limit(value: number) { this.rowLimit = value; return this; }

  order(column: string, options: { ascending: boolean }) {
    this.ordering.push("t." + identifier(column) + (options.ascending ? " asc" : " desc"));
    return this;
  }

  private bind(value: unknown) { return "$" + this.values.push(value); }

  eq(column: string, value: unknown) {
    this.filters.push("t." + identifier(column) + " = " + this.bind(value));
    return this;
  }

  in(column: string, values: unknown[]) {
    this.filters.push("t." + identifier(column) + " = any(" + this.bind(values) + ")");
    return this;
  }

  is(column: string, value: null) {
    if (value !== null) throw new Error("Only null checks are supported");
    this.filters.push("t." + identifier(column) + " is null");
    return this;
  }

  private async run() {
    const table = "public." + identifier(this.table);
    const where = this.filters.length ? " where " + this.filters.join(" and ") : "";
    const returning = this.returning ? " returning " + projection(this.columns) : "";
    let sql: string;
    if (this.operation === "insert") {
      if (!this.rows.length) return [];
      const keys = Object.keys(this.rows[0]);
      const fields = keys.map(identifier).join(", ");
      const data = this.rows.map((row) => "(" + keys.map((key) => this.bind(row[key])).join(", ") + ")");
      sql = "insert into " + table + " as t (" + fields + ") values " + data.join(", ") + returning;
    } else if (this.operation === "update" || this.operation === "delete") {
      if (!where) throw new Error("A write filter is required");
      const assignments = Object.entries(this.rows[0] ?? {}).map(([key, value]) => identifier(key) + " = " + this.bind(value));
      sql = (this.operation === "delete" ? "delete from " + table + " as t"
        : "update " + table + " as t set " + assignments.join(", ")) + where + returning;
    } else {
      const columns = this.countOnly ? "count(*) as total" : projection(this.columns);
      const order = this.ordering.length ? " order by " + this.ordering.join(", ") : "";
      const limit = this.rowLimit === undefined ? "" : " limit " + this.bind(this.rowLimit);
      sql = "select " + columns + " from " + table + " t" + where + order + limit;
    }
    return withProfileTransaction(this.profileId, async (db) => (await db.query(sql, this.values)).rows as Row[]);
  }

  then<TResult1 = Result<Row[]>, TResult2 = never>(
    fulfilled?: ((value: Result<Row[]>) => TResult1 | PromiseLike<TResult1>) | null,
    rejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    return result(() => this.run(), this.countOnly).then(fulfilled, rejected);
  }

  single<T = Row>() { return this.one<T>(false) as Promise<Result<T>>; }
  maybeSingle<T = Row>() { return this.one<T>(true); }
  returns<T>() { return result(() => this.run() as Promise<T>, this.countOnly); }

  private one<T>(optional: boolean) {
    return result(async () => {
      const rows = await this.run();
      if (optional && rows.length === 0) return null;
      if (rows.length !== 1) throw new Error("Expected exactly one row");
      return rows[0] as T;
    });
  }
}

export function runLedgerFunction(profileId: string, name: string, parameters: Row) {
  const callFunction = () => withProfileTransaction(profileId, async (db) => {
    const parametersList = Object.keys(parameters).map((key, index) => identifier(key) + " => $" + (index + 1));
    const call = "public." + identifier(name) + "(" + parametersList.join(", ") + ")";
    if (name === "list_business_members") {
      return (await db.query("select * from " + call, Object.values(parameters))).rows;
    }
    return (await db.query("select " + call + " as value", Object.values(parameters))).rows[0].value;
  });
  const response = result(callFunction);
  return Object.assign(response, {
    returns: <T>() => response as Promise<Result<T>>,
  });
}
