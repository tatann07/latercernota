import {
  check,
  roles,
  next,
  now,
  str,
  integer,
  num,
  move,
  available,
  transition,
  id,
  rate,
} from "./model.js";
export function permissions(u) {
  return roles[u?.role] || [];
}
export function allow(u, m) {
  check(permissions(u).includes(m), "Acceso restringido", 403);
}
const fields = (b, list) =>
  Object.fromEntries(list.split(" ").map((k) => [k, str(b[k], 5000)]));
const safeUser = ({
  id,
  name,
  email,
  phone,
  role,
  blocked,
  otp,
  created,
  points,
  favorites,
  prefs,
  notes,
  consent,
}) => ({
  id,
  name,
  email,
  phone,
  role,
  blocked,
  twoFactor: !!otp,
  created,
  points,
  favorites: consent ? favorites : [],
  prefs: consent ? prefs : "",
  notes,
  consent,
});
export function suite(d, u) {
  const modules = permissions(u),
    has = (...keys) => keys.some((k) => modules.includes(k));
  check(modules.length, "Acceso restringido", 403);
  let a = { modules, next };
  if (
    has(
      "productos",
      "inventario",
      "finanzas",
      "panel",
      "analitica",
      "asistente",
      "proveedores",
    )
  )
    a.products = d.products.map((p) => ({
      ...p,
      available: available(d, p),
      sold: d.orders
        .filter(
          (o) => o.paid && !["Devuelto", "Reembolsado"].includes(o.status),
        )
        .reduce(
          (n, o) => n + (o.items.find((l) => l.sku === p.sku)?.qty || 0),
          0,
        ),
    }));
  if (has("inventario")) a.moves = d.moves;
  if (has("asistente") && !has("finanzas")) a.expenses = d.expenses;
  if (has("clientes")) a.clients = d.users.filter((x) => !x.role).map(safeUser);
  if (has("usuarios"))
    Object.assign(a, {
      users: d.users.map(safeUser),
      audit: d.audit,
      roles: Object.keys(roles),
      permissions: roles,
    });
  if (
    has(
      "pedidos",
      "clientes",
      "finanzas",
      "panel",
      "marketing",
      "asistente",
      "analitica",
      "proveedores",
    )
  )
    a.orders = d.orders.map((o) => {
      let {
        id,
        date,
        paid,
        status,
        total,
        items,
        shipping,
        code,
        discount,
        points,
        device,
      } = o;
      let v = {
        id,
        date,
        paid,
        status,
        total,
        items,
        shipping,
        code,
        discount,
        points,
        device,
      };
      if (has("panel", "analitica")) {
        v.visit = o.visit;
        v.buyer = o.user || d.orders.find((x) => x.email === o.email)?.id;
      }
      if (has("pedidos")) {
        let { token, checkout, request, intent, ...copy } = o;
        v = { ...v, ...copy };
      }
      if (has("clientes")) Object.assign(v, { email: o.email, user: o.user });
      if (!has("finanzas", "panel", "asistente", "proveedores"))
        v.items = items.map(({ cost, ...l }) => l);
      return v;
    });
  if (has("proveedores"))
    Object.assign(a, { suppliers: d.suppliers, purchases: d.purchases });
  if (has("finanzas", "asistente", "panel")) a.expenses = d.expenses;
  if (has("marketing"))
    Object.assign(a, {
      coupons: d.coupons,
      newsletter: d.newsletter,
      campaigns: d.campaigns || [],
      confirmed: (d.subscribers || []).filter((x) => x.active).length,
    });
  if (has("editor")) a.draft = d.draft;
  if (has("analitica", "panel", "asistente")) a.events = d.events;
  return a;
}
function product(d, b, actor) {
  let sku = str(b.sku).toUpperCase();
  check(/^[A-Z0-9_-]{1,40}$/.test(sku), "SKU no válido");
  let p = d.products.find((x) => x.sku === sku);
  if (b.intent === "new") check(!p, "El SKU ya existe. Usa otro código.");
  if (b.intent === "edit")
    check(
      p && p.stock === Number(b.initialStock),
      "El inventario cambió. Vuelve a abrir la ficha.",
    );
  let v = fields(
    b,
    "name brand type gender family top heart base season occasion intensity duration image gallery concentration description group projection trail status barcode supplier seo lot",
  );
  check(
    v.name &&
      v.brand &&
      v.group &&
      v.image &&
      ["Publicado", "Borrador", "Archivado"].includes(v.status),
    "Faltan datos del producto",
  );
  check(
    [v.image, ...v.gallery.split(",").filter(Boolean)].every((x) =>
      /^\/(media|uploads)\/[\w.-]+$/.test(x.trim()),
    ),
    "Usa imágenes de la biblioteca",
  );
  for (let k of ["price", "cost", "promo", "ml", "low"]) v[k] = num(b[k] || 0);
  check(
    v.price > 0 && v.ml > 0 && v.promo < v.price,
    "Revisa los precios y el tamaño",
  );
  if (!p) {
    p = { sku, stock: 0, created: now() };
    d.products.unshift(p);
  }
  Object.assign(p, v);
  if (b.intent) {
    check(b.stock !== "" || !p.stock, "Para retirar existencias, escribe 0.");
    p.pendingStock = b.stock === "";
  }
  if (b.stock !== undefined && b.stock !== "") {
    let n = integer(b.stock) - p.stock;
    if (n) move(d, p, n, "Alta o edición", actor, v.lot);
  }
}
export function alerts(d) {
  for (let u of d.users)
    for (let a of u.alerts || []) {
      let p = d.products.find(
        (x) => x.sku === a.sku && x.status === "Publicado",
      );
      if (!p) continue;
      let stock = available(d, p) > 0,
        price = rate(p);
      if ((!a.stock && stock) || price < a.price)
        u.messages.unshift(
          p.name +
            " " +
            p.ml +
            " ml · " +
            (stock ? "Disponible" : "Agotado") +
            " · $" +
            price +
            " MXN",
        );
      Object.assign(a, { stock, price });
    }
}
export function mutate(d, u, b) {
  const { action } = b,
    actor = u.email;
  const gate = (m) => allow(u, m);
  function add(key, o) {
    d[key].unshift({ id: id(), date: now(), ...o });
  }
  switch (action) {
    case "visibility": {
      gate("productos");
      const item = d.products.find((x) => x.sku === b.sku);
      check(
        item && ["Publicado", "Archivado"].includes(b.status),
        "Producto no válido",
      );
      item.status = b.status;
      break;
    }
    case "product":
    case "import":
      gate("productos");
      for (let v of action === "product" ? [b] : b.rows) product(d, v, actor);
      break;
    case "bulk":
      gate("productos");
      check(b.brand && Math.abs(+b.percent) <= 90);
      for (let p of d.products.filter((p) => p.brand === b.brand)) {
        p.price = num(p.price * (1 + b.percent / 100));
        check(
          p.price > p.promo,
          "El precio resultante es menor al promocional",
        );
      }
      break;
    case "move": {
      gate("inventario");
      let p = d.products.find((p) => p.sku === b.sku);
      check(p && str(b.reason) && Number.isSafeInteger(+b.delta) && +b.delta);
      move(d, p, +b.delta, str(b.reason), actor, str(b.lot));
      break;
    }
    case "order": {
      gate("pedidos");
      let o = d.orders.find((o) => o.id === b.id);
      check(o);
      if (b.status !== o.status) {
        check(u.role !== "Atención", "Solo ventas puede cambiar el estado");
        if (o.method !== "Reserva")
          check(
            !["Pago confirmado", "Cancelado", "Reembolsado"].includes(b.status),
            "El proveedor debe confirmar esta operación",
          );
        transition(d, o, b.status, actor);
      }
      Object.assign(o, fields(b, "tracking carrier notes label"));
      break;
    }
    case "client":
      gate("clientes");
      {
        let x = d.users.find((x) => x.id === b.id && !x.role);
        check(x);
        x.notes = str(b.notes, 2000);
        break;
      }
    case "supplier":
      gate("proveedores");
      add(
        "suppliers",
        fields(b, "name contact email phone terms days provenance"),
      );
      break;
    case "purchase": {
      gate("proveedores");
      let p = d.products.find((x) => x.sku === b.sku);
      check(p && integer(b.qty) > 0);
      add("purchases", {
        ...fields(b, "supplier sku due lot"),
        qty: +b.qty,
        amount: num(b.amount),
        received: false,
      });
      break;
    }
    case "receive": {
      gate("proveedores");
      let line = d.purchases.find((x) => x.id === b.id);
      check(line && !line.received);
      move(
        d,
        d.products.find((x) => x.sku === line.sku),
        line.qty,
        "Compra " + line.supplier,
        actor,
        line.lot,
      );
      line.received = true;
      break;
    }
    case "expense":
      gate("finanzas");
      add("expenses", { ...fields(b, "kind detail"), amount: num(b.amount) });
      break;
    case "coupon": {
      gate("marketing");
      let code = str(b.code).toUpperCase();
      check(code && !d.coupons.some((x) => x.code === code), "Código repetido");
      add("coupons", {
        ...fields(b, "kind start end brand type combo campaign"),
        code,
        min: num(b.min),
        value: num(b.value, b.kind === "Porcentaje" ? 100 : 100000),
        limit: integer(b.limit),
        active: true,
      });
      break;
    }
    case "toggle": {
      gate("marketing");
      let c = d.coupons.find((x) => x.id === b.id);
      check(c);
      c.active = !c.active;
      break;
    }
    case "draft":
    case "publish":
      gate("editor");
      d.draft = fields(
        b,
        "headline hero sub sections featured benefits seo policies phone email instagram faq blog banner",
      );
      check(
        /^\/(media|uploads)\/[\w.-]+$/.test(d.draft.hero) && d.draft.headline,
      );
      if (action === "publish") d.cms = { ...d.draft };
      break;
    case "config":
      gate("ajustes");
      d.config = {
        standard: num(b.standard),
        express: num(b.express),
        free: num(b.free),
        points: !!b.points,
        demo: !!b.demo,
      };
      break;
    case "role": {
      gate("usuarios");
      let x = d.users.find((x) => x.id === b.id);
      check(
        x &&
          x !== u &&
          x.role !== "Propietario" &&
          (!b.role || Object.hasOwn(roles, b.role)) &&
          b.role !== "Propietario",
      );
      x.role = b.role;
      x.blocked = !!b.blocked;
      x.sessions = [];
      break;
    }
    default:
      check(false, "Operación desconocida");
  }
  alerts(d);
  d.audit.unshift({
    date: now(),
    actor,
    action,
    ref: str(b.id || b.sku || b.code || b.name || b.brand),
    status: str(b.status || b.role || b.delta),
  });
}
