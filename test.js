import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { id } from "./model.js";
import { TOTP, Secret } from "otpauth";
import { readSheet } from "read-excel-file/node";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ltn-"));
Object.assign(process.env, {
  DATA_DIR: dir,
  NODE_ENV: "test",
  PORT: "49387",
  SMTP_URL: "",
  STRIPE_KEY: "",
  PUBLIC_URL: "",
});
const { server } = await import("./server.js");
if (!server.listening) await once(server, "listening");
after(() => server.close());
let admin = "",
  client = "",
  password = id(),
  owner = "admin@example.test",
  buyer = "comprador@example.test";
async function call(route, b, cookie = "", status = 200) {
  let f = b instanceof FormData,
    r = await fetch("http://127.0.0.1:49387/api/" + route, {
      headers: {
        "x-ltn": "1",
        cookie,
        ...(f ? {} : { "content-type": "application/json" }),
      },
      method: b ? "POST" : "GET",
      body: f ? b : JSON.stringify(b),
    });
  if (route === "excel" && r.ok) return Buffer.from(await r.arrayBuffer());
  let j = await r.json();
  assert.equal(r.status, status, j.error || route);
  return { ...j, cookie: r.headers.get("set-cookie")?.split(";")[0] };
}
const state = async () => call("state"),
  stock = async () =>
    (await state()).products.find((p) => p.sku === "OS-75").available;
const b = { name: "Test", email: buyer, password };
test("Alta de propietario con clave local de un uso y aislamiento de clientes", async () => {
  await call("auth", { ...b, action: "setup", key: "invalid" }, "", 403);
  admin = (
    await call("auth", {
      ...b,
      email: owner,
      action: "setup",
      key: fs.readFileSync(dir + "/inicio.txt", "utf8"),
    })
  ).cookie;
  assert.ok(!fs.existsSync(dir + "/inicio.txt"));
  client = (await call("auth", { ...b, action: "register" })).cookie;
  await call("admin", undefined, client, 403);
  await call(
    "admin",
    { action: "move", sku: "SN-75", delta: 1, reason: "test" },
    client,
    403,
  );
  await call("admin", undefined, "", 401);
  assert.equal((await call("admin", undefined, admin)).modules.length, 13);
  assert.equal((await state()).products[0].cost, undefined);
  assert.equal(await stock(), 2);
});
let order;
test("Precio del servidor, cupón, concurrencia y reserva sin sobreventa", async () => {
  let data = {
    items: [{ sku: "OS-75", qty: 2, price: 1 }],
    code: "NOTA10",
    method: "Reserva",
    name: "Test",
    address: "Test",
    zip: "06100",
    city: "CDMX",
    state: "CDMX",
    phone: "1234567890",
    request: id(),
  };
  let q = await call("quote", data);
  assert.equal(q.total, 3402);
  assert.equal(q.items[0].cost, undefined);
  await call("buy", { ...data, total: 1 }, client, 400);
  let tries = await Promise.allSettled(
    [1, 2].map(() =>
      call("buy", { ...data, total: q.total, request: id() }, client),
    ),
  );
  assert.equal(tries.filter((x) => x.status === "fulfilled").length, 1);
  order = tries.find((x) => x.value).value;
  assert.equal(await stock(), 0);
  await call("quote", data, "", 400);
  await call(
    "admin",
    { action: "move", sku: "OS-75", delta: -1, reason: "Salida" },
    admin,
    400,
  );
  await call("track", { id: order.id, token: "wrong" }, "", 404);
  assert.equal((await call("track", order)).status, "Pago pendiente");
});
test("Entrega, opinión verificada, recompensas y devolución sin doble entrada", async () => {
  let update = (status) =>
    call("admin", { action: "order", status, id: order.id }, admin);
  await call(
    "me",
    { action: "review", sku: "OS-75", text: "test", stars: 4 },
    client,
    400,
  );
  for (let s of [
    "Pago confirmado",
    "En preparación",
    "Empaquetado",
    "Enviado",
    "Entregado",
  ])
    await update(s);
  assert.equal(await stock(), 0);
  assert.equal((await call("state", undefined, client)).me.points, 34);
  await call(
    "me",
    { action: "review", sku: "OS-75", text: "test", stars: 4 },
    client,
  );
  await call("me", { action: "return", id: order.id, reason: "test" }, client);
  await update("Devuelto");
  await update("Reembolsado");
  assert.equal(await stock(), 2);
  assert.equal((await call("state", undefined, client)).me.points, 0);
});
test("Alertas, CMS, existencias y exportación Excel", async () => {
  await call("me", { action: "alert", sku: "OS-125" }, client);
  await call(
    "admin",
    { action: "move", sku: "OS-125", delta: 1, reason: "Entrada" },
    admin,
  );
  assert.match(
    (await call("state", undefined, client)).me.messages[0],
    /Disponible/,
  );
  let cms = (await state()).cms;
  await call("admin", { ...cms, headline: "Test", action: "draft" }, admin);
  assert.equal((await state()).cms.headline, cms.headline);
  await call("admin", { ...cms, headline: "Test", action: "publish" }, admin);
  assert.equal((await state()).cms.headline, "Test");
  let p = (await call("admin", undefined, admin)).products[0],
    rows = [Object.keys(p), Object.values(p)];
  let file = await call("excel", { rows }, admin);
  assert.equal((await readSheet(file))[1][0], p.sku);
  let data = new FormData();
  data.append("file", new Blob([file]), "test.xlsx");
  await call("import", data, admin);
});
test("Segundo factor, control de roles y revocación de sesión", async () => {
  let { secret } = await call("me", { action: "otp" }, admin);
  let otp = new TOTP({ secret: Secret.fromBase32(secret) }).generate();
  await call("me", { action: "verify", otp }, admin);
  await call("auth", { action: "login", email: owner, password }, "", 401);
  await call("auth", { action: "login", email: owner, password, otp });
  let { me } = await call("state", undefined, client);
  await call("admin", { action: "role", id: me.id, role: "Marketing" }, admin);
  await call("admin", undefined, client, 401);
  client = (await call("auth", { action: "login", email: buyer, password }))
    .cookie;
  let suite = await call("admin", undefined, client);
  assert.ok(!suite.users && !suite.clients && !suite.orders[0].email);
  await call("admin", { action: "expense", amount: 12 }, client, 403);
});

test("Render de los módulos administrativos con datos aislados y de todas las rutas de compra", async () => {
  const vm = await import("node:vm"),
    ctx = vm.createContext({
      document: {
        querySelector: () => ({ close() {} }),
        addEventListener() {},
      },
      localStorage: { getItem: () => null, setItem() {} },
      sessionStorage: { visit: id() },
      innerWidth: 1400,
      FormData,
      crypto,
      location: { hash: "" },
      onhashchange: null,
      onpageshow: null,
      console,
      fetch: () => new Promise(() => {}),
      data: await call("state", undefined, admin),
      suite: await call("admin", undefined, admin),
    });
  vm.runInContext(fs.readFileSync("public/app.js", "utf8"), ctx);
  vm.runInContext(fs.readFileSync("public/suite.js", "utf8"), ctx);
  vm.runInContext("S=data;U=S.me;P=S.products;C=S.cms;A=suite", ctx);
  for (let k of ctx.suite.modules) {
    let html = vm.runInContext('arg="' + k + '";adminPage()', ctx);
    assert.ok(html.includes("BUSINESS SUITE"), k);
  }
  for (let k of [
    "inicio",
    "producto",
    "catalogo",
    "marcas",
    "asistente",
    "regalo",
    "comparar",
    "cuenta",
    "armario",
    "favoritos",
    "bolsa",
    "pedido",
    "pago",
  ]) {
    let html = vm.runInContext('route="' + k + '";arg="SN-75";page()', ctx);
    assert.ok(html.length > 10, k);
  }
});
test("Reservas de invitado, rechazo de cuerpos inválidos y panel aislado", async () => {
  let v = {
    items: [{ sku: "IV-75", qty: 1 }],
    name: "Test",
    address: "Test 123",
    city: "Test",
    zip: "11111",
    state: "Test",
    phone: "123",
    method: "Reserva",
    email: "guest@example.test",
    request: id(),
  };
  let q = await call("quote", v);
  assert.equal(q.total, 2589);
  let r = await call("buy", { ...v, total: q.total });
  await call("buy", { ...v, total: q.total }, "", 400);
  await call("quote", { items: [...v.items, ...v.items] }, "", 400);
  assert.equal((await call("state", undefined, admin)).me.orders.length, 0);
  await call(
    "admin",
    { action: "order", id: r.id, status: "Cancelado" },
    admin,
  );
  assert.equal((await call("track", r)).status, "Cancelado");
  await call(
    "campaign",
    { confirmed: true, subject: "Test", message: "Test" },
    admin,
    400,
  );
});

test("NOTA AI · permisos, consulta local y hojas de proveedor sin modificar productos", async () => {
  process.env.AI_ENABLED = "false";
  const data = await state();
  assert.equal(data.nota.online, false);
  const local = await call("nota/chat", { question: "hasta $2500" });
  assert.ok(
    local.products.length &&
      local.products.every((p) => p.price <= 2500 && p.cost === undefined),
  );
  assert.equal(
    (await call("nota/chat", { question: "Mis pedidos" })).account,
    true,
  );
  await call("nota/analysis", { question: "Ventas" }, client, 403);
  await call("nota/settings", {}, client, 403);
  await call("nota/research", { sku: "SN-75" }, admin, 503);
  const report = await call("nota/analysis", { question: "Ventas" }, admin);
  assert.equal(report.report.pedidosCobrados, 0);
  assert.ok(
    Array.isArray((await call("nota/audit", undefined, admin)).duplicates),
  );
  const file = await call(
    "excel",
    {
      rows: [
        ["SKU", "Producto", "Costo", "Existencias"],
        ["SN-75", "Santal Minuit", 500, 16],
      ],
    },
    admin,
  );
  const body = new FormData();
  body.append("file", new Blob([file]), "ejemplo.xlsx");
  const out = await call("nota/sheet", body, admin);
  assert.equal(out.rows[0].match, "SN-75");
  assert.equal(out.rows[0].data.cost, 500);
  assert.equal(
    (await state()).products.find((p) => p.sku === "SN-75").price,
    data.products.find((p) => p.sku === "SN-75").price,
  );
});
test("NOTA AI · proveedor simulado, cupos, fotografías, fuentes y autorización antes de publicar", async () => {
  const original = globalThis.fetch;
  Object.assign(process.env, {
    AI_ENABLED: "true",
    OPENAI_API_KEY: "test",
    OPENAI_MODEL: "gpt-5.4-mini",
  });
  let requests = [];
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith("https://api.openai.com/"))
      return original(url, init);
    const params = JSON.parse(init.body);
    requests.push(params);
    const response = params.tools
      ? "family: Amaderado de prueba\ntop: Cedro"
      : params.text?.format.schema.properties.code
        ? JSON.stringify({
            answer: "Propuesta",
            subject: "Prueba",
            code: "TEST",
            percent: 5,
          })
        : JSON.stringify({
            answer: "Selección",
            skus: ["SN-75", "NO-EXISTE"],
            identification: "Atelier Nocturne Santal Minuit",
          });
    return Response.json({
      status: "completed",
      usage: { input_tokens: 100, output_tokens: 30 },
      output: [
        {
          type: "message",
          content: [
            {
              type: "output_text",
              text: response,
              annotations: [
                {
                  type: "url_citation",
                  url: "https://example.com/perfume",
                  title: "Referencia",
                },
              ],
            },
          ],
        },
      ],
    });
  };
  try {
    const settings = (await call("admin", undefined, admin)).nota.settings;
    await call("nota/settings", { ...settings, budget: 1, guest: 1 }, admin);
    const upload = new FormData();
    upload.append(
      "file",
      new Blob([fs.readFileSync("public/media/santal.webp")]),
      "foto.webp",
    );
    const answer = await call("nota/chat", upload);
    assert.equal(answer.products[0].sku, "SN-75");
    assert.equal(requests[0].store, false);
    assert.equal(requests[0].input[0].content[0].type, "input_image");
    assert.ok(!JSON.stringify(requests[0]).includes('"cost"'));
    const basic = await call("nota/chat", { question: "otra recomendación" });
    assert.ok(basic.basic);
    assert.equal(requests.length, 1);
    const marketing = await call(
      "nota/analysis",
      { question: "Perfumes", mode: "marketing" },
      admin,
    );
    assert.equal(marketing.code, "TEST");
    assert.ok(!requests[1].input.includes(buyer));
    const draft = await call("nota/research", { sku: "SN-75" }, admin);
    assert.equal(draft.sources.length, 1);
    assert.notEqual(
      (await state()).products.find((p) => p.sku === "SN-75").family,
      draft.values.family,
    );
    assert.ok(!(await state()).nota.drafts);
    await call(
      "nota/review",
      { sku: "SN-75", accept: true, values: { ...draft.values, price: 1 } },
      client,
      403,
    );
    await call(
      "nota/review",
      { sku: "SN-75", accept: true, values: { ...draft.values, price: 1 } },
      admin,
    );
    const updated = (await state()).products.find((p) => p.sku === "SN-75");
    assert.equal(updated.family, draft.values.family);
    assert.notEqual(updated.price, 1);
    const panel = (await call("admin", undefined, admin)).nota;
    assert.equal(panel.usage.requests, 3);
    assert.equal(panel.usage.input, 300);
    assert.ok(panel.usage.spent > 0);
    await call("nota/settings", { ...settings, budget: 0 }, admin);
    await call("nota/research", { sku: "SN-75" }, admin, 429);
    assert.equal(requests.length, 3);
  } finally {
    globalThis.fetch = original;
    process.env.AI_ENABLED = "false";
    delete process.env.OPENAI_API_KEY;
  }
});
