import { randomBytes } from "node:crypto";
export const id = () => randomBytes(16).toString("hex");
export function check(ok, message = "Datos incorrectos", status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
export const str = (s, n = 150) =>
  String(s ?? "")
    .trim()
    .slice(0, n);
export const num = (n, max = 10000000) => {
  n = Number(n);
  check(Number.isFinite(n) && n >= 0 && n <= max, "Importe fuera de rango");
  return Math.round(n * 100) / 100;
};
export const integer = (n) => {
  check(Number.isSafeInteger(Number(n)), "Se requiere un entero");
  return num(n);
};
export const roles = {
  Propietario: [
    "panel",
    "productos",
    "inventario",
    "pedidos",
    "clientes",
    "proveedores",
    "finanzas",
    "marketing",
    "editor",
    "analitica",
    "asistente",
    "usuarios",
    "ajustes",
  ],
  Administrador: [
    "panel",
    "productos",
    "inventario",
    "pedidos",
    "clientes",
    "proveedores",
    "finanzas",
    "marketing",
    "editor",
    "analitica",
    "asistente",
  ],
  Inventario: ["productos", "inventario", "proveedores"],
  Ventas: ["pedidos", "clientes"],
  Marketing: ["marketing", "editor", "analitica"],
  Atención: ["clientes", "pedidos"],
  Contabilidad: ["finanzas"],
};
export const next = {
  "Pago pendiente": ["Pago confirmado", "Cancelado"],
  "Pago confirmado": ["En preparación", "Reembolsado"],
  "En preparación": ["Empaquetado", "Reembolsado"],
  Empaquetado: ["Enviado", "Reembolsado"],
  Enviado: ["Entregado", "Devuelto"],
  Entregado: ["Devuelto"],
  Devuelto: ["Reembolsado"],
};
export const now = () => new Date().toISOString();
export const day = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Mexico_City" }).format(
    new Date(),
  );
export function seed() {
  let products = [
    [
      "SN",
      "Santal Minuit",
      "Atelier Nocturne",
      "Nicho",
      "Unisex",
      "Amaderado",
      "Bergamota, Pimienta rosa",
      "Iris, Cedro",
      "Sándalo, Ámbar",
      "Otoño",
      "Noche",
      "Intensa",
      "6–8 h",
      "santal",
      3290,
      1974,
    ],
    [
      "IV",
      "Iris de Verre",
      "Maison Vellum",
      "Diseñador",
      "Mujer",
      "Floral",
      "Pera, Limón",
      "Iris, Jazmín",
      "Almizcle, Vainilla",
      "Primavera",
      "Diario",
      "Discreta",
      "4–6 h",
      "iris",
      2490,
      1494,
    ],
    [
      "OS",
      "Oud Safran",
      "Dar Al Nur",
      "Árabe",
      "Hombre",
      "Especiado",
      "Azafrán, Canela",
      "Rosa, Cuero",
      "Oud, Ámbar",
      "Invierno",
      "Fiesta",
      "Intensa",
      "8–10 h",
      "oud",
      1890,
      1134,
    ],
  ].flatMap(
    (
      [
        group,
        name,
        brand,
        type,
        gender,
        family,
        top,
        heart,
        base,
        season,
        occasion,
        intensity,
        duration,
        image,
        p,
        c,
      ],
      i,
    ) =>
      [75, 125].map((ml) => ({
        sku: group + "-" + ml,
        group,
        name,
        brand,
        type,
        gender,
        family,
        top,
        heart,
        base,
        season,
        occasion,
        intensity,
        duration,
        image: "/media/" + image + ".webp",
        gallery: "",
        concentration: "Eau de parfum",
        price: ml === 75 ? p : p + 1000,
        cost: ml === 75 ? c : c + 600,
        stock: ml === 75 ? [16, 8, 2][i] : [5, 3, 0][i],
        ml,
        promo: 0,
        status: "Publicado",
        projection: i === 1 ? "Suave" : "Amplia",
        trail: i === 1 ? "Ligera" : "Persistente",
        description: [
          "Un sándalo envolvente con un corazón de iris y una estela de ámbar.",
          "Pera y limón abren un iris suave sobre un fondo de vainilla.",
          "Azafrán y rosa sobre madera de oud y cuero.",
        ][i],
        created: now(),
        low: 3,
      })),
  );
  return {
    products,
    users: [],
    orders: [],
    moves: [],
    suppliers: [],
    expenses: [],
    purchases: [],
    events: [],
    audit: [],
    reviews: [],
    newsletter: [],
    coupons: [
      {
        id: id(),
        code: "NOTA10",
        kind: "Porcentaje",
        value: 10,
        min: 1500,
        limit: 100,
        active: true,
      },
    ],
    cms: {
      headline: "La esencia cambia.\nLa huella\npermanece.",
      sub: "Descubre fragancias extraordinarias para quienes no están hechos para pasar desapercibidos.",
      hero: "/media/hero.webp",
      sections:
        "Curaduría, Novedades, Más vendidos, Para ti, Marcas, Temporada, Ocasiones, Presupuesto, Asistente, Reseñas, Newsletter",
      featured: "SN-75, IV-75, OS-75",
      benefits:
        "Compara por mililitro · Explora por notas · Guarda tu selección",
      seo: "LA TERCER NOTA — Perfumería de autor",
      policies:
        "Consulta las condiciones de envío, autenticidad y devolución antes de comprar. Catálogo de demostración.",
    },
    config: {
      standard: 99,
      express: 199,
      free: 2500,
      points: true,
      demo: true,
    },
    draft: null,
  };
}
export const rate = (p) =>
  p.promo > 0 && p.promo < p.price ? p.promo : p.price;
export const reserved = (d, sku) =>
  d.orders
    .filter((o) => o.status === "Pago pendiente")
    .reduce((a, o) => a + (o.items.find((l) => l.sku === sku)?.qty || 0), 0);
export const available = (d, p) => p.stock - reserved(d, p.sku);
export function move(d, p, delta, reason, actor, lot = "") {
  check(
    available(d, p) + delta >= 0,
    "No hay suficientes unidades libres de " + p.sku,
  );
  p.stock = integer(p.stock + delta);
  p.pendingStock = false;
  d.moves.unshift({
    date: now(),
    sku: p.sku,
    delta,
    stock: p.stock,
    reason,
    actor,
    lot,
  });
}
export function quote(d, b, user) {
  check(
    Array.isArray(b.items) && b.items.length && b.items.length <= 100,
    "Revisa tu bolsa",
  );
  let seen = new Set();
  let items = b.items.map(({ sku, qty }) => {
    let p = d.products.find((p) => p.sku === sku && p.status === "Publicado");
    check(
      p && !seen.has(sku) && integer(qty) > 0 && qty <= available(d, p),
      "Disponibilidad insuficiente para " + str(sku),
    );
    seen.add(sku);
    return {
      sku,
      qty: +qty,
      name: p.name,
      ml: p.ml,
      brand: p.brand,
      image: p.image,
      cost: p.cost,
      price: rate(p),
      type: p.type,
    };
  });
  let subtotal = num(items.reduce((a, l) => a + l.qty * l.price, 0)),
    shipping =
      b.delivery === "Exprés"
        ? d.config.express
        : subtotal >= d.config.free
          ? 0
          : d.config.standard,
    discount = 0;
  let code = str(b.code).toUpperCase(),
    today = day();
  if (code) {
    let c = d.coupons.find((c) => c.code === code && c.active);
    check(
      c &&
        (!c.start || today >= c.start) &&
        (!c.end || today <= c.end) &&
        subtotal >= c.min &&
        (!c.limit ||
          d.orders.filter(
            (o) =>
              o.code === code &&
              !["Cancelado", "Reembolsado"].includes(o.status),
          ).length < c.limit),
      "Cupón no válido para este pedido",
    );
    let eligible = items
      .filter(
        (l) =>
          (!c.brand || l.brand === c.brand) && (!c.type || l.type === c.type),
      )
      .reduce((a, l) => a + l.price * l.qty, 0);
    check(
      eligible &&
        (!c.combo || c.combo.split(",").every((s) => seen.has(s.trim()))),
      "La selección no cumple los requisitos",
    );
    if (c.kind === "Envío gratis") shipping = 0;
    else
      discount = num(
        Math.min(
          eligible,
          c.kind === "Porcentaje" ? (eligible * c.value) / 100 : c.value,
        ),
      );
  }
  const points =
    b.redeem && d.config.points
      ? Math.min(user?.points || 0, Math.floor(subtotal - discount))
      : 0;
  let total = num(subtotal + shipping - discount - points);
  check(total > 0, "El total debe ser positivo");
  return { items, subtotal, discount, points, code, shipping, total };
}
export function transition(d, o, status, actor) {
  check(next[o.status]?.includes(status), "Cambio de estado no permitido");
  let u = d.users.find((u) => u.id === o.user);
  if (status === "Pago confirmado") {
    for (let l of o.items) {
      let p = d.products.find((p) => p.sku === l.sku);
      p.stock -= l.qty;
      check(p.stock >= 0);
      d.moves.unshift({
        sku: l.sku,
        date: now(),
        delta: -l.qty,
        reason: o.id,
        stock: p.stock,
        actor,
      });
    }
    o.paid = now();
  }
  if (status === "Entregado" && u && d.config.points) {
    o.earned = Math.floor(o.total / 100);
    u.points += o.earned;
  }
  if (
    status === "Devuelto" ||
    (status === "Reembolsado" && o.status !== "Devuelto")
  ) {
    for (let l of o.items)
      move(
        d,
        d.products.find((p) => p.sku === l.sku),
        l.qty,
        status + " " + o.id,
        actor,
      );
  }
  if (u && ["Cancelado", "Reembolsado"].includes(status))
    u.points = Math.max(0, u.points + o.points - (o.earned || 0));
  o.status = status;
  o.history.unshift({ date: now(), status, actor });
  if (u) u.messages.unshift(o.id + " · " + status);
}
export function publicOrder(o) {
  let {
    id,
    date,
    status,
    items,
    tracking,
    delivery,
    subtotal,
    total,
    discount,
    points,
    shipping,
    history,
    method,
    returnReason,
  } = o;
  return {
    id,
    date,
    status,
    items: items.map(({ cost, ...l }) => l),
    tracking,
    delivery,
    subtotal,
    total,
    discount,
    points,
    shipping,
    history: (history || []).map(({ date, status }) => ({ date, status })),
    method,
    returnReason,
  };
}
