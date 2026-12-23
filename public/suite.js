const labels = {
  panel: "Resumen ejecutivo",
  productos: "Productos",
  inventario: "Inventario",
  pedidos: "Pedidos",
  clientes: "Clientes",
  proveedores: "Proveedores",
  finanzas: "Finanzas",
  marketing: "Marketing",
  editor: "Editor visual",
  analitica: "Analítica",
  asistente: "Asistente",
  usuarios: "Usuarios y permisos",
  ajustes: "Configuración",
};
let moduleKey,
  days = 30,
  report = [],
  segment = "",
  query = "",
  periodFrom = "",
  periodTo = "";
const sum = (a, f) => a.reduce((s, x) => s + Number(f(x) || 0), 0);
const netOrder = (o) =>
  o.paid && !["Devuelto", "Reembolsado"].includes(o.status);
const groupSum = (a, key, fn) =>
  Object.entries(
    a.reduce((m, x) => {
      let k = key(x);
      m[k] = (m[k] || 0) + fn(x);
      return m;
    }, Object.create(null)),
  ).sort((a, b) => b[1] - a[1]);
const tiles = (items) =>
  '<div class="tiles">' +
  items
    .map(
      ([l, v]) =>
        '<div class="panel"><small>' +
        e(l) +
        "</small><h3>" +
        e(v) +
        "</h3></div>",
    )
    .join("") +
  "</div>";
const table = (cols, rows, raw = false) =>
  `<div class="scroll"><table><thead><tr>${cols.map((x) => "<th>" + e(x) + "</th>").join("")}</tr></thead><tbody>${rows.map((r) => "<tr>" + r.map((x) => "<td>" + (raw ? x : e(x)) + "</td>").join("") + "</tr>").join("")}</tbody></table>${rows.length ? "" : "<p>Sin registros en esta vista.</p>"}</div>`;
const listing = (cols, rows, tools) => {
  report = [cols, ...rows];
  return table(
    tools ? [...cols, "Acciones"] : cols,
    rows.map((r, i) => [...r.map(e), ...(tools ? [tools(i)] : [])]),
    true,
  );
};
const exportsBar = () =>
  `<div class="wrap">${btn("csv", "CSV")}${btn("xlsx", "Excel")}${btn("print", "Imprimir / PDF")}</div>`;
const inputFields = (spec, obj = {}) =>
  Object.entries(spec)
    .map(([k, l]) =>
      field(k, l, obj[k] ?? "", typeof obj[k] === "number" ? "number" : "text"),
    )
    .join("");
const toggleForm = (label, html) =>
  "<details><summary>" + label + "　＋</summary>" + html + "</details>";
const moduleForm = (action, fields, label = "Guardar") =>
  form(action, fields, label, "fields");
const dt = (d) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Mexico_City" }).format(
    new Date(d),
  );
function metrics() {
  let end = Date.parse((periodTo || dt(Date.now())) + "T00:00:00Z") + 86400000,
    start = periodFrom ? Date.parse(periodFrom) : end - days * 86400000;
  let range = (arr, n = 0) =>
    arr.filter((x) => {
      let t = Date.parse(dt(x.date));
      return t >= start - n * (end - start) && t < end - n * (end - start);
    });
  let orders = range(A.orders),
    paid = orders.filter(netOrder),
    prev = range(A.orders, 1).filter(netOrder),
    items = paid.flatMap((o) => o.items),
    income = sum(paid, (o) => o.total),
    cost = sum(items, (l) => l.cost * l.qty),
    expenses = range(A.expenses || []),
    gross = income - cost,
    net = gross - sum(expenses, (x) => x.amount),
    stock = sum(A.products, (p) => p.stock * p.cost);
  let events = range(A.events || []),
    visits = unique(events, "visit"),
    views = events.filter((x) => x.type === "vista"),
    converted = unique(
      paid.filter((o) => visits.includes(o.visit)),
      "visit",
    ).length;
  let abandoned = visits.filter((id) => {
    let last = events.find(
      (x) => x.visit === id && ["bolsa", "vacía", "pedido"].includes(x.type),
    );
    return (
      last?.type === "bolsa" && Date.now() - Date.parse(last.date) > 1800000
    );
  }).length;
  let profits = (k) =>
    groupSum(
      items,
      (x) => x[k],
      (x) => x.qty * (x.price - x.cost),
    );
  return {
    start,
    end,
    orders,
    paid,
    prev,
    items,
    income,
    cost,
    expenses,
    gross,
    net,
    stock,
    events,
    visits,
    views,
    converted,
    abandoned,
    profits,
  };
}
function dashboard(k) {
  let {
    start,
    end,
    orders,
    paid,
    prev,
    items,
    income,
    cost,
    expenses,
    gross,
    net,
    stock,
    events,
    visits,
    views,
    converted,
    abandoned,
    profits,
  } = metrics();
  let filter =
    form(
      "period",
      field(
        "from",
        "Desde",
        new Date(start).toISOString().slice(0, 10),
        "date",
      ) +
        field(
          "to",
          "Hasta",
          new Date(end - 86400000).toISOString().slice(0, 10),
          "date",
        ),
      "Aplicar",
      "inline",
    ) +
    '<div class="wrap">' +
    [1, 7, 30, 90, 365]
      .map((n) => btn("period", n + " días", n, "plain"))
      .join("") +
    "</div>";
  let bars = groupSum(
      paid,
      (o) => dt(o.date),
      (o) => o.total,
    ).sort(([a], [b]) => a.localeCompare(b)),
    max = Math.max(1, ...bars.map((r) => r[1]));
  let chart =
    '<div class="panel"><h3>Ingresos diarios · MXN</h3><div class="chart">' +
    (bars
      .map(
        ([d, n]) =>
          `<button data-do="day" data-v="${d}" title="${d} · ${money(n)}" style="height:${Math.max(4, (n / max) * 100)}%"></button>`,
      )
      .join("") || "Todavía no hay ventas cobradas.") +
    "</div><p>Periodo anterior · " +
    money(sum(prev, (o) => o.total)) +
    "</p></div>";
  if (k === "analitica") {
    let list = A.products.map((p) => {
      let count = views.filter((x) => x.value === p.sku).length,
        units = sum(
          items.filter((x) => x.sku === p.sku),
          (x) => x.qty,
        );
      return [
        p.sku,
        p.name,
        p.family,
        count,
        units,
        count
          ? (
              (100 *
                paid.filter((o) => o.items.some((l) => l.sku === p.sku))
                  .length) /
              count
            ).toFixed(1) + "%"
          : "—",
        money(profits("sku").find((r) => r[0] === p.sku)?.[1]),
      ];
    });
    return (
      filter +
      tiles([
        ["Visitas", visits.length],
        [
          "Conversión",
          visits.length
            ? ((100 * converted) / visits.length).toFixed(1) + "%"
            : "—",
        ],
        ["Bolsas inactivas", abandoned],
        [
          "Sin resultados",
          events.filter((x) => x.type === "sin resultados").length,
        ],
      ]) +
      listing(
        [
          "SKU",
          "Producto",
          "Familia",
          "Vistas",
          "Unidades",
          "Pedidos / vistas",
          "Margen antes de descuentos",
        ],
        list,
      ) +
      exportsBar() +
      table(
        ["Dispositivo", "Visitas medidas", "Conversión", "Pedidos cobrados"],
        unique(events, "device").map((dev) => {
          let ids = unique(
            events.filter((x) => x.device === dev),
            "visit",
          );
          return [
            dev,
            ids.length,
            (
              (unique(
                paid.filter((o) => ids.includes(o.visit)),
                "visit",
              ).length *
                100) /
              ids.length
            ).toFixed(1) + "%",
            paid.filter((o) => o.device === dev).length,
          ];
        }),
      ) +
      table(
        ["Búsquedas y búsquedas vacías", "Frecuencia"],
        groupSum(
          events.filter((x) => ["búsqueda", "sin resultados"].includes(x.type)),
          (x) => x.type + " · " + x.value,
          () => 1,
        ),
      ) +
      table(
        ["Familia", "Unidades"],
        groupSum(
          items,
          (x) => A.products.find((p) => p.sku === x.sku)?.family,
          (x) => x.qty,
        ),
      ) +
      "<p>Solo se registran eventos con consentimiento. Conversión = visitas con compra cobrada / visitas medidas. Inactividad = bolsa sin cierre en 30 min. CAC y atribución requieren inversión y campañas vinculadas.</p>"
    );
  }
  let clients = unique(paid, "buyer"),
    returning = clients.filter((id) =>
      A.orders.some(
        (o) => netOrder(o) && o.buyer === id && Date.parse(dt(o.date)) < start,
      ),
    ).length;
  let recurring = groupSum(
    paid,
    (x) => x.buyer,
    () => 1,
  ).filter((x) => x[1] > 1).length;
  let cards = tiles([
    ["Ingresos", money(income)],
    ["Utilidad bruta", money(gross)],
    ["Neta estimada", money(net)],
    ["Margen bruto", income ? ((100 * gross) / income).toFixed(1) + "%" : "—"],
    ["Ticket promedio", money(income / paid.length || 0)],
    ["Pedidos", orders.length],
    ["Pendientes", orders.filter((x) => x.status === "Pago pendiente").length],
    ["Enviados", orders.filter((x) => x.status === "Enviado").length],
    ["Inventario", money(stock)],
    ["Agotados", A.products.filter((x) => !x.available).length],
    [
      "Stock bajo",
      A.products.filter((x) => x.available && x.available <= x.low).length,
    ],
    ["Bolsas inactivas", abandoned],
    ...(k === "panel"
      ? [
          ["Nuevos en el periodo", clients.length - returning],
          ["Con compras previas", returning],
          ["Con 2+ pedidos", recurring],
          [
            "Conversión medida",
            visits.length
              ? ((converted * 100) / visits.length).toFixed(1) + "%"
              : "—",
          ],
        ]
      : []),
  ]);
  let notes =
    "<p>Importes en MXN, no auditados. Ingresos = pedidos cobrados vigentes por fecha de pedido, con envío y descuentos. Bruta = ingresos menos costo histórico. Margen = bruta / ingresos. Neta estimada = bruta menos gastos registrados. Ticket = ingresos / pedidos cobrados. Inventario = existencias físicas × costo.</p>";
  if (k === "finanzas")
    return (
      filter +
      cards +
      moduleForm(
        "expense",
        pick("kind", "Tipo", [
          "Operación",
          "Envío",
          "Comisión",
          "Impuesto",
          "Publicidad",
        ]) +
          field("amount", "Importe", 0, "number", true) +
          field("detail", "Concepto"),
        "Registrar gasto",
      ) +
      listing(
        ["Concepto", "MXN"],
        [
          ["Ingresos", income],
          ["Mercancía", cost],
          ["Descuentos aplicados", sum(paid, (o) => o.discount + o.points)],
          [
            "Devueltos / reembolsados",
            sum(
              orders.filter((o) =>
                ["Devuelto", "Reembolsado"].includes(o.status),
              ),
              (o) => o.total,
            ),
          ],
          ["Bruta", gross],
          ...expenses.map((x) => [
            date(x.date) + " · " + x.kind + " · " + x.detail,
            x.amount,
          ]),
          ["Neta estimada", net],
        ],
      ) +
      exportsBar() +
      chart +
      table(
        ["Marca", "Margen antes de descuentos"],
        profits("brand").map(([k, v]) => [k, money(v)]),
      ) +
      table(
        ["SKU", "Margen antes de descuentos"],
        profits("sku").map(([k, v]) => [k, money(v)]),
      ) +
      notes
    );
  return (
    filter +
    cards +
    chart +
    table(
      ["Marca", "Margen de mercancía antes de descuentos"],
      profits("brand").map(([a, b]) => [a, money(b)]),
    ) +
    table(
      ["Más vendidos", "Unidades"],
      groupSum(
        items,
        (x) => x.name,
        (x) => x.qty,
      ),
    ) +
    notes
  );
}
const pFields = {
  sku: "SKU único",
  group: "Grupo de variantes",
  name: "Nombre",
  brand: "Marca",
  barcode: "Código de barras",
  type: "Perfumería",
  gender: "Género",
  family: "Familia",
  top: "Salida",
  heart: "Corazón",
  base: "Fondo",
  season: "Temporada",
  occasion: "Ocasión",
  concentration: "Concentración",
  intensity: "Intensidad",
  duration: "Duración",
  projection: "Proyección",
  trail: "Estela",
  ml: "Mililitros",
  price: "Venta",
  promo: "Promoción (0 sin oferta)",
  cost: "Costo",
  supplier: "Proveedor",
  stock: "Stock físico",
  low: "Umbral bajo",
  lot: "Lote",
  seo: "Título SEO",
  image: "Imagen",
  gallery: "Galería separada por comas",
};
const uploadField = (target = "image") =>
  `<label>Cargar fotografía<input type="file" accept="image/webp,image/png,image/jpeg" data-upload="${target}"></label>`;
function editProduct(p) {
  modal(
    "<h2>Ficha de producto</h2>" +
      moduleForm(
        "product",
        inputFields(pFields, p) +
          uploadField() +
          uploadField("gallery") +
          field("description", "Descripción", p.description, "textarea") +
          pick(
            "status",
            "Estado",
            ["Borrador", "Publicado", "Archivado"],
            p.status,
          ),
        "Guardar producto",
      ),
    true,
  );
}
function productsView() {
  let a = A.products.filter((x) =>
    norm(x.name + x.brand + x.sku).includes(norm(query)),
  );
  let cols = [...Object.keys(pFields), "description", "status"];
  let view =
    btn("new", "Nuevo producto ＋", "", "gold") +
    form(
      "query",
      field("query", "Buscar por nombre, marca o SKU", query),
      "Buscar",
      "inline",
    ) +
    listing(
      ["SKU", "Nombre", "Marca", "ml", "Disponible", "Venta", "Estado"],
      a.map((p) => [
        p.sku,
        p.name,
        p.brand,
        p.ml,
        p.available,
        money(price(p)),
        p.status,
      ]),
      (i) =>
        btn("edit", "Editar", a[i].sku) +
        btn("duplicate", "Duplicar", a[i].sku, "plain"),
    );
  report = [cols, ...A.products.map((p) => cols.map((k) => p[k] ?? ""))];
  return (
    view +
    exportsBar() +
    toggleForm(
      "Importar catálogo",
      form(
        "import",
        '<p>Usa el archivo exportado como plantilla. Las filas con el mismo SKU actualizan el producto.</p><input required name="file" type="file" accept=".csv,.xlsx">',
        "Importar",
      ),
    ) +
    toggleForm(
      "Ajustar precios por marca",
      moduleForm(
        "bulk",
        pick("brand", "Marca", unique(P.concat(A.products), "brand")) +
          field("percent", "Cambio porcentual de −90 a 90", 0, "number"),
      ),
    )
  );
}
function inventory() {
  return (
    moduleForm(
      "move",
      pick(
        "sku",
        "SKU",
        A.products.map((x) => x.sku),
      ) +
        field("delta", "Unidades (+ o −)", 1, "number", true) +
        pick("reason", "Motivo", [
          "Entrada",
          "Salida",
          "Ajuste",
          "Dañado",
          "Devolución",
        ]) +
        field("lot", "Lote"),
      "Registrar movimiento",
    ) +
    listing(
      [
        "SKU",
        "Físico",
        "Reservado",
        "Disponible",
        "Reponer hasta 2× mínimo",
        "Valor",
        "Vendidas",
      ],
      A.products.map((p) => [
        p.sku,
        p.stock,
        p.stock - p.available,
        p.available,
        p.available <= p.low ? 2 * p.low - p.available : "—",
        money(p.stock * p.cost),
        p.sold,
      ]),
    ) +
    exportsBar() +
    "<h3>Movimientos</h3>" +
    table(
      ["Fecha", "SKU", "Cantidad", "Saldo", "Motivo", "Lote", "Responsable"],
      A.moves.map((x) => [
        date(x.date),
        x.sku,
        x.delta,
        x.stock,
        x.reason,
        x.lot,
        x.actor,
      ]),
    )
  );
}
function orderDetail(o) {
  modal(
    heading("Pedido / " + o.status, o.id) +
      `<p>${e([o.name, o.email, o.phone, o.address, o.delivery, o.method, o.invoice].join(" · "))}</p>` +
      table(
        ["SKU", "Producto", "Cantidad", "Precio"],
        o.items.map((l) => [l.sku, l.name, l.qty, money(l.price)]),
      ) +
      summary(o) +
      (o.returnReason
        ? "<p>Solicitud de devolución · " + e(o.returnReason) + "</p>"
        : "") +
      moduleForm(
        "order",
        hidden("id", o.id) +
          pick("status", "Estado", [o.status, ...(A.next[o.status] || [])]) +
          inputFields(
            {
              carrier: "Paquetería",
              tracking: "Número de guía",
              label: "Referencia de etiqueta",
            },
            o,
          ) +
          field("notes", "Notas internas", o.notes, "textarea"),
        "Actualizar pedido",
      ) +
      btn("print", "Imprimir preparación") +
      btn("label", "Etiqueta interna", o.id) +
      table(
        ["Fecha", "Estado", "Autor"],
        o.history.map((x) => [date(x.date), x.status, x.actor]),
      ),
    true,
  );
}
function crm() {
  let data = A.clients
    .map((x) => {
      let a = A.orders.filter((o) => o.user === x.id && netOrder(o)),
        total = sum(a, (o) => o.total);
      return {
        x,
        a,
        total,
        tags: [
          a.length > 1 ? "Recurrentes" : "Nuevos",
          total >= 10000 ? "VIP" : "",
          total >= 5000 ? "Alto valor" : "",
          Date.now() - Date.parse(a[0]?.date || x.created) > 90 * 86400000
            ? "Inactivos"
            : "",
        ],
      };
    })
    .filter((z) => !segment || z.tags.includes(segment));
  return (
    form(
      "segment",
      pick(
        "segment",
        "Segmento",
        ["", "Nuevos", "Recurrentes", "VIP", "Alto valor", "Inactivos"],
        segment,
      ),
      "Ver",
      "inline",
    ) +
    listing(
      [
        "Cliente",
        "Correo",
        "Pedidos",
        "Gasto",
        "Ticket",
        "Última compra",
        "Puntos",
      ],
      data.map(({ x, a, total }) => [
        x.name,
        x.email,
        a.length,
        money(total),
        money(total / a.length || 0),
        date(a[0]?.date),
        x.points,
      ]),
      (i) => btn("client", "Perfil", data[i].x.id),
    ) +
    "<p>VIP desde $10,000 · Alto valor desde $5,000 · Inactivos tras 90 días.</p>"
  );
}
function suppliers() {
  let items = A.orders.filter(netOrder).flatMap((o) => o.items);
  return (
    table(
      ["Proveedor actual", "Margen de mercancía antes de descuentos"],
      groupSum(
        items,
        (l) =>
          A.products.find((p) => p.sku === l.sku)?.supplier || "Sin proveedor",
        (l) => (l.price - l.cost) * l.qty,
      ).map(([s, v]) => [s, money(v)]),
    ) +
    toggleForm(
      "Registrar proveedor",
      moduleForm(
        "supplier",
        inputFields({
          name: "Nombre",
          contact: "Contacto",
          phone: "Teléfono",
          email: "Correo",
          terms: "Condiciones comerciales",
          days: "Días de entrega",
          provenance: "Referencia de procedencia",
        }),
      ),
    ) +
    table(
      [
        "Nombre",
        "Contacto",
        "Teléfono",
        "Correo",
        "Plazo",
        "Condiciones",
        "Procedencia",
      ],
      A.suppliers.map((x) => [
        x.name,
        x.contact,
        x.phone,
        x.email,
        x.days,
        x.terms,
        x.provenance,
      ]),
    ) +
    toggleForm(
      "Orden de compra",
      moduleForm(
        "purchase",
        pick(
          "supplier",
          "Proveedor",
          A.suppliers.map((x) => x.name),
        ) +
          pick(
            "sku",
            "SKU",
            A.products.map((x) => x.sku),
          ) +
          inputFields({
            qty: "Unidades",
            amount: "Total",
            lot: "Lote",
            due: "Pago pendiente y vencimiento",
          }),
      ),
    ) +
    listing(
      ["Fecha", "Proveedor", "SKU", "Unidades", "Costo", "Vencimiento"],
      A.purchases.map((x) => [
        date(x.date),
        x.supplier,
        x.sku,
        x.qty,
        money(x.amount),
        x.due,
      ]),
      (i) =>
        A.purchases[i].received
          ? "Recibida"
          : btn("receive", "Recibir", A.purchases[i].id),
    )
  );
}

function marketing() {
  return (
    toggleForm(
      "Campañas por correo",
      form(
        "campaign",
        pick("kind", "Audiencia", ["Newsletter", "Recuperación"]) +
          field("subject", "Asunto", "", "text", true) +
          field("message", "Mensaje", "", "textarea", true) +
          "<p>" +
          A.confirmed +
          " suscripciones confirmadas. Recuperación exige además recordatorios autorizados e inactividad de 30 minutos.</p>",
        S.mail ? "Revisar envío" : "SMTP sin conectar",
      ) +
        table(
          ["Fecha", "Asunto", "Tipo", "Enviados", "Fallos"],
          A.campaigns.map((x) => [
            date(x.date),
            x.subject,
            x.kind,
            x.sent,
            x.failed,
          ]),
        ),
    ) +
    toggleForm(
      "Crear promoción",
      moduleForm(
        "coupon",
        field("code", "Código", "", "text", true) +
          pick("kind", "Beneficio", [
            "Porcentaje",
            "Importe fijo",
            "Envío gratis",
          ]) +
          inputFields({
            value: "Valor",
            min: "Subtotal mínimo",
            limit: "Límite de usos (0 libre)",
            brand: "Marca opcional",
            type: "Categoría opcional",
            combo: "Combo de SKU separados por comas",
            campaign: "Campaña",
          }) +
          field("start", "Inicio", "", "date") +
          field("end", "Fin", "", "date"),
      ),
    ) +
    listing(
      ["Cupón", "Campaña", "Beneficio", "Inicio", "Fin", "Pedidos cobrados"],
      A.coupons.map((c) => [
        c.code,
        c.campaign,
        c.kind + " " + c.value,
        c.start,
        c.end,
        A.orders.filter((o) => o.code === c.code && netOrder(o)).length,
      ]),
      (i) =>
        btn(
          "toggle",
          A.coupons[i].active ? "Pausar" : "Activar",
          A.coupons[i].id,
        ),
    ) +
    "<h3>Newsletter · " +
    A.newsletter.length +
    " suscripciones</h3>" +
    table(
      ["Correo consentido"],
      A.newsletter.map((x) => [x]),
    )
  );
}
function editor() {
  let c = A.draft || C;
  return form(
    "cms",
    inputFields(
      {
        hero: "Imagen principal",
        banner: "Aviso",
        seo: "Título SEO",
        phone: "WhatsApp con código de país",
        email: "Contacto",
        instagram: "Instagram",
        featured: "SKU destacados separados por comas",
      },
      c,
    ) +
      uploadField("hero") +
      Object.entries({
        headline: "Título",
        sub: "Subtítulo",
        sections: "Orden de secciones, separadas por comas",
        benefits: "Beneficios",
        policies: "Políticas",
        faq: "Preguntas frecuentes",
        blog: "Blog",
      })
        .map(([k, v]) => field(k, v, c[k], "textarea"))
        .join("") +
      btn("preview", "Vista escritorio") +
      btn("mobile", "Vista móvil") +
      '<button value="draft">Guardar borrador</button><button value="publish" class="gold">Publicar</button>',
    "",
    "fields",
  );
}
function assistant() {
  let { income, stock, gross, items, profits, prev } = metrics(),
    q = norm(query),
    a = A.products,
    low = a.filter((p) => p.available <= p.low),
    idle = a.filter((p) => !items.some((l) => l.sku === p.sku)),
    growth = profits("brand")
      .map(([k, n]) => [
        k,
        n -
          sum(
            prev.flatMap((o) => o.items).filter((x) => x.brand === k),
            (l) => l.qty * (l.price - l.cost),
          ),
      ])
      .sort((x, y) => y[1] - x[1]);
  let msg = /reabas|repon|agot/.test(q)
    ? "Reponer al llegar al mínimo · " +
      (low
        .map(
          (p) =>
            p.sku + " (" + p.available + " disponibles, mínimo " + p.low + ")",
        )
        .join(", ") || "Ningún SKU bajo el mínimo")
    : /promoc|sin vender|rotaci/.test(q)
      ? "Revisar antes de ofrecer descuentos · Sin venta en el periodo: " +
        (idle.map((p) => p.sku).join(", ") || "ninguno")
      : /marca|crec/.test(q)
        ? "Cambio del margen de mercancía frente al periodo anterior · " +
          growth.map(([k, n]) => k + " " + money(n)).join(", ")
        : /inventario|invert/.test(q)
          ? "Existencias físicas × costo · " + money(stock)
          : /vend|ingres|margen/.test(q)
            ? "Cobros vigentes · " +
              money(income) +
              " / Margen bruto · " +
              (income
                ? ((gross * 100) / income).toFixed(1) + "%"
                : "sin ventas")
            : "Prioridad por margen antes de descuentos · " +
              (profits("sku")
                .map(([k, v]) => k + " " + money(v))
                .join(", ") || "sin ventas");
  return (
    (S.localAI
      ? form(
          "insight",
          field("question", "Consulta al modelo local · últimos 30 días"),
          "Analizar",
        )
      : "") +
    "<p>Consulta local de solo lectura · Reglas sobre el periodo seleccionado. No ejecuta operaciones.</p>" +
    form(
      "query",
      field(
        "query",
        "Pregunta sobre ventas, margen, marcas, promociones o inventario",
        query,
      ),
      "Consultar",
    ) +
    '<div class="panel"><h3>' +
    e(msg) +
    "</h3></div>" +
    table(
      [
        "SKU",
        "Disponible",
        "Mínimo",
        "Ventas del periodo (uds.)",
        "Costo unitario",
      ],
      a.map((p) => [
        p.sku,
        p.available,
        p.low,
        sum(
          items.filter((x) => x.sku === p.sku),
          (x) => x.qty,
        ),
        money(p.cost),
      ]),
    )
  );
}
function users() {
  return (
    table(
      ["Cuenta", "Correo", "Rol", "2FA", "Acceso"],
      A.users.map((u) => [
        e(u.name),
        e(u.email),
        e(u.role || "Cliente"),
        u.twoFactor ? "Activo" : "Inactivo",
        u.role === "Propietario"
          ? "Propietario"
          : btn("role", u.blocked ? "Bloqueado" : "Editar acceso", u.id),
      ]),
      true,
    ) +
    toggleForm(
      "Permisos por rol",
      table(
        ["Rol", "Módulos"],
        Object.entries(A.permissions).map(([k, v]) => [k, v.join(", ")]),
      ),
    ) +
    "<h3>Historial de actividad</h3>" +
    table(
      ["Fecha", "Usuario", "Acción", "Referencia", "Valor"],
      A.audit
        .slice(0, 200)
        .map((x) => [
          new Date(x.date).toLocaleString(),
          x.actor,
          x.action,
          x.ref,
          x.status,
        ]),
    )
  );
}
function adminPage() {
  let k = (moduleKey = A.modules.includes(arg) ? arg : A.modules[0]);
  let views = {
    panel: () => dashboard(k),
    productos: productsView,
    inventario: inventory,
    pedidos: () =>
      listing(
        [
          "Pedido",
          "Fecha",
          "Cliente",
          "Importe",
          "Método",
          "Estado",
          "Devolución",
        ],
        A.orders.map((o) => [
          o.id,
          date(o.date),
          o.name,
          money(o.total),
          o.method,
          o.status,
          o.returnReason,
        ]),
        (i) => btn("order", "Ver", A.orders[i].id),
      ) + exportsBar(),
    clientes: crm,
    proveedores: suppliers,
    finanzas: () => dashboard(k),
    marketing,
    editor,
    analitica: () => dashboard(k),
    asistente: assistant,
    usuarios: users,
    ajustes: () =>
      moduleForm(
        "config",
        inputFields(
          {
            standard: "Envío estándar",
            express: "Envío exprés",
            free: "Envío estándar gratis desde",
          },
          S.config,
        ) +
          tick(
            "points",
            "Fidelidad · 1 punto por $100 entregados, valor $1",
            S.config.points,
          ) +
          tick("demo", "Mostrar aviso de demostración", S.config.demo),
      ) +
      table(
        ["Servicio", "Estado"],
        [
          [
            "Stripe",
            S.stripe ? "Configurado, requiere verificación" : "Sin conectar",
          ],
          ["Correo", S.mail ? "Configurado" : "Sin conectar"],
          ...["PayPal", "Mercado Pago"].map((v) => [
            v,
            S.external.includes(v)
              ? "Configurado, requiere pruebas"
              : "Sin conectar",
          ]),
          ["Paquetería", "Registro manual"],
        ],
      ),
  };
  return `<div class="suite"><aside>${brand}<small>BUSINESS SUITE</small><nav>${A.modules.map((v, i) => link("admin/" + v, String(i + 1).padStart(2, "0") + "　" + labels[v], k === v ? "active" : "")).join("")}</nav>${btn("light", "Cambiar tema", "", "plain")}</aside><main id="contenido"><div class="row"><small>${S.config.demo ? "DEMOSTRACIÓN · " : ""}${e(U.role)}</small>${link("cuenta", e(U.name) + " / Cuenta")}${link("inicio", "Ver tienda ↗")}</div><h1>${labels[k]}</h1>${views[k]()}</main></div>`;
}
async function adminPost(b) {
  if (
    [
      "publish",
      "role",
      "order",
      "bulk",
      "move",
      "receive",
      "import",
      "config",
      "product",
      "expense",
      "purchase",
    ].includes(b.action) &&
    !confirm("¿Confirmas guardar estos cambios en la tienda?")
  )
    return;
  await api("admin", b);
  drawer.close();
  await render(false);
  toast("Guardado");
}
async function adminClick(a, v) {
  let p = A.products?.find((p) => p.sku === v);
  switch (a) {
    case "light":
      save("light", !read("light", false));
      document.body.classList.toggle("light");
      break;
    case "new":
      editProduct({ stock: 0, promo: 0, low: 3 });
      break;
    case "edit":
      editProduct(p);
      break;
    case "duplicate":
      editProduct({ ...p, sku: "", stock: 0, status: "Borrador" });
      break;
    case "label": {
      let o = A.orders.find((o) => o.id === v);
      modal(
        "<small>Etiqueta interna · No acredita franqueo</small><h2>LA TERCER NOTA</h2><h3>" +
          e(o.id) +
          "</h3><p>" +
          e(o.name) +
          "</p><h3>" +
          e(o.address) +
          "</h3><p>" +
          e(o.phone) +
          "</p><p>" +
          e(
            [o.carrier, o.delivery, o.tracking, o.label]
              .filter(Boolean)
              .join(" · "),
          ) +
          "</p>" +
          btn("print", "Imprimir / PDF"),
      );
      break;
    }
    case "order":
      orderDetail(A.orders.find((x) => x.id === v));
      break;
    case "client": {
      let x = A.clients.find((c) => c.id === v);
      modal(
        "<h2>" +
          e(x.name) +
          "</h2><p>" +
          e([x.phone, x.prefs, ...x.favorites].join(" · ")) +
          "</p>" +
          table(
            ["Pedido", "Fecha", "Estado", "Total"],
            A.orders
              .filter((o) => o.user === v)
              .map((o) => [o.id, date(o.date), o.status, money(o.total)]),
          ) +
          form(
            "client",
            hidden("id", v) +
              field("notes", "Notas internas", x.notes, "textarea"),
            "Guardar",
          ),
      );
      break;
    }
    case "role": {
      let x = A.users.find((c) => c.id === v);
      modal(
        "<h3>" +
          e(x.email) +
          "</h3>" +
          form(
            "role",
            hidden("id", v) +
              pick(
                "role",
                "Rol vacío = cliente",
                ["", ...A.roles.filter((r) => r !== "Propietario")],
                x.role,
              ) +
              tick("blocked", "Bloquear cuenta", x.blocked),
            "Actualizar y cerrar sesiones",
          ),
      );
      break;
    }
    case "period":
    case "day":
      if (a === "period") {
        days = +v;
        periodFrom = periodTo = "";
      } else periodFrom = periodTo = v;
      await render(false);
      break;
    case "toggle":
    case "receive":
      await adminPost({ action: a, id: v });
      break;
    case "preview":
    case "mobile": {
      let old = C;
      C = Object.fromEntries(new FormData($("[data-form=cms]")));
      try {
        modal(
          '<div class="landing preview ' + a + '">' + home() + "</div>",
          true,
        );
      } finally {
        C = old;
      }
      break;
    }
    case "print":
      window.print();
      break;
    case "csv":
    case "xlsx": {
      let blob =
        a === "xlsx"
          ? await api("excel", { rows: report })
          : new Blob(
              [
                "\ufeff" +
                  report
                    .map((r) =>
                      r
                        .map((x) => {
                          let t = String(x ?? "");
                          if (/^[=+@-]/.test(t) && isNaN(t)) t = "'" + t;
                          return '"' + t.replaceAll('"', '""') + '"';
                        })
                        .join(","),
                    )
                    .join("\r\n"),
              ],
              { type: "text/csv" },
            );
      let node = document.createElement("a");
      node.href = URL.createObjectURL(blob);
      node.download = moduleKey + "." + a;
      node.click();
      setTimeout(() => URL.revokeObjectURL(node.href), 10000);
      break;
    }
  }
}
async function adminSubmit(a, b, f, submit) {
  if (a === "insight") {
    let r = await api("insight", b);
    modal(
      '<h2>Análisis local</h2><p class="multiline">' +
        e(r.answer) +
        "</p>" +
        table(Object.keys(r.data[0] || {}), r.data.map(Object.values)),
      true,
    );
    return;
  }
  if (a === "campaign") {
    if (!S.mail) throw Error("SMTP sin conectar");
    if (
      confirm(
        "Enviar ahora «" +
          b.subject +
          "» al segmento " +
          b.kind +
          " de suscriptores confirmados. ¿Autorizas este envío?",
      )
    ) {
      let r = await api("campaign", { ...b, confirmed: true });
      await render(false);
      toast(r.sent + " enviados · " + r.failed + " fallos");
    }
    return;
  }
  if (a === "period") {
    if (!b.from || !b.to || b.from > b.to) throw Error("Revisa el periodo");
    periodFrom = b.from;
    periodTo = b.to;
    return render(false);
  }
  if (a === "query" || a === "segment") {
    if (a === "query") query = b.query;
    else segment = b.segment;
    return render(false);
  }
  if (a === "import") {
    if (confirm("¿Aplicar todas las filas del archivo?")) {
      await api("import", new FormData(f));
      await render(false);
      toast("Catálogo actualizado");
    }
    return;
  }
  await adminPost({ ...b, action: a === "cms" ? submit.value : a });
}
document.addEventListener("change", async (ev) => {
  let el = ev.target,
    k = el.dataset.upload;
  if (!k || !el.files[0]) return;
  let data = new FormData();
  data.append("file", el.files[0]);
  try {
    let r = await api("upload", data),
      input = el.form.elements[k];
    input.value =
      k === "gallery" && input.value ? input.value + "," + r.file : r.file;
    toast("Imagen cargada");
  } catch (err) {
    toast(err.message);
  }
});
