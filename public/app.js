"use strict";
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)],
  app = $("#app"),
  drawer = $("#drawer");
const e = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (v) =>
  Number(v || 0).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
const date = (v) =>
  v
    ? new Date(v).toLocaleDateString("es-MX", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
const uid = () => crypto.randomUUID().replaceAll("-", "");
const read = (k, f) => JSON.parse(localStorage.getItem(k) || "null") ?? f,
  save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const icon = (k) => `<img class="icon" src="/icons/${k}.svg" alt="">`;
const link = (url, label, cls = "") =>
  `<a href="#${e(url)}" class="${cls}">${label}</a>`;
const btn = (act, label, v = "", cls = "") =>
  `<button type="button" data-do="${act}" data-v="${e(v)}" class="${cls}">${label}</button>`;
const field = (k, l, v = "", type = "text", req = false) =>
  `<label>${e(l)}${type === "textarea" ? `<textarea name="${k}" ${req ? "required" : ""}>${e(v)}</textarea>` : `<input name="${k}" type="${type}" value="${e(v)}" ${type === "number" ? 'step="any"' : ""} ${req ? "required" : ""}>`}</label>`;
const pick = (k, l, options, v) =>
  `<label>${e(l)}<select name="${k}">${options.map((a) => `<option ${a === v ? "selected" : ""} value="${e(a)}">${e(a || "Todas las opciones")}</option>`).join("")}</select></label>`;
const tick = (k, l, v = false) =>
  `<label class="tick"><input name="${k}" type="checkbox" ${v ? "checked" : ""}>${e(l)}</label>`;
const form = (action, html, label, cls = "") =>
  `<form data-form="${action}" class="${cls}">${html}${label ? `<button class="gold">${label}</button>` : ""}</form>`;
const hidden = (k, v) => `<input type="hidden" name="${k}" value="${e(v)}">`;
const empty = (s = "No hay resultados") =>
  `<div class="empty"><p>${e(s)}</p>${link("catalogo", "Explorar colección ↗", "button")}</div>`;
const heading = (label, title) =>
  `<small>${e(label)}</small><h1>${e(title)}</h1>`;
let toastTimer;
function toast(msg) {
  clearTimeout(toastTimer);
  let el = $("#notice");
  (drawer.open ? drawer : document.body).append(el);
  el.textContent = msg;
  el.hidden = false;
  toastTimer = setTimeout(() => (el.hidden = true), 4200);
}
function modal(html, wide = false) {
  document.body.append($("#notice"));
  drawer.className = wide ? "wide" : "";
  drawer.innerHTML = btn("close", "Cerrar ×", "", "plain close") + html;
  drawer.showModal();
  drawer.scrollTop = 0;
}
drawer.onclose = () => {
  if ($("#notice")) document.body.append($("#notice"));
};
let activeWrites = 0;
async function api(route, b) {
  if (b) activeWrites++;
  try {
    return await requestApi(route, b);
  } finally {
    if (b) activeWrites--;
  }
}
async function requestApi(route, b) {
  let f = b instanceof FormData,
    r = await fetch("/api/" + route, {
      method: b ? "POST" : "GET",
      headers: {
        "x-ltn": "1",
        ...(!f && b ? { "Content-Type": "application/json" } : {}),
      },
      body: b ? (f ? b : JSON.stringify(b)) : undefined,
    });
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).error || "No se pudo conectar",
    );
  return route === "excel" ? r.blob() : r.json();
}
let S,
  P,
  U,
  C,
  A,
  route,
  arg,
  extra,
  cart = read("bag", []),
  compare = read("compare", []),
  coupon = "",
  delivery = "Estándar",
  redeem = false,
  filters = {},
  quiz = [],
  request = uid(),
  order,
  estimate,
  version = 0;
const visit = (sessionStorage.visit ||= uid()),
  device =
    innerWidth < 760 ? "Móvil" : innerWidth < 1100 ? "Tablet" : "Escritorio";
function eventLog(type, value = "") {
  if (read("metrics", false))
    api("event", { type, value, device, visit }).catch(() => {});
}
const norm = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
const price = (p) => p.promo || p.price,
  get = (sku) => P.find((p) => p.sku === sku),
  unique = (a, k) => [...new Set(a.map((p) => p[k]).filter(Boolean))];
const groups = (a) =>
  unique(a, "group").map(
    (k) =>
      a.find((p) => p.group === k && p.available) ||
      a.find((p) => p.group === k),
  );
const rating = (p) => {
  let a = S.reviews.filter((r) => r.sku === p.sku);
  return a.length
    ? (a.reduce((s, x) => s + x.stars, 0) / a.length).toFixed(1)
    : 0;
};
const photo = (p, cls = "") =>
  `<img src="${e(p.image)}" alt="${e(p.name)}" loading="lazy" class="${cls}">`;
const brand = link("inicio", "LA TERCER NOTA", "brand");
const filterLink = (k, v, label = v) =>
  link("catalogo/" + k + "/" + encodeURIComponent(v), e(label));
function header() {
  const util = (act, k, l) =>
    `<button type="button" data-do="${act}" class="plain" aria-label="${l}">${icon(k)}</button>`;
  return `<header>${util("menu", "menu", "Menú")}${brand}<nav>${link("catalogo", "Perfumes")}${link("marcas", "Marcas")}${btn("menu", "Colecciones", "", "plain")}${link("asistente", "Asistente olfativo")}</nav><div class="tools">${util("search", "search", "Buscar")}${util("account", "user-round", "Cuenta")}${util("fav", "heart", "Favoritos")}${util("cart", "shopping-bag", "Bolsa")}<sup id="count">${cart.reduce((a, x) => a + x.qty, 0) || ""}</sup></div></header>`;
}
function menu() {
  return `<h2>Colecciones</h2><div class="links">${link("inicio", "Inicio")}${link("catalogo", "Todos los perfumes")}${link("marcas", "Marcas")}${["Hombre", "Mujer", "Unisex"].map((v) => filterLink("gender", v)).join("")}${unique(
    P,
    "type",
  )
    .map((v) => filterLink("type", v))
    .join(
      "",
    )}${filterLink("sort", "Novedades")}${link("asistente", "Asistente olfativo")}${link("regalo", "Buscar un regalo")}${link("comparar", "Comparador")}${link("favoritos", "Favoritos")}${link("armario", "Mi armario")}${link("cuenta", "Mi cuenta")}</div>${P[0] ? link("producto/" + P[0].sku, photo(P[0]) + e(P[0].name)) : ""}`;
}
function footer() {
  return `<footer>${brand}<div class="wrap">${link("cuenta", "Mi cuenta")}${link("pedido", "Seguimiento de pedidos")}${link("info", "Envíos, devoluciones y privacidad")}${link("regalo", "Regalos")}${btn("metrics", "Privacidad de uso", "", "plain")}${C.phone ? `<a href="https://wa.me/${C.phone.replace(/\D/g, "")}">WhatsApp</a>` : ""}${C.email ? `<a href="mailto:${e(C.email)}">${e(C.email)}</a>` : ""}${C.instagram ? `<a href="https://www.instagram.com/${encodeURIComponent(C.instagram.replace("@", ""))}">Instagram</a>` : ""}${U?.role ? link("admin", "Business Suite") : ""}</div><p>${S.config.demo ? "Catálogo de demostración · Productos y precios ilustrativos · " : ""}© LA TERCER NOTA</p></footer>`;
}
function cards(list, full = true) {
  return list.length
    ? `<div class="cards">${list.map((p) => `<article><div class="shot">${link("producto/" + p.sku, photo(p))}${btn("favorites", icon("heart") + '<span class="sr">Favorito</span>', p.sku, "heart " + (U?.favorites.includes(p.sku) ? "on" : ""))}</div><small>${e(p.brand)}</small>${link("producto/" + p.sku, "<h3>" + e(p.name) + "</h3>")}<p>${e(p.concentration)} · ${p.ml} ml · ${e(p.family || p.gender)}</p><div class="row"><strong>${p.promo ? "<del>" + money(p.price) + "</del> " : ""}${money(price(p))} MXN</strong><span>${p.pendingStock ? "Por confirmar" : p.available ? "Disponible" : "Agotado"}</span></div>${full ? `<div class="wrap">${btn(p.available ? "add" : "alert", p.available ? "Añadir a la bolsa" : "Avisarme", p.sku)}${btn("compare", compare.includes(p.sku) ? "✓ Comparado" : "+ Comparar", p.sku, "plain")}</div>` : ""}</article>`).join("")}</div>`
    : empty();
}
function hero(c) {
  return `<section class="hero"><img src="${e(c.hero)}" alt="Perfume ámbar sobre piedra volcánica" fetchpriority="high"><div><small>PERFUMERÍA DE AUTOR</small><h1>${e(c.headline)}</h1><p>${e(c.sub)}</p><div class="wrap">${link("catalogo", "Explorar colección", "button gold")}${link("asistente", "Encontrar mi fragancia", "button")}</div></div></section>`;
}
const bySold = (a, b) => b.sold - a.sold;
function home() {
  let g = groups(P),
    features = C.featured
      .split(",")
      .map((x) => get(x.trim()))
      .filter(Boolean),
    picks = read("picks", [])
      .map(get)
      .filter((p) => p?.available);
  let parts = {
    Curaduría: () =>
      `<small>01 / CURADURÍA</small><h2>Perfumes con carácter</h2><div class="trip">${["wood", "flower", "spice"].map((v, i) => `<a href="#catalogo/gender/${["Hombre", "Mujer", "Unisex"][i]}"><img src="/media/${v}.webp" alt=""><h3>${["Hombres", "Damas", "Unisex"][i]}</h3></a>`).join("")}</div>${cards(features.length ? features : g.slice(0, 3), false)}`,
    Novedades: () =>
      `<div class="row"><h2>Nuevos lanzamientos</h2>${link("catalogo", "Ver catálogo ↗")}</div>${cards(
        g
          .slice()
          .sort((a, b) => b.created.localeCompare(a.created))
          .slice(0, 3),
      )}`,
    "Más vendidos": () =>
      g.some((p) => p.sold)
        ? "<h2>Más vendidos</h2>" +
          cards(
            g
              .filter((p) => p.sold)
              .sort(bySold)
              .slice(0, 3),
            false,
          )
        : "",
    "Para ti": () =>
      picks.length ? "<h2>Para ti</h2>" + cards(picks, false) : "",
    Marcas: () =>
      '<h2>Casas de perfumería</h2><div class="wrap">' +
      unique(P, "brand")
        .map((v) => filterLink("brand", v))
        .join("") +
      "</div>",
    Temporada: () => discover("Temporadas", "season"),
    Ocasiones: () =>
      discover("Para cada ocasión", "occasion") +
      link("regalo", "Encontrar un regalo ↗"),
    Presupuesto: () =>
      '<h3>Por presupuesto</h3><div class="wrap">' +
      [2000, 3000, 5000]
        .map((x) => filterLink("max", x, "Hasta " + money(x)))
        .join("") +
      "</div>",
    Asistente: () =>
      `<div class="panel row"><div><small>02 / ASISTENTE OLFATIVO</small><h2>Descubre la nota que te define.</h2></div>${link("asistente", "Comenzar diagnóstico ↗", "button gold")}</div>`,
    Reseñas: () =>
      S.reviews.length
        ? "<h2>Compras verificadas</h2>" + reviews(S.reviews)
        : "",
    Newsletter: () =>
      `<p>${e(C.benefits)}</p><h2>Cartas de LA TERCER NOTA</h2>${form("news", field("email", "Correo electrónico", "", "email", true) + '<label class="tick"><input required type="checkbox">Acepto recibir novedades por correo.</label>', "Suscribirme", "inline")}`,
  };
  return (
    (C.banner ? '<aside class="banner">' + e(C.banner) + "</aside>" : "") +
    hero(C) +
    C.sections
      .split(",")
      .map((x) => (Object.hasOwn(parts, x.trim()) ? parts[x.trim()]() : ""))
      .filter(Boolean)
      .map((v) => '<section class="section">' + v + "</section>")
      .join("")
  );
}
function discover(l, k) {
  return (
    "<h3>" +
    l +
    '</h3><div class="wrap">' +
    unique(P, k)
      .map((x) => filterLink(k, x))
      .join("") +
    "</div>"
  );
}
const facets = {
  brand: "Marca",
  gender: "Género",
  type: "Perfumería",
  concentration: "Concentración",
  ml: "Tamaño (ml)",
  family: "Familia olfativa",
  season: "Temporada",
  occasion: "Ocasión",
  intensity: "Intensidad",
};
function catalog() {
  let q = filters;
  return (
    heading("Catálogo / Todas las fragancias", "Archivo de fragancias") +
    `<input id="search" type="search" aria-label="Buscar" value="${e(q.q)}" placeholder="Busca una marca, perfume, ingrediente o sensación"><div class="row"><div id="results"></div>${pick("sort", "Ordenar", ["Relevancia", "Precio ascendente", "Precio descendente", "Popularidad", "Novedades", "Valoraciones"], q.sort)}</div><div class="catalog"><details id="filters" ${innerWidth > 760 ? "open" : ""}><summary>Filtrar por</summary>${Object.entries(
      facets,
    )
      .map(([k, l]) => pick(k, l, ["", ...unique(P, k).map(String)], q[k]))
      .join(
        "",
      )}${field("min", "Desde MXN", q.min, "number")}${field("max", "Hasta MXN", q.max, "number")}${tick("stock", "Disponible", q.stock)}${btn("clear", "Limpiar filtros")}</details><div id="list"></div></div><div class="sticky">${link("comparar", "Comparar selección (" + compare.length + "/4) ↗", "button gold")}</div>`
  );
}
let delay;
function matches(p, q) {
  let text = norm(
    [
      p.name,
      p.brand,
      p.type,
      p.ml,
      p.concentration,
      p.family,
      p.top,
      p.heart,
      p.base,
      p.description,
      p.sku,
      p.occasion,
      p.season,
      p.intensity,
      p.gender,
    ].join(" "),
  );
  let parts = norm(q).split(/\bsin\s+/);
  let terms = parts
    .shift()
    .split(/[\s,]+/)
    .filter(
      (w) => !["y", "para", "con", "de", "un", "una", "perfume"].includes(w),
    );
  const aliases = {
    calido: ["ambar", "canela", "sandalo"],
    fresco: ["limon", "bergamota", "pera"],
    dulce: ["vainilla", "ambar"],
    madera: ["amaderado", "cedro", "oud"],
    suave: ["discreta", "iris"],
  };
  return (
    terms.every(
      (v) =>
        text.includes(v) ||
        (Object.hasOwn(aliases, v) && aliases[v].some((n) => text.includes(n))),
    ) &&
    !parts.some((x) =>
      x
        .split(/[\s,]+/)
        .filter((w) => w.length > 2)
        .some((w) => text.includes(w)),
    )
  );
}
function results() {
  let q = filters;
  let a = P.filter(
    (p) =>
      Object.keys(facets).every((k) => !q[k] || String(p[k]) === q[k]) &&
      (!q.stock || p.available) &&
      (!q.max || price(p) <= +q.max) &&
      (!q.min || price(p) >= +q.min) &&
      matches(p, q.q),
  );
  a.sort((x, y) =>
    q.sort === "Precio ascendente"
      ? price(x) - price(y)
      : q.sort === "Precio descendente"
        ? price(y) - price(x)
        : q.sort === "Popularidad"
          ? bySold(x, y)
          : q.sort === "Novedades"
            ? y.created.localeCompare(x.created)
            : q.sort === "Valoraciones"
              ? rating(y) - rating(x)
              : 0,
  );
  a = groups(a);
  let count = 24;
  function drawCatalog() {
    $("#list").innerHTML =
      cards(a.slice(0, count)) +
      (count < a.length
        ? '<button id="morePerfumes">Ver más perfumes</button>'
        : "");
    if (count < a.length)
      $("#morePerfumes").onclick = () => {
        count += 24;
        drawCatalog();
      };
  }
  drawCatalog();
  $("#results").textContent = a.length + " fragancias";
  clearTimeout(delay);
  if (q.q)
    delay = setTimeout(
      () => eventLog(a.length ? "búsqueda" : "sin resultados", q.q),
      800,
    );
}
function reviews(a) {
  return a
    .map(
      (r) =>
        `<blockquote>${"★".repeat(r.stars)} · ${e(r.name)}<p>${e(r.text)}</p></blockquote>`,
    )
    .join("");
}
function product(p) {
  if (!p) return empty("Producto no disponible");
  document.title = (p.seo || p.name) + " | LA TERCER NOTA";
  let pics = [
      p.image,
      ...p.gallery
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    ],
    r = S.reviews.filter((x) => x.sku === p.sku);
  let similar = groups(
    P.filter((x) => x.group !== p.group && (x.available || x.pendingStock)),
  ).sort(
    (a, b) =>
      score(b, [p.family, p.intensity, p.base]) -
      score(a, [p.family, p.intensity, p.base]),
  );
  return `<p>${link("catalogo", "Perfumes")}　 /　 ${e(p.type)}　 /　 ${e(p.name)}</p><div class="split"><div>${btn("zoom", photo(p, "mainshot"), p.image, "plain zoom")}<div class="wrap">${pics.map((x) => btn("picture", photo({ image: x, name: p.name }, "thumb"), x, "plain")).join("")}</div></div><div><small>${e(p.brand)} / ${e(p.concentration)}</small><h1>${e(p.name)}</h1><p>${e(p.description)}</p><h3>${money(price(p))} MXN</h3><div class="wrap">${P.filter(
    (x) => x.group === p.group,
  )
    .map((x) =>
      link(
        "producto/" + x.sku,
        x.ml + " ml",
        "button " + (p === x ? "selected" : ""),
      ),
    )
    .join(
      "",
    )}</div><p>${p.pendingStock ? "Disponibilidad por confirmar" : p.available + " disponibles"} · ${e(p.family || p.type)} · ${e(p.gender)}</p>${p.available ? `<div class="wrap"><input id="qty" type="number" min="1" max="${p.available}" value="1" aria-label="Cantidad">${btn("add", "Añadir a la bolsa ↗", p.sku, "gold")}${btn("now", "Comprar ahora", p.sku)}</div>` : ""}<div class="wrap">${[
    ["favorites", "♡ Favoritos"],
    ["closet", "Mi armario"],
    ["alert", "Alertas de precio y stock"],
    ["compare", "Comparar"],
  ]
    .map(([k, l]) =>
      btn(
        k,
        ((
          k === "compare"
            ? compare.includes(p.sku)
            : k === "alert"
              ? U?.alerts.some((a) => a.sku === p.sku)
              : U?.[k]?.includes(p.sku)
        )
          ? "✓ "
          : "") + l,
        p.sku,
        "plain",
      ),
    )
    .join(
      "",
    )}</div><details><summary>Autenticidad, envíos y devoluciones</summary><p>${e(C.policies)}</p></details></div></div><section>${
    p.top || p.heart || p.base
      ? `<small>ARQUITECTURA DEL PERFUME</small><h2>Pirámide olfativa</h2><div class="trip">${[
          "Salida",
          "Corazón",
          "Fondo",
        ]
          .map(
            (l, i) =>
              `<div class="panel"><small>0${i + 1} / ${l}</small>${p[
                ["top", "heart", "base"][i]
              ]
                .split(",")
                .map((x) => filterLink("q", x.trim()))
                .join(" · ")}</div>`,
          )
          .join(
            "",
          )}</div><p>${e(p.season)} · ${e(p.occasion)} · Intensidad ${e(p.intensity)}</p><p>Estimaciones subjetivas · Duración ${e(p.duration)} · Proyección ${e(p.projection)} · Estela ${e(p.trail)}</p>`
      : ""
  }<h3>Opiniones verificadas</h3>${reviews(r) || "<p>Aún no hay opiniones.</p>"}${U?.orders.some((o) => o.status === "Entregado" && o.items.some((l) => l.sku === p.sku)) ? form("review", hidden("sku", p.sku) + pick("stars", "Estrellas", [5, 4, 3, 2, 1]) + field("text", "Opinión"), "Publicar opinión") : ""}</section><h2>También te puede gustar</h2>${cards(similar.slice(0, 3))}`;
}

function score(p, answers) {
  return answers.reduce(
    (n, v, i) =>
      n +
      (i !== 3 &&
      v &&
      v !== "Sin preferencia" &&
      norm(Object.values(p).join(" ")).includes(norm(v))
        ? 1
        : 0),
    0,
  );
}
function finder() {
  let gift = route === "regalo",
    qs = [
      [
        gift ? "¿Cómo es esa persona?" : "¿Qué familia prefieres?",
        unique(P, "family"),
      ],
      ["¿Para qué ocasión?", unique(P, "occasion")],
      ["¿Qué intensidad buscas?", unique(P, "intensity")],
      ["¿Cuál es tu presupuesto?"],
      ["¿Qué perfumes te gustan actualmente?"],
      ["¿En qué clima lo utilizarás?", ["Cálido", "Templado", "Frío"]],
      ["¿Qué aroma te atrae?", ["Fresco", "Dulce", "Amaderado", "Especiado"]],
      ["¿Qué presencia buscas?", ["Discreta", "Llamativa"]],
    ];
  if (gift) qs[0][1] = ["Elegante", "Romántica", "Aventurera"];
  let i = quiz.length;
  if (i < 8) {
    let [q, opts] = qs[i];
    return `<div class="finder"><div>${heading((gift ? "Regalos" : "Asistente olfativo") + " / 0" + (i + 1) + " de 08", q)}<progress value="${i + 1}" max="8"></progress>${opts ? opts.map((x) => btn("answer", e(x), x)).join("") : form("answer", field("answer", i === 3 ? "Máximo en MXN" : "Nombre o marca", "", i === 3 ? "number" : "text", true), "Continuar ↗")}${btn("answer", "Sin preferencia", "", "plain")}${i ? btn("back", "← Anterior", "", "plain") : ""}</div><img src="/media/${["wood", "flower", "spice"][i % 3]}.webp" alt=""></div>`;
  }
  let map = {
    Cálido: "Primavera",
    Frío: "Invierno",
    Templado: "Otoño",
    Fresco: "Limón",
    Dulce: "Vainilla",
    Llamativa: "Intensa",
    Elegante: "Amaderado",
    Romántica: "Floral",
    Aventurera: "Especiado",
  };
  let a = quiz.map((v) => (Object.hasOwn(map, v) ? map[v] : v));
  let picks = groups(
    P.filter(
      (p) => (p.available || p.pendingStock) && (!+a[3] || price(p) <= +a[3]),
    ).sort((x, y) => score(y, a) - score(x, a)),
  ).slice(0, 3);
  save(
    "picks",
    picks.map((x) => x.sku),
  );
  return (
    heading("Selección / Afinidad por notas", "Tu firma olfativa") +
    (picks.length ? "" : "<p>No encontramos perfumes con ese presupuesto. Prueba con un monto mayor o sin límite.</p>") +
    picks
      .map(
        (p) =>
          `<p>${e(p.name)} · ${e([...new Set(a.filter((v, i) => i !== 3 && v && score(p, [v])))].join(" · ") || "Alternativa dentro de tu selección")} · ${money(price(p))}</p>`,
      )
      .join("") +
    cards(picks) +
    btn("restart", "Volver a empezar")
  );
}
function comparison() {
  let a = compare.map(get).filter(Boolean);
  return (
    heading("Hasta cuatro perfumes", "Comparador") +
    (a.length
      ? `<div class="scroll"><table><thead><tr><th>Perfil</th>${a.map((p) => `<th>${link("producto/" + p.sku, photo(p, "thumb") + "<h3>" + e(p.name) + "</h3>")}${btn("compare", "Quitar", p.sku, "plain")}</th>`).join("")}</tr></thead><tbody>${Object.entries(
          {
            price: "Precio",
            concentration: "Concentración",
            ml: "Tamaño (ml)",
            unit: "Precio por ml",
            family: "Familia",
            top: "Salida",
            heart: "Corazón",
            base: "Fondo",
            duration: "Duración estimada",
            projection: "Proyección estimada",
            trail: "Estela estimada",
            season: "Temporada",
            occasion: "Ocasión",
            stars: "Valoración",
          },
        )
          .map(
            ([k, l]) =>
              `<tr><td>${l}</td>${a.map((p) => "<td>" + e(k === "unit" ? money(price(p) / p.ml) : k === "price" ? money(price(p)) : k === "stars" ? rating(p) || "Sin opiniones" : p[k]) + "</td>").join("")}</tr>`,
          )
          .join("")}</tbody></table></div>`
      : "") +
    link("catalogo", "Añadir perfume ↗", "button")
  );
}
function persist() {
  save("bag", cart);
  if (U?.reminders)
    api("cart-reminder", { items: cart }).catch(() =>
      toast("No se pudo sincronizar la bolsa"),
    );
  request = uid();
  eventLog(cart.length ? "bolsa" : "vacía", cart.length);
  if ($("#count"))
    $("#count").textContent = cart.reduce((s, l) => s + l.qty, 0) || "";
}
function change(sku, delta) {
  let p = get(sku),
    l = cart.find((x) => x.sku === sku),
    n = (l?.qty || 0) + delta;
  if (!Number.isInteger(n) || n < 0 || (delta > 0 && (!p || n > p.available)))
    throw Error("Revisa la cantidad disponible");
  if (!n) cart = cart.filter((x) => x.sku !== sku);
  else if (l) l.qty = n;
  else cart.push({ sku, qty: n });
  persist();
}
const details = () => ({ items: cart, code: coupon, delivery, redeem });
function summary(q) {
  return `<div class="panel"><h3>Resumen del pedido</h3>${[
    ["Subtotal", q.subtotal],
    ["Envío", q.shipping],
    ["Descuentos", -q.discount - q.points],
    ["Total MXN", q.total],
  ]
    .map(
      ([l, v]) =>
        `<div class="row"><span>${l}</span><strong>${money(v)}</strong></div>`,
    )
    .join("")}</div>`;
}
function bag(side = false) {
  if (!cart.length) return empty("Tu bolsa está vacía");
  let lines = cart
    .map((l) => {
      let p = get(l.sku);
      return `<div class="line">${p ? photo(p, "thumb") : ""}<div><small>${e(p?.brand)}</small><h3>${e(p?.name || "Sin disponibilidad")}</h3>${p ? e(p.ml) + " ml · " + money(price(p) * l.qty) + " MXN" : ""}<div class="wrap">${btn("minus", "−", l.sku, "qty")}${l.qty}${btn("plus", "+", l.sku, "qty")}${btn("remove", "Eliminar", l.sku, "plain")}</div></div></div>`;
    })
    .join("");
  if (side)
    return (
      "<h2>Tu bolsa</h2>" +
      lines +
      link("bolsa", "Ver bolsa y envío ↗", "button gold block")
    );
  return (
    heading("01 / Tu selección", "Tu bolsa") +
    `<div class="split"><div>${lines}${link("catalogo", "← Seguir explorando")}</div><div>${form("quote", field("code", "Código promocional", coupon) + pick("delivery", "Paquetería", ["Estándar", "Exprés"], delivery) + (U && S.config.points ? tick("redeem", "Usar " + U.points + " puntos", redeem) : ""), "Actualizar total")}${estimate ? summary(estimate) + link("pago", "Continuar al checkout ↗", "button gold block") : "<p>Corrige el cupón o las cantidades.</p>"}</div></div><h2>Complementa tu selección</h2>${cards(groups(P.filter((p) => !cart.some((l) => get(l.sku)?.group === p.group))).slice(0, 3), false)}`
  );
}
function checkout() {
  if (!estimate) return link("bolsa", "Revisar mi bolsa", "button");
  return (
    heading("02 / Finaliza tu pedido", "Envío y pago") +
    `<div class="split"><div>${U ? "<p>" + e(U.email) + "</p>" : "Compra como invitado o " + link("cuenta", "inicia sesión")}${form("buy", field("name", "Nombre y apellidos", U?.name, "text", true) + (U ? "" : field("email", "Correo electrónico", "", "email", true)) + field("phone", "Teléfono", U?.phone, "tel", true) + (U?.addresses.length ? pick("saved", "Dirección guardada", ["", ...U.addresses]) : "") + field("address", "Calle, número y colonia", U?.addresses[0], "text", true) + field("zip", "Código postal", "", "text", true) + field("city", "Ciudad", "", "text", true) + field("state", "Estado", "", "text", true) + field("invoice", "Facturación opcional · RFC, razón social, régimen y uso CFDI") + pick("method", "Método", [...(S.stripe ? ["Stripe"] : []), ...S.external, "Reserva"]) + "<p>Las reservas vencen en una hora. No implican un cobro. " + (S.stripe || S.external.length ? "Los pagos se completan con el proveedor seleccionado." : "Pagos en línea sin conectar.") + "</p>", "Registrar pedido ↗")}</div><div>${estimate.items.map((l) => "<p>" + e(l.name) + " · " + l.ml + " ml × " + l.qty + "</p>").join("")}${summary(estimate)}${link("bolsa", delivery + " · Modificar envío o cupón")}</div></div>`
  );
}
function tracking(o) {
  return (
    heading("Pedido recibido / " + o.id, o.status) +
    o.items
      .map((l) => "<p>" + e(l.name) + " · " + l.ml + " ml × " + l.qty + "</p>")
      .join("") +
    summary(o) +
    (o.status === "Pago pendiente" && o.method === "PayPal"
      ? btn("capture", "Confirmar pago PayPal " + money(o.total), o.id, "gold")
      : "") +
    (!U
      ? "<p>Guarda tu clave privada de seguimiento</p><code>" +
        e(read(o.id, "")) +
        "</code>"
      : "") +
    "<h3>" +
    e(o.delivery) +
    " · " +
    e(o.tracking || "Sin guía") +
    "</h3>" +
    o.history
      .map((x) => "<p>" + date(x.date) + "　 " + e(x.status) + "</p>")
      .join("") +
    (o.status === "Entregado" && U && !o.returnReason
      ? form(
          "return",
          hidden("id", o.id) + field("reason", "Motivo de devolución"),
          "Solicitar devolución",
        )
      : "") +
    link("catalogo", "Seguir explorando ↗", "button")
  );
}
function login(mode = "login") {
  let setup = mode === "setup",
    forgot = mode === "forgot",
    reset = mode === "reset",
    reg = mode === "register" || setup;
  return (
    heading(
      "LA TERCER NOTA",
      setup
        ? "Crear propietario"
        : forgot || reset
          ? "Recuperar acceso"
          : reg
            ? "Crear cuenta"
            : "Iniciar sesión",
    ) +
    form(
      mode,
      (setup
        ? field(
            "key",
            "Clave del archivo data/inicio.txt",
            "",
            "password",
            true,
          )
        : "") +
        (reg ? field("name", "Nombre", "", "text", true) : "") +
        field("email", "Correo", "", "email", true) +
        (forgot
          ? ""
          : field(
              "password",
              "Contraseña · mínimo 12 caracteres",
              "",
              "password",
              true,
            ) +
            (reg ? "" : field("otp", "Código de doble factor si está activo"))),
      "Continuar",
    ) +
    '<div class="wrap">' +
    link("cuenta", "Iniciar sesión") +
    link("registro", "Crear cuenta") +
    link("recuperar", "Recuperar acceso") +
    "</div>"
  );
}
const glyph = (k) => '<img class="glyph" alt="" src="/icons/' + k + '.svg">';
function account() {
  if (!U) return login();
  const tabs = {
    pedidos: ["Mis pedidos", "pedidos"],
    datos: ["Datos personales", "user-round"],
    avisos: ["Notificaciones", "bell"],
    seguridad: ["Seguridad", "usuarios"],
  };
  const current = Object.hasOwn(tabs, arg) ? arg : "pedidos";
  const body = {
    pedidos: () =>
      U.orders
        .map((o) =>
          link(
            "pedido/" + o.id,
            "<span>" +
              date(o.date) +
              "<b>" +
              e(o.id) +
              "</b></span><span>" +
              e(o.status) +
              "</span><strong>" +
              money(o.total) +
              " ↗</strong>",
            "orderItem",
          ),
        )
        .join("") ||
      '<div class="firstOrder">' +
        glyph("pedidos") +
        "<h3>Tu primer pedido</h3><p>Aquí podrás consultar tus compras y seguir cada envío.</p>" +
        link("catalogo", "Explorar perfumes　→", "button gold") +
        "</div>",
    datos: () =>
      form(
        "profile",
        field("name", "Nombre", U.name) +
          field("phone", "Teléfono", U.phone, "tel") +
          field(
            "addresses",
            "Direcciones, una por línea",
            U.addresses.join("\n"),
            "textarea",
          ) +
          field("prefs", "Preferencias olfativas", U.prefs) +
          tick(
            "consent",
            "Compartir mis gustos con atención a clientes",
            U.consent,
          ) +
          tick(
            "reminders",
            "Guardar mi bolsa y recibir recordatorios si confirmé el newsletter",
            U.reminders,
          ),
        "Guardar cambios",
      ),
    avisos: () =>
      (U.messages.map((v) => "<p>" + e(v) + "</p>").join("") ||
        "<p>Estás al día.</p>") +
      "<h3>Alertas activas</h3>" +
      (U.alerts
        .map((a) => btn("alert", e(get(a.sku)?.name || a.sku) + " ×", a.sku))
        .join("") ||
        "<p>Aún no tienes alertas de precio o disponibilidad.</p>"),
    seguridad: () =>
      "<h3>Verificación en dos pasos</h3>" +
      (U.twoFactor
        ? "Doble factor activo"
        : btn("otp", "Configurar doble factor")) +
      "<h3>Sesiones abiertas</h3>" +
      U.sessions
        .map(
          (x) =>
            "<p>" +
            e(new Date(x.date).toLocaleString("es-MX")) +
            (x.current ? " · Actual" : "") +
            "</p>",
        )
        .join("") +
      btn("revoke", "Cerrar otras sesiones"),
  };
  return `<div class="maison"><div class="identity"><div class="seal">${e(U.name.slice(0, 1).toUpperCase())}</div><div><small>MI CUENTA</small><h1>${e(U.name)}</h1><span>${e(U.points)} puntos</span></div>${U.role ? link("admin", "Business Suite　↗", "staff") : ""}</div>
 <div class="privateGrid"><nav aria-label="Mi cuenta">${Object.entries(tabs)
   .map(([k, [title, icon]]) =>
     link(
       "cuenta/" + k,
       glyph(icon) + title,
       k === current ? "selectedTab" : "",
     ),
   )
   .join(
     "",
   )}<hr>${link("favoritos", glyph("heart") + "Favoritos")}${link("armario", glyph("inventario") + "Mi armario")}${link("asistente", glyph("asistente") + "Recomendaciones")}<hr>${btn("logout", glyph("logout") + "Cerrar sesión", "", "plain")}</nav>
 <div class="privatePanel"><div class="privateTitle"><h2>${tabs[current][0]}</h2>${current === "pedidos" ? "<span>" + U.orders.length + "</span>" : ""}</div>${body[current]()}</div></div></div>`;
}
function page() {
  switch (route) {
    case "catalogo":
      return catalog();
    case "producto":
      return product(get(arg));
    case "marcas":
      return (
        heading("Explorar", "Casas de perfumería") +
        '<div class="cards">' +
        unique(P, "brand")
          .map((v) =>
            link(
              "catalogo/brand/" + encodeURIComponent(v),
              photo(P.find((p) => p.brand === v)) + "<h3>" + e(v) + "</h3>",
            ),
          )
          .join("") +
        "</div>"
      );
    case "comparar":
      return comparison();
    case "regalo":
    case "asistente":
      return (
        (S.nota?.enabled
          ? btn(
              "openNota",
              e(S.nota.name) + " · Abrir conversación",
              "",
              "gold",
            )
          : "") + finder()
      );
    case "bolsa":
      return bag();
    case "pago":
      return checkout();
    case "suscripcion":
    case "baja":
      return (
        heading(
          "Newsletter",
          route === "baja" ? "Cancelar suscripción" : "Confirmar suscripción",
        ) + btn("subscription", "Confirmar", arg, "gold")
      );
    case "restaurar":
      return U
        ? heading("Mi cuenta", "Bolsa guardada") +
            (U.savedCart?.length
              ? btn("restore", "Recuperar mi selección", "", "gold")
              : empty())
        : login();
    case "pedido":
      return order
        ? tracking(order)
        : heading("Cuenta", "Seguimiento") +
            form(
              "track",
              field("id", "Número de pedido") +
                field("token", "Clave de seguimiento"),
              "Consultar",
            ) +
            link("cuenta", "Mis pedidos");
    case "registro":
      return login("register");
    case "recuperar":
      return login("forgot");
    case "reset":
      return login("reset");
    case "cuenta":
      return account();
    case "favoritos":
      return U
        ? heading("Mi cuenta", "Favoritos") +
            cards(U.favorites.map(get).filter(Boolean))
        : login();
    case "armario":
      return U
        ? heading("Mi cuenta", "Mi armario olfativo") +
            form(
              "closet",
              field("sku", "Nombre de otro perfume", "", "text", true),
              "Registrar perfume",
            ) +
            U.closet
              .map((x) => btn("closet", e(get(x)?.name || x) + " ×", x))
              .join("") +
            cards(U.closet.map(get).filter(Boolean), false) +
            "<h2>Complementa tu colección</h2>" +
            cards(
              groups(
                P.filter(
                  (x) =>
                    x.available &&
                    !U.closet.some((k) => get(k)?.family === x.family),
                ),
              ),
            )
        : login();
    case "info":
      return (
        heading("LA TERCER NOTA", "Información") +
        [C.policies, C.faq, C.blog]
          .map((v) => '<p class="multiline">' + e(v) + "</p>")
          .join("")
      );
    default:
      return home();
  }
}
function go(to) {
  drawer.close();
  if (location.hash === "#" + to) return render();
  location.hash = to;
}
async function render(scroll = true) {
  let rev = ++version;
  drawer.close();
  try {
    let old = route;
    [route, arg, extra] = location.hash
      .slice(1)
      .split("/")
      .map(decodeURIComponent);
    if (old !== route) quiz = [];
    S = await api("state");
    if (rev !== version) return;
    P = S.products;
    C = S.cms;
    U = S.me;
    A = null;
    estimate = null;
    order = null;
    if (!$("#notice"))
      document.body.insertAdjacentHTML(
        "beforeend",
        '<div id="notice" role="status"></div>',
      );
    document.title = C.seo || "LA TERCER NOTA";
    if (route === "catalogo" && scroll)
      filters =
        arg && [...Object.keys(facets), "max", "q", "sort"].includes(arg)
          ? { [arg]: extra }
          : {};
    if (route === "admin" && scroll && old !== "admin") {
      query = house = visibility = "";
      pageNumber = 1;
      segment = "";
    }
    if (route === "admin" && U?.role) A = await api("admin");
    if (["pago", "bolsa"].includes(route) && cart.length)
      try {
        estimate = await api("quote", details());
      } catch (err) {
        toast(err.message);
      }
    if (route === "pedido" && arg) {
      order = U?.orders.find((o) => o.id === arg);
      if (extra) save(arg, extra);
      if (!order) {
        let token = extra || read(arg, "");
        if (token) {
          order = await api("track", { id: arg, token });
          save(arg, token);
        }
      }
    }
    if (rev !== version) return;
    document.body.className = A
      ? "admin " + (read("light", false) ? "light" : "")
      : "";
    if (A) app.innerHTML = adminPage();
    else {
      let content =
        route === "admin"
          ? U
            ? "Acceso administrativo restringido. " +
              link("cuenta", "Mi cuenta")
            : login(S.setup ? "setup" : "login")
          : page();
      app.innerHTML =
        header() +
        '<main id="contenido" tabindex="-1" class="' +
        (!route || route === "inicio" ? "landing" : "container") +
        '">' +
        content +
        "</main>" +
        footer();
    }
    globalThis.NotaUI?.mount();
    if (route === "catalogo") {
      results();
      if (sessionStorage.focusSearch) {
        delete sessionStorage.focusSearch;
        $("#search").focus();
      }
    }
    if (route === "producto" && scroll) eventLog("vista", arg);
    if (scroll) window.scrollTo(0, 0);
    const selectedTab = $(".privateGrid .selectedTab, .studio nav .active");
    if (selectedTab && innerWidth <= 970)
      selectedTab.parentElement.scrollLeft =
        selectedTab.offsetLeft - selectedTab.parentElement.offsetLeft - 18;
  } catch (err) {
    app.innerHTML =
      '<main class="container"><h2>' +
      e(err.message) +
      "</h2>" +
      link("inicio", "Ir a la tienda") +
      "</main>";
    console.error(err);
  }
}
const member = async (action, b = {}) => {
  if (!U) {
    sessionStorage.back = location.hash;
    go("cuenta");
    return;
  }
  await api("me", { action, ...b });
  await render(false);
};
async function click(a, v, el) {
  switch (a) {
    case "capture":
      if (
        confirm(
          "¿Confirmas el pago con PayPal por " + money(order.total) + " MXN?",
        )
      ) {
        await api("capture", { id: v, token: read(v, "") });
        await render();
      }
      break;
    case "restore":
      cart = U.savedCart;
      persist();
      go("bolsa");
      break;
    case "subscription":
      await api("subscription", { key: v, active: route === "suscripcion" });
      toast("Preferencias actualizadas");
      go("inicio");
      break;
    case "close":
      drawer.close();
      break;
    case "menu":
      modal(menu());
      break;
    case "search":
      sessionStorage.focusSearch = "yes";
      await go("catalogo");
      break;
    case "account":
      go("cuenta");
      break;
    case "fav":
      go("favoritos");
      break;
    case "metrics":
      save(
        "metrics",
        confirm(
          "¿Permites registrar visitas, búsquedas y actividad de bolsa para estadísticas de esta tienda? Cancelar desactiva esta opción.",
        ),
      );
      if (read("metrics", false)) eventLog("visita");
      break;
    case "cart":
      modal(bag(true));
      break;
    case "openNota":
      globalThis.NotaUI?.open();
      break;
    case "add":
    case "now":
      {
        const qty = el.closest(".wrap")?.querySelector("#qty");
        if (qty && (!qty.value || !qty.reportValidity())) {
          toast("Elige una cantidad válida de al menos una unidad");
          return;
        }
        change(v, Number(qty?.value ?? 1));
      }
      if (a === "now") go("pago");
      else modal(bag(true));
      break;
    case "plus":
    case "minus":
    case "remove":
      change(
        v,
        a === "plus"
          ? 1
          : a === "minus"
            ? -1
            : -cart.find((x) => x.sku === v).qty,
      );
      if (drawer.open) modal(bag(true));
      else await render(false);
      break;
    case "clear":
      filters = {};
      await render(false);
      break;
    case "compare":
      if (compare.includes(v)) compare = compare.filter((x) => x !== v);
      else if (compare.length < 4) compare.push(v);
      else throw Error("Puedes comparar hasta cuatro variantes");
      save("compare", compare);
      await render(false);
      toast("Comparador · " + compare.length + " de 4");
      break;
    case "zoom":
      modal(photo({ image: v, name: "Detalle" }, "big"), true);
      break;
    case "picture":
      $(".mainshot").src = v;
      $(".zoom").dataset.v = v;
      break;
    case "answer":
      if (quiz.length === 3 && v && Number(v) <= 0) throw Error("Escribe un presupuesto mayor que cero");
      quiz.push(v);
      await render();
      break;
    case "back":
      quiz.pop();
      await render();
      break;
    case "restart":
      quiz = [];
      await render();
      break;
    case "favorites":
    case "closet":
    case "alert":
      await member(a, { sku: v });
      break;
    case "logout":
      await api("me", { action: a });
      go("inicio");
      break;
    case "revoke":
      await member(a);
      break;
    case "otp": {
      let r = await api("me", { action: a });
      modal(
        "<h3>Autenticador</h3><p>Añade esta clave privada a tu aplicación de autenticación.</p><code>" +
          e(r.secret) +
          "</code>" +
          form("verify", field("otp", "Código de seis dígitos"), "Activar"),
      );
      break;
    }
    default:
      if (A) await adminClick(a, v, el);
  }
}
document.addEventListener("click", async (ev) => {
  let anchor = ev.target.closest("a");
  if (anchor) {
    drawer.close();
    if (anchor.classList.contains("skip")) {
      ev.preventDefault();
      $("#contenido")?.focus();
    } else if (anchor.hash === location.hash && anchor.hash) {
      ev.preventDefault();
      render();
    }
    return;
  }
  let el = ev.target.closest("[data-do]");
  if (!el) return;
  el.disabled = true;
  try {
    await click(el.dataset.do, el.dataset.v, el);
  } catch (err) {
    toast(err.message);
  } finally {
    el.disabled = false;
  }
});
document.addEventListener("input", (ev) => {
  let el = ev.target;
  if (
    route === "catalogo" &&
    (el.id === "search" || el.closest("#filters") || el.name === "sort")
  ) {
    filters[el.name || "q"] = el.type === "checkbox" ? el.checked : el.value;
    results();
  }
  if (el.name === "saved" && el.value) $("[name=address]").value = el.value;
});
document.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  let f = ev.target,
    b = Object.fromEntries(new FormData(f)),
    a = f.dataset.form,
    submit = ev.submitter;
  if (submit) submit.disabled = true;
  try {
    if (["login", "register", "setup", "forgot", "reset"].includes(a)) {
      await api("auth", { ...b, action: a, token: arg });
      if (a === "forgot") toast("Si existe la cuenta, revisa tu correo.");
      else {
        let target = sessionStorage.back;
        delete sessionStorage.back;
        go(
          route === "admin"
            ? "admin"
            : route === "restaurar"
              ? "restaurar"
              : target?.slice(1) || "cuenta",
        );
      }
    } else if (a === "news") {
      await api("news", b);
      f.reset();
      toast(
        S.mail
          ? "Revisa tu correo para confirmar"
          : "Solicitud guardada · Correo sin conectar",
      );
    } else if (a === "answer") await click("answer", b.answer);
    else if (a === "quote") {
      coupon = b.code;
      delivery = b.delivery;
      redeem = !!b.redeem;
      await render(false);
    } else if (a === "buy") {
      let r = await api("buy", {
        ...b,
        ...details(),
        total: estimate.total,
        device,
        visit,
        request,
      });
      save(r.id, r.token);
      cart = [];
      persist();
      coupon = "";
      redeem = false;
      eventLog("pedido", r.id);
      if (r.redirect) location.assign(r.redirect);
      else go("pedido/" + r.id);
    } else if (a === "track")
      go(
        "pedido/" +
          encodeURIComponent(b.id) +
          "/" +
          encodeURIComponent(b.token),
      );
    else if (A) await adminSubmit(a, b, f, submit);
    else {
      await member(a, b);
      toast("Cambios guardados");
    }
  } catch (err) {
    toast(err.message);
  } finally {
    if (submit) submit.disabled = false;
  }
});
onhashchange = () => render();
onpageshow = (ev) => {
  if (ev.persisted) render();
};
eventLog("visita");
render();
