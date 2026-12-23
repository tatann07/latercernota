import { check } from "./model.js";
import { createHmac, timingSafeEqual } from "node:crypto";
const env = process.env;
export function options() {
  return [
    env.PAYPAL_CLIENT_ID && env.PAYPAL_SECRET ? "PayPal" : "",
    env.MP_TOKEN && env.MP_WEBHOOK_SECRET ? "Mercado Pago" : "",
  ].filter(Boolean);
}
async function json(url, options) {
  let r = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
  check(r.ok, "El proveedor no confirmó la operación", 502);
  return r.json();
}
const mp = (endpoint, b) =>
  json("https://api.mercadopago.com/" + endpoint, {
    method: b ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + env.MP_TOKEN,
      "Content-Type": "application/json",
    },
    body: b ? JSON.stringify(b) : undefined,
  });
async function paypal(endpoint, b, key) {
  let base =
    env.PAYPAL_LIVE === "yes"
      ? "https://api-m.paypal.com"
      : "https://api-m.sandbox.paypal.com";
  let auth =
    "Basic " +
    Buffer.from(env.PAYPAL_CLIENT_ID + ":" + env.PAYPAL_SECRET).toString(
      "base64",
    );
  let { access_token } = await json(base + "/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: auth,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  return json(base + "/v2/checkout/orders" + endpoint, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + access_token,
      "Content-Type": "application/json",
      "PayPal-Request-Id": key,
      Prefer: "return=representation",
    },
    body: JSON.stringify(b),
  });
}
export async function startExternal(o, url) {
  let back = url + "/#pedido/" + o.id;
  if (o.method === "PayPal") {
    let r = await paypal(
      "",
      {
        intent: "CAPTURE",
        purchase_units: [
          {
            reference_id: o.request,
            amount: { currency_code: "MXN", value: o.total.toFixed(2) },
          },
        ],
        payment_source: {
          paypal: {
            experience_context: {
              shipping_preference: "NO_SHIPPING",
              return_url: url + "/paypal-return",
              cancel_url: back,
            },
          },
        },
      },
      o.request,
    );
    let link = r.links.find((l) => ["payer-action", "approve"].includes(l.rel));
    check(link && r.id);
    return { session: r.id, redirect: link.href };
  }
  let r = await mp("checkout/preferences", {
    external_reference: o.request,
    items: [
      {
        id: o.id,
        title: "LA TERCER NOTA " + o.id,
        quantity: 1,
        currency_id: "MXN",
        unit_price: o.total,
      },
    ],
    notification_url: url + "/webhook/mp",
    back_urls: { success: back, pending: back, failure: back },
    expires: true,
    expiration_date_to: new Date(o.expires).toISOString(),
  });
  check(r.init_point && r.id);
  return { session: r.id, redirect: r.init_point };
}
export async function capture(o) {
  let r = await paypal(
    "/" + encodeURIComponent(o.checkout) + "/capture",
    {},
    "C-" + o.request,
  );
  let unit = r.purchase_units?.[0],
    c = unit?.payments?.captures?.[0];
  check(
    r.id === o.checkout &&
      unit?.reference_id === o.request &&
      c?.status === "COMPLETED" &&
      c.amount.currency_code === "MXN" &&
      +c.amount.value === o.total,
    "Pago por conciliar",
    409,
  );
  return c.id;
}
export async function mercado(req) {
  let id = req.query["data.id"],
    request = req.get("x-request-id");
  check(
    env.MP_WEBHOOK_SECRET && request && /^\d+$/.test(id),
    "Notificación inválida",
    403,
  );
  let parts = Object.fromEntries(
    (req.get("x-signature") || "").split(",").map((x) => x.trim().split("=")),
  );
  let expected = createHmac("sha256", env.MP_WEBHOOK_SECRET)
    .update("id:" + id + ";request-id:" + request + ";ts:" + parts.ts + ";")
    .digest();
  let actual = Buffer.from(parts.v1 || "", "hex");
  check(
    actual.length === expected.length && timingSafeEqual(actual, expected),
    "Firma inválida",
    403,
  );
  return mp("v1/payments/" + id);
}
