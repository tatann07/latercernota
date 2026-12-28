import { installNota, publicAI, adminAI } from "./nota.js";
import portada from "./portada.js";
import { options, startExternal, capture, mercado } from "./payments.js";
import { extras } from "./extras.js";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { openStore } from "./storage.js";
import fs from "node:fs";
import path from "node:path";
import { createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import * as OTP from "otpauth";
import Stripe from "stripe";
import nodemailer from "nodemailer";
import multer from "multer";
import { parse } from "csv-parse/sync";
import { readSheet } from "read-excel-file/node";
import writeExcel from "write-excel-file/node";
import {
  check,
  str,
  integer,
  seed,
  quote,
  transition,
  available,
  rate,
  id,
  now,
  publicOrder,
} from "./model.js";
import { suite, permissions, mutate, allow, alerts } from "./admin.js";
if (!process.env.VERCEL) process.chdir(import.meta.dirname);
if (process.env.NODE_ENV !== "test" && fs.existsSync(".env"))
  process.loadEnvFile(".env");
const env = process.env,
  port = +env.PORT || 4827,
  host = "127.0.0.1",
  cloud = !!env.VERCEL,
  url =
    env.PUBLIC_URL ||
    (cloud
      ? "https://" + (env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL)
      : "http://" + host + ":" + port),
  dir = env.DATA_DIR || "data";
const stripe =
  env.STRIPE_KEY && env.STRIPE_WEBHOOK_SECRET
    ? new Stripe(env.STRIPE_KEY)
    : null;
const mail =
  env.SMTP_URL && env.MAIL_FROM
    ? nodemailer.createTransport(env.SMTP_URL)
    : null;
function send(to, subject, text) {
  if (mail)
    mail
      .sendMail({
        from: env.MAIL_FROM,
        to,
        subject: "LA TERCER NOTA · " + subject,
        text,
      })
      .catch(() => console.error("Error de envío SMTP"));
}
if (!cloud) fs.mkdirSync(dir + "/uploads", { recursive: true });
const { load, tx, refresh, image } = await openStore(
  process.env.NODE_TEST_CONTEXT !== undefined && env.NODE_ENV === "test",
);
const hash = (s) => createHash("sha256").update(s).digest("hex");
const setup = dir + "/inicio.txt";
if (
  !cloud &&
  !load().users.some((u) => u.role === "Propietario") &&
  !(!cloud && fs.existsSync(setup))
)
  fs.writeFileSync(setup, id(), { mode: 0o600 });
const app = express();
if (cloud) app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "upgrade-insecure-requests": null,
        "img-src": ["'self'", "data:", "blob:"],
        "frame-ancestors": ["'none'"],
      },
    },
    strictTransportSecurity: false,
  }),
);
app.use((req, res, next) => {
  check(
    (cloud
      ? [
          new URL(url).host,
          env.VERCEL_URL,
          env.VERCEL_PROJECT_PRODUCTION_URL,
        ].filter(Boolean)
      : [new URL(url).host, host + ":" + port, "localhost:" + port]
    ).includes(req.headers.host),
    "Origen inválido",
    403,
  );
  next();
});
app.get("/health", async (req, res) =>
  res.json({ service: "LA TERCER NOTA - TiDB" }),
);
app.use(
  "/uploads",
  express.static(dir + "/uploads", { immutable: true, maxAge: "1y" }),
);
app.get("/uploads/:file", async (req, res) => {
  const file = req.params.file;
  if (!/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(file)) return res.sendStatus(404);
  const bytes = await image(file);
  if (!bytes) return res.sendStatus(404);
  res
    .set("Cache-Control", "public,max-age=31536000,immutable")
    .type(path.extname(file))
    .send(bytes);
});
app.use("/icons", express.static("node_modules/lucide-static/icons"));
const release =
  env.VERCEL_DEPLOYMENT_ID ||
  env.VERCEL_URL ||
  env.VERCEL_GIT_COMMIT_SHA ||
  "local";
const html = portada.replaceAll("__RELEASE__", encodeURIComponent(release));
app.get("/version.json", (req, res) =>
  res.set("Cache-Control", "no-store").json({ release }),
);
app.get(["/", "/index.html"], (req, res) => {
  res.set("Cache-Control", "no-store");
  if (
    env.VERCEL_ENV === "production" &&
    req.headers.host === env.VERCEL_URL &&
    new URL(url).host !== req.headers.host
  )
    return res.redirect(302, new URL(url).origin + req.originalUrl);
  res.type("html").send(html);
});
app.use(express.static("public"));
function expire(d) {
  for (let o of d.orders)
    if (
      o.status === "Pago pendiente" &&
      ["Reserva", "PayPal"].includes(o.method) &&
      o.expires < Date.now()
    )
      transition(d, o, "Cancelado", "Sistema");
  alerts(d);
}
async function checkExpired() {
  if (
    load().orders.some(
      (o) =>
        o.status === "Pago pendiente" &&
        ["Reserva", "PayPal"].includes(o.method) &&
        o.expires < Date.now(),
    )
  )
    await tx(expire);
}
if (!cloud)
  setInterval(() => checkExpired().catch(console.error), 60000).unref();
app.use("/api", async (req, res, next) => {
  res.set("Cache-Control", "private,no-store");
  await refresh();
  if (cloud) await checkExpired();
  next();
});
app.post(
  "/webhook/stripe",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    check(stripe, "Sin configurar", 404);
    let event;
    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        req.headers["stripe-signature"],
        env.STRIPE_WEBHOOK_SECRET,
      );
    } catch {
      check(false, "Firma inválida");
    }
    let session = event.data.object;
    if (
      [
        "checkout.session.completed",
        "checkout.session.async_payment_succeeded",
        "checkout.session.async_payment_failed",
        "checkout.session.expired",
      ].includes(event.type)
    )
      await tx((d) => {
        let o = d.orders.find(
          (x) => x.id === session.metadata?.order && x.method === "Stripe",
        );
        if (!o || o.status !== "Pago pendiente") return;
        check(
          o.checkout === session.id &&
            session.currency === "mxn" &&
            Math.round(o.total * 100) === session.amount_total,
        );
        if (session.payment_status === "paid") {
          transition(d, o, "Pago confirmado", "Stripe");
          o.intent = session.payment_intent;
        } else if (/expired|failed/.test(event.type))
          transition(d, o, "Cancelado", "Stripe");
      });
    if (event.type === "charge.refunded" && session.refunded)
      await tx((d) => {
        let o = d.orders.find(
          (x) => x.intent && x.intent === session.payment_intent,
        );
        if (o && o.status !== "Reembolsado")
          transition(d, o, "Reembolsado", "Stripe");
      });
    res.sendStatus(200);
  },
);
app.get("/paypal-return", async (req, res) => {
  const o = load().orders.find(
    (x) =>
      x.method === "PayPal" && x.checkout && x.checkout === req.query.token,
  );
  check(o, "Pedido desconocido", 404);
  res.redirect("/#pedido/" + o.id);
});
app.post("/webhook/mp", async (req, res) => {
  let p = await mercado(req);
  await tx((d) => {
    let o = d.orders.find(
      (x) => x.request === p.external_reference && x.method === "Mercado Pago",
    );
    check(o && p.currency_id === "MXN" && +p.transaction_amount === o.total);
    if (p.status === "approved" && o.status === "Pago pendiente") {
      transition(d, o, "Pago confirmado", "Mercado Pago");
      o.intent = String(p.id);
    }
    if (
      p.status === "refunded" &&
      o.intent === String(p.id) &&
      o.status !== "Reembolsado"
    )
      transition(d, o, "Reembolsado", "Mercado Pago");
  });
  res.sendStatus(200);
});
app.use(
  "/api",
  rateLimit({ limit: 420, windowMs: 60000 }),
  express.json({ limit: "1mb" }),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET")
      check(
        req.get("x-ltn") === "1" &&
          (!req.get("origin") ||
            (cloud
              ? req.get("origin") === "https://" + req.headers.host
              : [
                  url,
                  "http://" + host + ":" + port,
                  "http://localhost:" + port,
                ].includes(req.get("origin")))),
        "Origen rechazado",
        403,
      );
    req.sid = hash(
      req.headers.cookie?.match(/(?:^|; )ltn=([a-f0-9]{32})/)?.[1] || "",
    );
    next();
  },
);
const user = (req, d) =>
  d.users.find(
    (u) =>
      !u.blocked &&
      u.sessions.some((s) => s.sid === req.sid && s.until > Date.now()),
  );
const auth = (req, d) => {
  let u = user(req, d);
  check(u, "Inicia sesión", 401);
  return u;
};
const email = (s) => {
  s = str(s, 254).toLowerCase();
  check(/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(s), "Correo inválido");
  return s;
};
const pass = async (p, salt) => {
  check(
    typeof p === "string" && p.length >= 12 && p.length <= 200,
    "La contraseña requiere entre 12 y 200 caracteres",
  );
  return (
    await promisify(scrypt)(p, salt, 64, { N: 32768, maxmem: 67108864 })
  ).toString("hex");
};
const otp = (secret, code) =>
  new OTP.TOTP({ secret: OTP.Secret.fromBase32(secret) }).validate({
    token: str(code),
    window: 1,
  }) !== null;
app.post(
  "/api/auth",
  rateLimit({
    limit: 18,
    windowMs: 600000,
    message: { error: "Espera unos minutos antes de intentar de nuevo" },
  }),
  async (req, res) => {
    let b = req.body,
      action = b.action,
      address = email(b.email),
      found = load().users.find((x) => x.email === address);
    if (action === "forgot") {
      check(
        mail,
        "La recuperación por correo requiere SMTP. Usa la recuperación local del propietario.",
      );
      if (found) {
        let token = id();
        await tx(
          (d) =>
            (d.users.find((x) => x.id === found.id).reset = {
              hash: hash(token),
              until: Date.now() + 900000,
            }),
        );
        send(address, "Recuperar acceso", url + "/#reset/" + token);
      }
      return res.json({ ok: true });
    }
    let salt = action === "login" && found ? found.salt : id(),
      password = await pass(b.password, salt),
      token = id();
    await tx((d) => {
      let u = d.users.find((x) => x.email === address);
      if (action === "login" || action === "reset") {
        check(
          u &&
            !u.blocked &&
            (action === "login"
              ? u.salt === salt &&
                timingSafeEqual(Buffer.from(password), Buffer.from(u.password))
              : u.reset?.until > Date.now() &&
                u.reset.hash === hash(str(b.token))),
          "Credenciales incorrectas",
          401,
        );
        if (u.otp)
          check(otp(u.otp, b.otp), "Código de doble factor requerido", 401);
        if (action === "reset") {
          Object.assign(u, { password, salt, sessions: [], reset: null });
        }
      } else {
        check(
          ["register", "setup"].includes(action) && !u && str(b.name),
          "Correo registrado o datos incompletos",
        );
        let owner = action === "setup";
        if (owner)
          check(
            !d.users.some((x) => x.role === "Propietario") &&
              !cloud &&
              fs.existsSync(setup) &&
              fs.readFileSync(setup, "utf8").trim() === b.key,
            "Clave inicial inválida",
            403,
          );
        u = {
          name: str(b.name),
          email: address,
          password,
          salt,
          id: id(),
          role: owner ? "Propietario" : "",
          created: now(),
          sessions: [],
          points: 0,
          messages: [],
          favorites: [],
          closet: [],
          alerts: [],
          addresses: [],
        };
        d.users.push(u);
      }
      u.sessions = u.sessions.filter((s) => s.until > Date.now()).slice(-4);
      u.sessions.unshift({
        sid: hash(token),
        until: Date.now() + 43200000,
        date: now(),
      });
      d.audit.unshift({ date: now(), action, actor: address });
    });
    if (action === "setup") fs.rmSync(setup, { force: true });
    res
      .cookie("ltn", token, {
        httpOnly: true,
        sameSite: "lax",
        secure: url.startsWith("https:"),
        maxAge: 43200000,
      })
      .json({ ok: true });
  },
);
app.get("/api/state", async (req, res) => {
  let d = load(),
    u = user(req, d);
  let me = null;
  if (u) {
    let {
      id,
      name,
      email,
      phone,
      addresses,
      favorites,
      closet,
      alerts,
      messages,
      points,
      consent,
      prefs,
      role,
      sessions,
    } = u;
    me = {
      reminders: u.reminders,
      savedCart: u.savedCart,
      id,
      name,
      email,
      phone,
      addresses,
      favorites,
      closet,
      alerts,
      messages,
      points,
      consent,
      prefs,
      role,
      sessions: sessions.map((s) => ({
        date: s.date,
        current: s.sid === req.sid,
      })),
      twoFactor: !!u.otp,
      orders: d.orders.filter((o) => o.user === id).map(publicOrder),
    };
  }
  res.json({
    me,
    setup:
      !cloud &&
      fs.existsSync(setup) &&
      !d.users.some((x) => x.role === "Propietario"),
    config: d.config,
    cms: d.cms,
    nota: publicAI(d),
    localAI: !!env.LOCAL_MODEL,
    external: options(),
    stripe: !!stripe,
    mail: !!mail,
    products: d.products
      .filter((p) => p.status === "Publicado")
      .map(({ cost, supplier, lot, barcode, low, stock, ...p }) => ({
        ...p,
        available: available(d, { ...p, stock }),
        sold: d.orders
          .filter(
            (o) => o.paid && !["Devuelto", "Reembolsado"].includes(o.status),
          )
          .reduce(
            (a, o) => a + (o.items.find((l) => l.sku === p.sku)?.qty || 0),
            0,
          ),
      })),
    reviews: d.reviews,
  });
});
app.get("/api/admin", async (req, res) => {
  let d = load();
  const u = auth(req, d),
    data = suite(d, u);
  if (data.modules.includes("asistente")) data.nota = adminAI(d, u);
  res.json(data);
});
app.post(
  "/api/me",
  rateLimit({ limit: 50, windowMs: 60000 }),
  async (req, res) =>
    res.json(
      await tx((d) => {
        let u = auth(req, d),
          b = req.body;
        switch (b.action) {
          case "logout":
            u.sessions = u.sessions.filter((s) => s.sid !== req.sid);
            break;
          case "revoke":
            u.sessions = u.sessions.filter((s) => s.sid === req.sid);
            break;
          case "profile":
            check(str(b.name), "Escribe un nombre");
            u.name = str(b.name);
            u.phone = str(b.phone);
            u.prefs = str(b.prefs);
            u.consent = !!b.consent;
            u.reminders = !!b.reminders;
            if (!u.reminders) u.savedCart = [];
            u.addresses = str(b.addresses, 2000).split("\n").filter(Boolean);
            break;
          case "otp":
            check(!u.otp);
            u.pending = new OTP.Secret({ size: 20 }).base32;
            return { secret: u.pending };
          case "verify":
            check(u.pending && otp(u.pending, b.otp), "Código incorrecto");
            u.otp = u.pending;
            delete u.pending;
            u.sessions = u.sessions.filter((s) => s.sid === req.sid);
            break;
          case "favorites":
          case "closet": {
            let key = str(b.sku);
            check(key);
            let list = u[b.action];
            u[b.action] = list.includes(key)
              ? list.filter((k) => k !== key)
              : [key, ...list];
            break;
          }
          case "alert": {
            let p = d.products.find((p) => p.sku === b.sku);
            check(p);
            u.alerts = u.alerts.some((a) => a.sku === b.sku)
              ? u.alerts.filter((a) => a.sku !== b.sku)
              : [
                  ...u.alerts,
                  { sku: p.sku, price: rate(p), stock: available(d, p) > 0 },
                ];
            break;
          }
          case "return": {
            let o = d.orders.find(
              (x) =>
                x.id === b.id && x.user === u.id && x.status === "Entregado",
            );
            check(o && str(b.reason));
            o.returnReason = str(b.reason, 1000);
            break;
          }
          case "review":
            check(
              d.orders.some(
                (o) =>
                  o.user === u.id &&
                  o.status === "Entregado" &&
                  o.items.some((l) => l.sku === b.sku),
              ) &&
                !d.reviews.some((r) => r.user === u.id && r.sku === b.sku) &&
                integer(b.stars) >= 1 &&
                b.stars <= 5 &&
                str(b.text),
              "Se permite una reseña por producto entregado",
            );
            d.reviews.push({
              user: u.id,
              sku: b.sku,
              stars: +b.stars,
              text: str(b.text, 500),
              name: u.name.split(" ")[0],
            });
            break;
          default:
            check(false);
        }
        return { ok: true };
      }),
    ),
);
app.post("/api/event", async (req, res) =>
  res.json(
    await tx((d) => {
      let { type, value, visit, device } = req.body;
      check(
        [
          "visita",
          "vista",
          "búsqueda",
          "sin resultados",
          "bolsa",
          "vacía",
          "pedido",
        ].includes(type),
      );
      d.events.unshift({
        type,
        value: str(value, 80),
        date: now(),
        visit: str(visit),
        device: str(device),
      });
      d.events.length = Math.min(d.events.length, 20000);
      return { ok: true };
    }),
  ),
);
extras(app, { load, auth, tx, mail, send, url, email, user });
app.post("/api/track", async (req, res) => {
  let o = load().orders.find(
    (x) => x.id === req.body.id && x.token === req.body.token,
  );
  check(o, "Pedido no encontrado", 404);
  res.json(publicOrder(o));
});
app.post("/api/quote", async (req, res) => {
  let d = load();
  res.json(publicOrder(quote(d, req.body, user(req, d))));
});
app.post("/api/capture", async (req, res) => {
  let o = load().orders.find(
    (x) =>
      x.id === req.body.id &&
      x.token === req.body.token &&
      x.method === "PayPal" &&
      x.checkout &&
      x.status === "Pago pendiente",
  );
  check(o && Date.now() < o.expires, "Reserva vencida o no encontrada");
  let intent = await capture(o);
  await tx((d) => {
    let order = d.orders.find((x) => x.id === o.id);
    if (order.status === "Pago pendiente") {
      transition(d, order, "Pago confirmado", "PayPal");
      order.intent = intent;
    }
  });
  res.json({ ok: true });
});
app.post(
  "/api/buy",
  rateLimit({ limit: 15, windowMs: 600000 }),
  async (req, res) => {
    let b = req.body;
    let o = await tx((d) => {
      expire(d);
      let u = user(req, d);
      check(
        str(b.name) &&
          str(b.address) &&
          /^\d{5}$/.test(b.zip) &&
          str(b.city) &&
          str(b.state) &&
          str(b.phone),
        "Completa tu dirección",
      );
      check(
        b.method === "Stripe"
          ? stripe
          : b.method === "Reserva" || options().includes(b.method),
        "Método no disponible",
      );
      check(
        /^[a-f0-9]{32}$/.test(b.request) &&
          !d.orders.some((x) => x.request === b.request),
        "Pedido ya registrado",
      );
      let q = quote(d, b, u);
      check(q.total === b.total, "El total cambió. Actualiza la bolsa.");
      let order = {
        ...q,
        request: b.request,
        id: "LT-" + (1001 + d.orders.length),
        date: now(),
        user: u?.id || "",
        token: id(),
        email: u?.email || email(b.email),
        name: str(b.name),
        phone: str(b.phone),
        address: [b.address, b.zip, b.city, b.state]
          .map((v) => str(v))
          .join(", "),
        invoice: str(b.invoice, 500),
        method: b.method,
        delivery: b.delivery === "Exprés" ? "Exprés" : "Estándar",
        status: "Pago pendiente",
        history: [{ status: "Pedido recibido", date: now(), actor: "Tienda" }],
        expires: Date.now() + 3600000,
        device: str(b.device),
        visit: str(b.visit),
      };
      if (u) {
        u.points -= q.points;
        u.savedCart = [];
      }
      d.orders.unshift(order);
      alerts(d);
      return order;
    });
    let redirect = "";
    if (o.method === "Stripe") {
      try {
        let session = await stripe.checkout.sessions.create(
          {
            mode: "payment",
            customer_email: o.email,
            metadata: { order: o.id },
            expires_at: Math.floor(o.expires / 1000),
            line_items: [
              {
                quantity: 1,
                price_data: {
                  currency: "mxn",
                  unit_amount: Math.round(o.total * 100),
                  product_data: { name: "LA TERCER NOTA · " + o.id },
                },
              },
            ],
            success_url: url + "/#pedido/" + o.id,
            cancel_url: url + "/#pedido/" + o.id,
          },
          { idempotencyKey: o.request },
        );
        await tx(
          (d) => (d.orders.find((x) => x.id === o.id).checkout = session.id),
        );
        redirect = session.url;
      } catch {
        await tx((d) =>
          transition(
            d,
            d.orders.find((x) => x.id === o.id),
            "Cancelado",
            "Stripe",
          ),
        );
        check(
          false,
          "No fue posible abrir el pago. Se liberó la reserva.",
          502,
        );
      }
    }
    if (options().includes(o.method)) {
      try {
        let r = await startExternal(o, url);
        await tx(
          (d) => (d.orders.find((x) => x.id === o.id).checkout = r.session),
        );
        redirect = r.redirect;
      } catch {
        await tx((d) =>
          transition(
            d,
            d.orders.find((x) => x.id === o.id),
            "Cancelado",
            "Proveedor",
          ),
        );
        check(false, "No se pudo iniciar el pago del proveedor", 502);
      }
    }
    send(
      o.email,
      "Pedido " + o.id,
      "Pago pendiente. Seguimiento: " +
        url +
        "/#pedido/" +
        o.id +
        "/" +
        o.token,
    );
    res.json({ id: o.id, token: o.token, redirect });
  },
);

app.post("/api/admin", async (req, res) => {
  let result = await tx((d) => {
    let u = auth(req, d),
      b = req.body;
    let order = b.action === "order" && d.orders.find((x) => x.id === b.id);
    let previous = order?.status;
    mutate(d, u, b);
    return order && previous !== order.status ? order : null;
  });
  if (result)
    send(
      result.email,
      result.id,
      result.status + " · " + (result.tracking || ""),
    );
  res.json({ ok: true });
});
const upload = multer({
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
}).single("file");
installNota(app, { load, tx, user, auth, upload });
app.post("/api/upload", upload, async (req, res) => {
  let d = load(),
    u = auth(req, d);
  check(
    permissions(u).some((m) => ["editor", "productos"].includes(m)),
    "Sin permiso",
    403,
  );
  let f = req.file?.buffer;
  check(f);
  let ext =
    f.subarray(0, 3).toString("hex") === "ffd8ff"
      ? "jpg"
      : f.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
        ? "png"
        : f.toString("ascii", 8, 12) === "WEBP"
          ? "webp"
          : "";
  check(ext, "Usa JPG, PNG o WebP");
  let file = "/uploads/" + id() + "." + ext;
  await image(file.slice(9), f);
  res.json({ file });
});
app.post("/api/import", upload, async (req, res) => {
  allow(auth(req, load()), "productos");
  let f = req.file;
  check(f);
  let rows = f.originalname.toLowerCase().endsWith(".xlsx")
    ? await readSheet(f.buffer)
    : parse(f.buffer, { bom: true, skip_empty_lines: true });
  let keys = rows.shift().map(String);
  check(
    keys.includes("sku") && rows.length && rows.length <= 2000,
    "Usa como plantilla el catálogo exportado. Máximo 2000 filas.",
  );
  await tx((d) =>
    mutate(d, auth(req, d), {
      action: "import",
      rows: rows.map((r) =>
        Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ""])),
      ),
    }),
  );
  res.json({ ok: true });
});
app.post("/api/excel", async (req, res) => {
  check(permissions(auth(req, load())).length, "Sin permiso", 403);
  let rows = req.body.rows;
  check(Array.isArray(rows) && rows.length);
  res
    .type("xlsx")
    .send(
      await writeExcel(
        rows.map((r) =>
          r.map((v) => ({ value: String(v ?? ""), type: String })),
        ),
      ).toBuffer(),
    );
});
app.use((err, req, res, next) => {
  if (!err.status) console.error(err.message);
  res.status(err.status || 400).json({
    error: err.status
      ? err.message
      : "No se pudo procesar la solicitud. Verifica los datos o el archivo.",
  });
});
export default app;
export const server = cloud
  ? null
  : app.listen(port, host, () =>
      console.log(
        "LA TERCER NOTA   " +
          url +
          "\nBusiness Suite   " +
          url +
          "/#admin" +
          (!cloud && fs.existsSync(setup)
            ? "\nClave de primer acceso en data/inicio.txt"
            : ""),
      ),
    );
