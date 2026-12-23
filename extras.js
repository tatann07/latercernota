import { check, id, str, now } from "./model.js";
import { allow } from "./admin.js";
export function extras(app, { load, auth, tx, mail, send, url, email, user }) {
  const address = (d, u) => d.subscribers?.find((s) => s.email === u);
  app.post("/api/news", async (req, res) => {
    let to = email(req.body.email);
    let code = await tx((d) => {
      d.subscribers ??= [];
      let s = address(d, to);
      if (!s) {
        s = { email: to, key: id(), created: now(), active: false };
        d.subscribers.push(s);
      }
      if (!d.newsletter.includes(to)) d.newsletter.push(to);
      return s.key;
    });
    if (mail)
      send(to, "Confirma tu suscripción", url + "/#suscripcion/" + code);
    res.json({ ok: true });
  });
  app.post("/api/subscription", async (req, res) =>
    res.json(
      await tx((d) => {
        let s = d.subscribers?.find((x) => x.key === req.body.key);
        check(s, "Enlace no válido");
        s.active = req.body.active === true;
        if (!s.active) {
          d.newsletter = d.newsletter.filter((x) => x !== s.email);
          d.subscribers = d.subscribers.filter((x) => x !== s);
        }
        return { ok: true };
      }),
    ),
  );
  app.post("/api/cart-reminder", async (req, res) =>
    res.json(
      await tx((d) => {
        let u = auth(req, d);
        if (u.reminders) {
          u.savedCart = (req.body.items || []).slice(0, 80).map((l) => ({
            sku: str(l.sku),
            qty: Math.min(999, Math.max(1, parseInt(l.qty) || 1)),
          }));
          u.cartDate = now();
          u.reminded = false;
        }
        return { ok: true };
      }),
    ),
  );
  app.post("/api/campaign", async (req, res) => {
    let d = load(),
      u = auth(req, d);
    allow(u, "marketing");
    let { subject, message, kind } = req.body;
    check(
      mail && url.startsWith("https://"),
      "Configura SMTP y la URL pública HTTPS para enviar.",
    );
    check(
      str(subject) && str(message) && req.body.confirmed === true,
      "Confirma el envío",
    );
    let list = (d.subscribers || []).filter((x) => x.active);
    let sent = 0,
      failed = 0;
    for (let s of list) {
      let current = load(),
        sub = address(current, s.email);
      if (!sub?.active) continue;
      let customer = current.users.find((x) => x.email === s.email);
      let reminder = kind === "Recuperación";
      if (
        reminder &&
        (!customer?.reminders ||
          !customer.savedCart?.length ||
          customer.reminded ||
          Date.now() - Date.parse(customer.cartDate) < 1800000)
      )
        continue;
      let body =
        str(message, 4000) +
        "\n\n" +
        url +
        (reminder ? "/#restaurar" : "/") +
        "\n\nCancelar suscripción: " +
        url +
        "/#baja/" +
        s.key;
      try {
        await mail.sendMail({
          from: process.env.MAIL_FROM,
          to: s.email,
          subject: str(subject),
          text: body,
        });
        sent++;
        if (reminder)
          await tx((data) => {
            let x = data.users.find((x) => x.id === customer.id);
            if (x?.cartDate === customer.cartDate) x.reminded = true;
          });
      } catch {
        failed++;
      }
    }
    await tx((data) => {
      data.campaigns ??= [];
      data.campaigns.unshift({
        date: now(),
        subject: str(subject),
        kind: str(kind),
        sent,
        failed,
      });
      data.audit.unshift({
        date: now(),
        actor: u.email,
        action: "campaña",
        ref: str(subject),
      });
    });
    res.json({ sent, failed });
  });
  app.post("/api/insight", async (req, res) => {
    const d = load(),
      u = auth(req, d);
    allow(u, "asistente");
    check(process.env.LOCAL_MODEL, "Modelo local sin configurar");
    let since = Date.now() - 30 * 86400000;
    let orders = d.orders.filter(
      (o) =>
        o.paid &&
        Date.parse(o.paid) > since &&
        !["Reembolsado", "Devuelto"].includes(o.status),
    );
    let data = d.products.map((p) => {
      let rows = orders.flatMap((o) => o.items).filter((x) => x.sku === p.sku);
      return {
        sku: p.sku,
        marca: p.brand,
        stockFisico: p.stock,
        minimo: p.low,
        costo: p.cost,
        ventas: rows.reduce((s, l) => s + l.qty, 0),
        margenAntesDeDescuentos: rows.reduce(
          (s, l) => s + l.qty * (l.price - l.cost),
          0,
        ),
      };
    });
    let r = await fetch("http://127.0.0.1:11434/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.LOCAL_MODEL,
        stream: false,
        prompt:
          "Responde en español con cifras y recomendaciones. Eres un analista de solo lectura. Usa únicamente estos datos de 30 días. Nunca des por ejecutadas acciones. Datos: " +
          JSON.stringify(data) +
          "\nPregunta: " +
          str(req.body.question, 500),
      }),
      signal: AbortSignal.timeout(60000),
    });
    check(r.ok, "Modelo local no disponible");
    res.json({ answer: str((await r.json()).response, 5000), data });
  });
}
