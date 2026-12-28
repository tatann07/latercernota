import { configure } from "./windows.js";

import mysql from "mysql2/promise";
import { seed } from "./model.js";
import { createHash } from "node:crypto";
const database = "la_tercer_nota";
const tables = [
  "products productos sku name brand ml stock price cost status",
  "users usuarios id email role",
  "orders pedidos id user status total date",
  "lines detalle_pedido - orderId sku qty price",
  "moves movimientos - sku delta date",
  "suppliers proveedores id name",
  "expenses gastos id amount date",
  "purchases compras id sku qty amount",
  "events eventos - type date",
  "audit auditoria - action date",
  "reviews resenas - sku user stars",
  "newsletter newsletter -",
  "coupons cupones id code",
  "subscribers suscriptores key email",
  "campaigns campanas - subject date",
  "settings ajustes key",
].map((s) => {
  let [k, n, pk, ...fields] = s.split(" ");
  return { k, name: "ltn_" + n, pk, fields };
});
const col = (x) => "v_" + x.toLowerCase();
export function schema(local = false) {
  const name = (s) => (local ? "" : "la_tercer_nota.") + s;
  let sql = [
    "CREATE TABLE IF NOT EXISTS " +
      name("ltn_control") +
      " (id INT PRIMARY KEY,revision BIGINT NOT NULL)",
  ];
  for (let t of tables) {
    let columns = [
      "clave VARCHAR(128) PRIMARY KEY",
      "posicion BIGINT NOT NULL",
      ...t.fields.map(
        (x) =>
          col(x) +
          " " +
          ("ml stock price cost total qty delta amount stars"
            .split(" ")
            .includes(x)
            ? "DECIMAL(18,2)"
            : x === "orderId" || x === "sku"
              ? "VARCHAR(128)"
              : "TEXT"),
      ),
      "datos LONGTEXT NOT NULL",
    ];
    if (t.k === "lines")
      columns.push(
        "FOREIGN KEY (v_orderid) REFERENCES " + name("ltn_pedidos") + "(clave)",
        "FOREIGN KEY (v_sku) REFERENCES " + name("ltn_productos") + "(clave)",
      );
    sql.push(
      "CREATE TABLE IF NOT EXISTS " +
        name(t.name) +
        " (\n  " +
        columns.join(",\n  ") +
        "\n)" +
        (local ? "" : " DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin"),
    );
  }
  sql.push(
    "INSERT " +
      (local ? "OR IGNORE" : "IGNORE") +
      " INTO " +
      name("ltn_control") +
      " (id,revision) VALUES (1,0)",
  );
  return sql.join(";\n\n") + ";\n";
}
function encode(d) {
  let grouped = {
    ...d,
    settings: ["cms", "config", "draft", ...(d.nota ? ["nota"] : [])].map(
      (key) => ({ key, value: d[key] }),
    ),
    lines: [],
  };
  grouped.orders = d.orders.map(({ items, ...o }) => {
    for (let l of items) grouped.lines.push({ ...l, orderId: o.id });
    return o;
  });
  return tables.map(({ k, pk, fields }) => {
    let map = new Map(),
      rows = grouped[k] || [];
    rows.forEach((x, i) => {
      const json = JSON.stringify(x);
      let key =
        pk !== "-" ? x[pk] : createHash("sha256").update(json).digest("hex");
      if (!key) throw Error("Falta identificador en " + k);
      if (map.has(key)) {
        if (pk !== "-") throw Error("Clave repetida en " + k);
        let n = 1;
        while (map.has(key + "-" + n)) n++;
        key += "-" + n;
      }
      map.set(key, [
        key,
        rows.length - i,
        ...fields.map((f) => x[f] ?? null),
        json,
      ]);
    });
    return map;
  });
}
async function read(run) {
  let d = {};
  for (let t of tables)
    d[t.k] = (
      await run(
        "SELECT datos FROM " +
          t.name +
          (t.k === "settings" ? " WHERE clave NOT LIKE 'img-%'" : "") +
          " ORDER BY posicion DESC",
      )
    ).map((x) => JSON.parse(x.datos));
  for (let x of d.settings) d[x.key] = x.value;
  for (let o of d.orders)
    o.items = d.lines
      .filter((x) => x.orderId === o.id)
      .map(({ orderId, ...line }) => line);
  delete d.settings;
  delete d.lines;
  if (!d.config || !d.cms) throw Error("Faltan ajustes de la tienda");
  return d;
}
async function save(run, old, d) {
  const prior = old ? encode(old) : tables.map(() => new Map()),
    next = encode(d);
  for (let i = tables.length - 1; i >= 0; i--)
    for (let key of prior[i].keys())
      if (!next[i].has(key))
        await run("DELETE FROM " + tables[i].name + " WHERE clave=?", [key]);
  for (let [i, t] of tables.entries()) {
    let cols = ["clave", "posicion", ...t.fields.map(col), "datos"];
    const fresh = [...next[i]]
      .filter(([key]) => !prior[i].has(key))
      .map(([, row]) => row);
    for (let j = 0; j < fresh.length; j += 40) {
      const batch = fresh.slice(j, j + 40);
      const slot = "(" + cols.map(() => "?").join(",") + ")";
      await run(
        "INSERT INTO " +
          t.name +
          " (" +
          cols.join(",") +
          ") VALUES " +
          batch.map(() => slot).join(","),
        batch.flat(),
      );
    }
    for (let [key, row] of next[i]) {
      let prev = prior[i].get(key);
      if (!prev) continue;
      if (prev.at(-1) !== row.at(-1) || prev[1] !== row[1])
        await run(
          "UPDATE " +
            t.name +
            " SET " +
            cols
              .slice(1)
              .map((c) => c + "=?")
              .join(",") +
            " WHERE clave=?",
          [...row.slice(1), key],
        );
    }
  }
}
export async function openStore(test = false) {
  let connect;
  if (test) {
    const { DatabaseSync } = await import("node:sqlite");
    let db = new DatabaseSync(":memory:");
    db.exec(schema(true));
    connect = async () => ({
      run: async (sql, args = []) => {
        let st = db.prepare(sql);
        return sql.startsWith("SELECT") ? st.all(...args) : st.run(...args);
      },
      release() {},
    });
  } else {
    configure();
    const { DB_HOST, DB_PASSWORD, DB_USER, DB_NAME, DB_PORT } = process.env;
    const user = DB_USER;
    if (
      !DB_PASSWORD ||
      !/^\w+\.nota_app$/.test(user || "") ||
      DB_NAME !== database ||
      !/^[-a-z0-9.]+\.tidbcloud\.com$/i.test(DB_HOST || "")
    )
      throw Error(
        "Configura .env con el host TiDB, la_tercer_nota y nota_app. Ejecuta Configurar.cmd.",
      );
    let pool = mysql.createPool({
      host: DB_HOST,
      port: Number(DB_PORT || 4000),
      user,
      password: DB_PASSWORD,
      database,
      ssl: {
        rejectUnauthorized: true,
        verifyIdentity: true,
        minVersion: "TLSv1.2",
      },
      connectionLimit: 3,
      connectTimeout: 12000,
    });
    connect = async () => {
      let c = await pool.getConnection();
      return {
        run: async (sql, args = []) =>
          args.length
            ? (await c.execute(sql, args))[0]
            : (await c.query(sql))[0],
        release: () => c.release(),
      };
    };
    let c = await connect();
    try {
      let [info] = await c.run(
        "SELECT DATABASE() AS db, CURRENT_USER() AS account",
      );
      if (info.db !== database || info.account.split("@")[0] !== user)
        throw Error("Cuenta o base de datos incorrecta");
      let grants = await c.run("SHOW GRANTS");
      let allowed = new Set();
      for (let g of grants) {
        let stmt = Object.values(g)[0].replace(/[\x60\\]/g, "");
        if (/^GRANT USAGE ON \*\.\* TO /i.test(stmt)) continue;
        let match = stmt.match(/^GRANT (.+?) ON la_tercer_nota\.\* TO /i);
        if (!match || /WITH GRANT OPTION/i.test(stmt))
          throw Error("Permisos adicionales inesperados en nota_app");
        for (let k of match[1].split(",")) allowed.add(k.trim().toUpperCase());
      }
      if (
        allowed.size !== 4 ||
        !["SELECT", "INSERT", "UPDATE", "DELETE"].every((x) => allowed.has(x))
      )
        throw Error("Revisa los permisos de nota_app");
    } finally {
      c.release();
    }
  }
  let queue = Promise.resolve(),
    cache,
    rev = -1;
  async function transaction(fn) {
    const c = await connect(),
      run = c.run;
    try {
      await run(test ? "BEGIN IMMEDIATE" : "BEGIN PESSIMISTIC");
      let [record] = await run(
        "SELECT revision FROM ltn_control WHERE id=1" +
          (test ? "" : " FOR UPDATE"),
      );
      if (!record) throw Error("Ejecuta primero 01-esquema.sql");
      let current = Number(record.revision);
      if (current === 0) {
        for (let t of tables) {
          if ((await run("SELECT clave FROM " + t.name + " LIMIT 1")).length)
            throw Error("Inicialización detenida: tabla no vacía");
        }
      }
      let before =
        current === 0
          ? null
          : current === rev && !test
            ? cache
            : await read(run);
      if (!fn && before) {
        await run("COMMIT");
        cache = before;
        rev = current;
        return;
      }
      let d = before ? structuredClone(before) : seed();
      let result = fn?.(d);
      await save(run, before, d);
      await run("UPDATE ltn_control SET revision=revision+1 WHERE id=1");
      await run("COMMIT");
      cache = d;
      rev = current + 1;
      return result;
    } catch (err) {
      await run("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      c.release();
    }
  }
  function tx(fn) {
    let p = queue.then(() => transaction(fn));
    queue = p.catch(() => {});
    return p;
  }
  await tx();
  async function query(sql, args = []) {
    const c = await connect();
    try {
      return await c.run(sql, args);
    } finally {
      c.release();
    }
  }
  async function refresh() {
    const [r] = await query("SELECT revision FROM ltn_control WHERE id=1");
    if (Number(r.revision) !== rev) await tx();
  }
  async function image(file, bytes) {
    const key = "img-" + file;
    if (bytes)
      return query(
        "INSERT INTO ltn_ajustes (clave,posicion,datos) VALUES (?,0,?)",
        [key, bytes.toString("base64")],
      );
    const [row] = await query("SELECT datos FROM ltn_ajustes WHERE clave=?", [
      key,
    ]);
    return row && Buffer.from(row.datos, "base64");
  }
  return { load: () => structuredClone(cache), tx, refresh, image };
}
