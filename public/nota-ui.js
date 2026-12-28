"use strict";
globalThis.NotaUI = (() => {
  let history = [],
    session = "",
    epoch = 0,
    tab = "analysis",
    sheet = [],
    running = false,
    stop = false,
    focusSku = "",
    campaign = null,
    owner = "",
    busy = false;
  const button = (key, label, v = "", cls = "") =>
    '<button type="button" class="' +
    cls +
    '" data-n="' +
    key +
    '" data-value="' +
    e(v) +
    '">' +
    label +
    "</button>";
  const box = (action, fields, label) =>
    '<form data-nota="' +
    action +
    '">' +
    fields +
    '<button type="submit" class="gold">' +
    label +
    "</button></form>";
  const usd = (v) => "$" + Number(v).toFixed(4) + " USD";
  const profile = (p) =>
    [p.brand, p.name, p.concentration, p.ml + " ml"].join(" · ");
  const ch = () => document.getElementById("notaRoot");
  function mount() {
    let key = (U?.id || U?.email || "guest") + "-" + !!A;
    if (key !== session) {
      history = [];
      epoch++;
      session = key;
      sheet = [];
      campaign = null;
      tab = "analysis";
      stop = true;
      busy = false;
      ch()?.remove();
    }
    if (A || !S.nota?.enabled || ["pago", "admin", "reset"].includes(route)) {
      ch()?.remove();
      return;
    }
    if (ch() && ch().dataset.config === JSON.stringify(S.nota)) return;
    ch()?.remove();
    let div = document.createElement("div");
    div.id = "notaRoot";
    div.dataset.config = JSON.stringify(S.nota);
    document.body.append(div);
    div.innerHTML =
      button("open", glyph("asistente") + e(S.nota.name), "", "notaFloat") +
      '<section hidden id="notaChat" aria-label="Asesor de perfumes"><div class="notaHead"><b>' +
      glyph("asistente") +
      e(S.nota.name) +
      "</b>" +
      button("clear", "Limpiar") +
      button("close", "Cerrar ×") +
      '</div><div id="notaLog" role="log" aria-live="polite"></div>' +
      '<div class="notaTips">' +
      ["Un regalo", "Menos de $1500", "Mis pedidos"]
        .map((s) => button("idea", e(s), s))
        .join("") +
      "</div>" +
      box(
        "chat",
        '<label>Mensaje<textarea name="question" maxlength="700" rows="2" placeholder="Busco una fragancia para…" ></textarea></label>' +
          (S.nota.online
            ? '<label>Foto del frasco · opcional, hasta 2 MB<input type="file" name="file" accept="image/jpeg,image/png,image/webp"></label>' +
              (U
                ? tick(
                    "personal",
                    "Usar mis gustos, favoritos y compras en esta consulta",
                  )
                : "") +
              "<p>Se enviarán a OpenAI tu consulta, el contexto reciente y la foto opcional. Evita datos personales.</p>"
            : "<p>Modo básico · Búsqueda local en el catálogo.</p>"),
        "Enviar ↗",
      ) +
      "</section>";
    draw();
  }
  function draw() {
    const log = $("#notaLog");
    if (!log) return;
    log.innerHTML =
      "<p>" +
      e(S.nota.welcome) +
      "</p>" +
      history
        .map(
          ({ question, answer, products = [], orders = [], account }) =>
            '<p class="mine">' +
            e(question) +
            "</p><p>" +
            e(answer) +
            "</p>" +
            orders
              .map((o) =>
                link("pedido/" + o.id, e(o.id) + " · " + e(o.status) + " →"),
              )
              .join("") +
            (account ? link("cuenta", "Iniciar sesión →") : "") +
            products
              .map(
                (p) =>
                  '<div class="notaCard">' +
                  link("producto/" + p.sku, photo(p, "thumb")) +
                  "<div>" +
                  link(
                    "producto/" + p.sku,
                    "<strong>" + e(p.brand + " · " + p.name) + "</strong>",
                  ) +
                  "<br>" +
                  e(p.concentration) +
                  " · " +
                  p.ml +
                  " ml<br>" +
                  money(p.price) +
                  " MXN · " +
                  (p.pendingStock
                    ? "Por confirmar"
                    : p.available > 0
                      ? p.available + " disponibles"
                      : "Agotado") +
                  "<div>" +
                  (p.available > 0 ? button("cart", "＋ Bolsa", p.sku) : "") +
                  button("compare", "Comparar", p.sku) +
                  "</div></div></div>",
              )
              .join(""),
        )
        .join("") +
      (busy ? "<p>Buscando en la colección…</p>" : "");
    log.scrollTop = log.scrollHeight;
  }
  function open() {
    let w = $("#notaChat");
    if (!w) return;
    w.hidden = false;
    $(".notaFloat").hidden = true;
    draw();
    w.querySelector("textarea").focus();
  }
  function close() {
    if (ch()) {
      $("#notaChat").hidden = true;
      $(".notaFloat").hidden = false;
    }
  }
  async function ask(f) {
    if (busy) return;
    let token = epoch,
      b = new FormData(f),
      q = b.get("question").trim(),
      photo = b.get("file");
    if (!q && !photo?.size)
      throw Error("Escribe una pregunta o elige una fotografía");
    if (photo?.size > 2097152) throw Error("La fotografía supera los 2 MB");
    if (!photo?.size) b.delete("file");
    if (b.has("personal")) b.set("personal", "yes");
    b.set(
      "context",
      history
        .slice(-2)
        .map(
          (r) => r.question + " " + (r.products || []).map(profile).join(", "),
        )
        .join("\n"),
    );
    busy = true;
    draw();
    try {
      const reply = await api("nota/chat", b);
      if (token !== epoch) return;
      history.push({ question: q || "Identificar frasco", ...reply });
      history = history.slice(-10);
      f.reset();
    } finally {
      if (token === epoch) {
        busy = false;
        draw();
      }
    }
  }
  const tabs = {
    analysis: "Negocio",
    research: "Fichas",
    sheet: "Proveedores",
    marketing: "Marketing",
    settings: "Consumo y ajustes",
  };
  function dashboard() {
    let { usage, settings, connected } = A.nota;
    let active = settings.enabled && connected;
    return (
      '<section class="notaDesk"><div class="notaTop"><div><small>' +
      e(A.nota.model) +
      "</small><h3>" +
      e(settings.name) +
      " · " +
      (active
        ? "Conexión configurada"
        : settings.enabled
          ? "Modo básico"
          : "IA desactivada") +
      "</h3></div><span>" +
      usage.requests +
      " consultas · " +
      usd(usage.spent) +
      " / " +
      e(settings.budget) +
      ' USD</span></div><div class="notaTabs">' +
      Object.entries(tabs)
        .map(([k, v]) => button("tab", v, k, tab === k ? "gold" : ""))
        .join("") +
      '</div><div id="notaWork">' +
      screen() +
      "</div></section>"
    );
  }
  function screen() {
    const { settings: c, owner, usage: l, drafts } = A.nota;
    if (tab === "settings") {
      return (
        "<h3>Actividad · " +
        e(A.nota.month) +
        "</h3>" +
        tiles([
          ["Consumo estimado", usd(l.spent)],
          ["Tokens de entrada", l.input],
          ["Tokens de salida", l.output],
          ["Búsquedas web", l.searches],
          ["Errores", l.failures],
        ]) +
        table(
          ["Temas frecuentes", "Peticiones"],
          Object.entries(l.topics).sort((a, b) => b[1] - a[1]),
        ) +
        "<p>Solo se cuentan categorías. No se guardan conversaciones ni imágenes en TiDB. Las cifras son estimaciones, incluyen reservas y no reemplazan la facturación de OpenAI.</p>" +
        (owner
          ? box(
              "settings",
              tick("enabled", "Activar asistente", c.enabled) +
                field("name", "Nombre", c.name) +
                field("welcome", "Bienvenida", c.welcome, "textarea") +
                field("tone", "Estilo de conversación", c.tone) +
                '<div class="pair">' +
                [
                  ["budget", "Presupuesto al mes · USD"],
                  ["guest", "Consultas por IP al día"],
                  ["client", "Consultas por cliente al día"],
                  ["staff", "Consultas internas por administrador al día"],
                  ["margin", "Margen objetivo (%)"],
                ]
                  .map(([k, label]) => field(k, label, c[k], "number", true))
                  .join("") +
                "</div>",
              "Guardar ajustes",
            )
          : "Solo el propietario puede modificar estos límites.")
      );
    }
    if (tab === "research") {
      const list = A.products.filter((x) => x.status !== "Archivado");
      return (
        "<h3>Investigación con fuentes</h3><p>Los cambios se guardan como propuestas privadas. Cada búsqueda consume saldo. Deja esta pestaña abierta durante el lote. Se omiten las fichas completas y las propuestas pendientes.</p>" +
        button("audit", "Detectar duplicados y datos faltantes") +
        '<div id="notaAudit"></div><label>Buscar producto por SKU o nombre<input id="notaFind" placeholder="Ej. LTN-0001"></label><label>Presentación<select id="notaSku">' +
        list
          .map(
            (p) =>
              '<option value="' +
              e(p.sku) +
              '">' +
              e(p.sku + " · " + profile(p)) +
              "</option>",
          )
          .join("") +
        "</select></label>" +
        '<div class="wrap">' +
        button("one", "Investigar ficha", "", "gold") +
        button("batch", "Siguientes 5", "5") +
        button("batch", "Siguientes 20", "20") +
        button("batch", "Todos los pendientes", String(list.length)) +
        button("stop", "Detener") +
        '</div><p id="notaStatus" role="status"></p><div id="notaDrafts">' +
        draftList() +
        "</div>"
      );
    }
    if (tab === "sheet")
      return (
        "<h3>Catálogo de proveedor</h3><p>CSV o XLSX, primera hoja, hasta 2,500 filas y 3 MB. Revisa los campos y guarda cada ficha de forma individual. El inventario del proveedor no se suma a tus existencias.</p>" +
        box(
          "sheet",
          '<input required type="file" name="file" accept=".xlsx,.csv">' +
            tick(
              "auto",
              "Enviar solo los encabezados a OpenAI para identificar columnas",
            ),
          "Interpretar archivo",
        ) +
        '<div id="notaRows"></div>'
      );
    return (
      "<h3>" +
      (tab === "analysis" ? "Consulta tu negocio" : "Estudio de campañas") +
      "</h3><p>El análisis usa cifras agregadas del periodo. No incluyas datos personales ni contraseñas. Las propuestas requieren tu aprobación.</p>" +
      box(
        "analysis",
        '<label>Periodo<select name="period"><option value="30">Últimos 30 días</option><option value="1">Hoy</option><option value="semana">Esta semana</option><option value="mes">Este mes</option><option value="7">Últimos 7 días</option><option value="90">Últimos 90 días</option><option value="365">Últimos 365 días</option></select></label>' +
          field(
            "question",
            "Pregunta o instrucciones",
            tab === "marketing"
              ? "Prepara una campaña para regalar perfumes con un descuento rentable."
              : "¿Qué productos debería reponer y cómo evolucionan los márgenes?",
            "textarea",
            true,
          ),
        tab === "analysis" ? "Analizar" : "Preparar propuesta",
      ) +
      '<div id="notaResult"></div>'
    );
  }
  function draftList() {
    const drafts = Object.values(A.nota.drafts);
    return (
      "<h3>Por revisar · " +
      drafts.length +
      "</h3>" +
      drafts
        .map((x) =>
          button(
            "review",
            e(
              x.sku +
                " · " +
                (A.products.find((p) => p.sku === x.sku)?.name || ""),
            ),
            x.sku,
          ),
        )
        .join("")
    );
  }
  function preview(sku) {
    const draft = A.nota.drafts[sku],
      p = A.products.find((x) => x.sku === sku);
    modal(
      "<small>" +
        e(sku) +
        "</small><h2>" +
        e(profile(p)) +
        "</h2><p>Contrasta la edición y las notas antes de aprobar. Deja en blanco los campos que quieras conservar.</p>" +
        draft.sources
          .map(
            (s) =>
              '<p><a target="_blank" rel="noopener noreferrer" href="' +
              e(s.url) +
              '">' +
              e(s.title) +
              " ↗</a></p>",
          )
          .join("") +
        box(
          "review",
          hidden("sku", sku) +
            Object.entries(draft.values)
              .map(
                ([k, v]) =>
                  "<p>Actual · " +
                  e(p[k] || "Sin datos") +
                  "</p>" +
                  field(
                    k,
                    pFields[k] || "Descripción",
                    v,
                    k === "description" ? "textarea" : "text",
                  ),
              )
              .join("") +
            button("discard", "Descartar", sku),
          "Aprobar y publicar",
        ),
      true,
    );
  }
  async function research(n) {
    if (running) return;
    const selected = $("#notaSku").value;
    const todo = A.products
      .filter(
        (p) =>
          p.status !== "Archivado" &&
          !A.nota.drafts[p.sku] &&
          (n === 1
            ? p.sku === selected
            : !p.family ||
              !p.description ||
              !p.seo ||
              !(p.top || p.heart || p.base)),
      )
      .slice(0, n);
    if (!todo.length) {
      $("#notaStatus").textContent = n === 1
        ? selected ? "Esta ficha ya tiene una propuesta pendiente de revisión." : "Selecciona un perfume para investigar."
        : "No quedan fichas incompletas sin propuesta.";
      return;
    }
    const stats = A.nota;
    if (!stats.connected || !stats.settings.enabled)
      throw Error("Primero conecta y activa OpenAI");
    if (
      !confirm(
        "¿Investigar " +
          todo.length +
          " fichas con búsquedas de pago? Presupuesto disponible estimado: " +
          usd(stats.settings.budget - stats.usage.spent) +
          ". Puedes detener el lote entre fichas.",
      )
    )
      return;
    running = true;
    stop = false;
    let done = 0,
      failed = [];
    let status = $("#notaStatus"),
      drafts = $("#notaDrafts");
    try {
      for (const p of todo) {
        if (stop || !status.isConnected) break;
        status.textContent =
          "Investigando " +
          p.sku +
          " · " +
          (done + failed.length + 1) +
          " de " +
          todo.length;
        try {
          let draft = await api("nota/research", { sku: p.sku });
          if (!status.isConnected) break;
          A.nota.drafts[p.sku] = draft;
          done++;
          drafts.innerHTML = draftList();
        } catch (err) {
          if (!err.message.includes("citas verificables")) throw err;
          failed.push(p.sku);
        }
        if (done + failed.length < todo.length && !stop)
          await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    } finally {
      running = false;
      status.textContent =
        (done === 1 ? "1 propuesta guardada. " : done + " propuestas guardadas. ") +
        (failed.length
          ? "Sin evidencia suficiente: " + failed.join(", ")
          : "") +
        " Actualiza la vista para consultar el consumo.";
    }
  }
  function analysis(r) {
    const x = r.report,
      rows = (a) =>
        table(
          [
            "Producto",
            "Venta",
            "Costo",
            "Stock",
            "Vendidos",
            "Margen unitario",
            "Precio sugerido",
          ],
          a.map((p) => [
            p.perfume,
            money(p.precio),
            p.costo ? money(p.costo) : "Falta",
            p.disponibles ?? "Por confirmar",
            p.vendidos,
            p.margen == null ? "—" : money(p.margen),
            p.precioObjetivo ? money(p.precioObjetivo) : "—",
          ]),
        );
    let html =
      "<h3>Informe · " +
      e(x.desde) +
      " al " +
      e(x.hasta) +
      '</h3><p class="notaText">' +
      e(r.answer) +
      "</p>";
    if (r.subject) {
      campaign = r;
      html +=
        Object.entries({
          subject: "Asunto",
          email: "Correo",
          instagram: "Instagram",
          facebook: "Facebook",
          whatsapp: "WhatsApp",
        })
          .map(
            ([k, l]) =>
              "<h3>" +
              l +
              '</h3><p class="notaText">' +
              e(r[k]) +
              "</p>" +
              button("copy", "Copiar", k),
          )
          .join("") +
        "<p>Propuesta de cupón · " +
        e(r.code) +
        " · " +
        e(r.percent) +
        "%</p>" +
        button("prepare", "Revisar cupón y correo en Marketing");
    }
    return (
      html +
      tiles([
        ["Cobros", money(x.cobrosMXN)],
        [
          "Resultado estimado",
          x.resultadoEstimado === null
            ? "Faltan costos"
            : money(x.resultadoEstimado),
        ],
        ["Inventario con costo", money(x.valorInventarioConCosto)],
        ["Por confirmar", x.porConfirmar],
      ]) +
      "<p>Resultado = cobros − costo de mercancía − gastos capturados. Revisa los costos de envío e impuestos antes de interpretarlo como utilidad.</p>" +
      toggleForm(
        "Productos consultados · margen objetivo " + x.margenObjetivo + "%",
        rows(x.consulta),
      ) +
      toggleForm("Reponer", rows(x.reposicion)) +
      toggleForm(
        "Sin ventas · " + x.sinVenta + " (muestra)",
        rows(x.ejemplosSinVenta),
      ) +
      toggleForm("Selección por margen", rows(x.campana)) +
      toggleForm("Más vendidos", table(["SKU", "Unidades"], x.masVendidos)) +
      toggleForm(
        "Margen antes de descuentos",
        table(
          ["Marca", "Margen de mercancía"],
          x.margenPorMarcaAntesDeDescuentos.map(([brand, v]) => [
            brand,
            money(v),
          ]),
        ),
      ) +
      toggleForm(
        "Clientes frecuentes · solo en el panel",
        table(
          ["Cliente", "Pedidos"],
          r.frequent.map((x) => [x.cliente, x.compras]),
        ),
      )
    );
  }
  function reviewRow(i) {
    const row = sheet[i],
      p = A.products.find((x) => x.sku === row.match);
    if (
      row.conflict &&
      !confirm("Hay posibles duplicados. ¿Abrir para revisión?")
    )
      return;
    const { stock, ...data } = row.data;
    if (p) delete data.sku;
    const suggested = {
      ...p,
      ...data,
      sku: p?.sku || "",
      stock: p?.stock || 0,
      pendingStock: p?.pendingStock ?? true,
      status: p?.status || "Borrador",
      low: p?.low ?? 3,
      promo: p?.promo || 0,
    };
    editProduct(suggested);
    if (data.cost !== undefined)
      drawer.querySelector("[name=cost]").closest("details").open = true;
    if (!p && data.sku) drawer.querySelector("[name=sku]").value = data.sku;
  }
  function auditRows(r) {
    const labels = { ...pFields, description: "Descripción" };
    return (
      "<h3>" +
      r.duplicates.length +
      " posibles duplicados</h3>" +
      table(["SKU", "Coincide con"], r.duplicates) +
      "<details><summary>" +
      r.missing.length +
      " fichas incompletas</summary>" +
      table(
        ["SKU", "Por completar"],
        r.missing.map((x) => [
          x.sku,
          x.absent.map((k) => labels[k]).join(", "),
        ]),
      ) +
      "</details>"
    );
  }
  async function submit(f) {
    const b = Object.fromEntries(new FormData(f)),
      a = f.dataset.nota;
    if (a === "chat") return ask(f);
    if (a === "settings") {
      await api("nota/settings", { ...b, enabled: !!b.enabled });
      await render(false);
      toast("Configuración guardada");
    }
    if (a === "analysis") {
      const el = $("#notaResult");
      el.textContent = "Preparando análisis…";
      try {
        const r = await api("nota/analysis", { ...b, mode: tab });
        if (el.isConnected) el.innerHTML = analysis(r);
      } catch (err) {
        el.textContent = err.message;
      }
    }
    if (a === "review") {
      const { sku, ...values } = b;
      if (confirm("¿Publicar los campos revisados de " + sku + "?")) {
        await api("nota/review", { sku, values, accept: true });
        await render(false);
        toast("Ficha publicada");
      }
    }
    if (a === "sheet") {
      const data = new FormData(f);
      if (b.auto) data.set("auto", "yes");
      const r = await api("nota/sheet", data);
      sheet = r.rows;
      $("#notaRows").innerHTML =
        "<p>" +
        e(
          r.mapping.map(([k, v]) => v + " → " + (pFields[k] || k)).join(" · "),
        ) +
        "</p><h3>" +
        sheet.length +
        " filas</h3>" +
        table(
          ["Producto", "SKU", "Costo", "Venta", "Stock proveedor", "Acción"],
          sheet.map(({ data: x, match, conflict }, i) => [
            e([x.brand, x.name, x.ml].filter(Boolean).join(" ")),
            e(match || x.sku || "—"),
            e(x.cost ?? "—"),
            e(x.price ?? "—"),
            e(x.stock ?? "—"),
            button(
              "row",
              conflict
                ? "Ver conflicto"
                : match
                  ? "Revisar edición"
                  : "Crear borrador",
              i,
            ),
          ]),
          true,
        );
    }
  }
  async function action(key, v) {
    switch (key) {
      case "open":
        return open();
      case "close":
        return close();
      case "clear":
        history = [];
        epoch++;
        busy = false;
        draw();
        return;
      case "idea":
        $("#notaChat textarea").value = v;
        $("#notaChat textarea").focus();
        return;
      case "compare":
        if (!compare.includes(v)) {
          if (compare.length >= 4)
            throw Error("Ya hay cuatro perfumes seleccionados");
          compare.push(v);
          save("compare", compare);
        }
        close();
        go("comparar");
        return;
      case "cart": {
        let latest = (await api("state")).products.find((x) => x.sku === v);
        if (!latest?.available)
          throw Error("Ya no hay existencias confirmadas");
        if (
          confirm(
            "¿Añadir " +
              profile(latest) +
              " por " +
              money(price(latest)) +
              " MXN?",
          )
        ) {
          P = P.map((x) => (x.sku === v ? latest : x));
          change(v, 1);
          close();
          modal(bag(true));
        }
        return;
      }
      case "tab":
        if (running) throw Error("Detén el lote antes de cambiar de sección");
        tab = v;
        return render(false);
      case "audit":
        $("#notaAudit").innerHTML = auditRows(await api("nota/audit"));
        return;
      case "row":
        return reviewRow(+v);
      case "review":
        return preview(v);
      case "discard":
        if (confirm("¿Descartar la propuesta?")) {
          await api("nota/review", { sku: v, accept: false });
          await render(false);
        }
        return;
      case "one":
        return research(1);
      case "batch":
        return research(+v);
      case "stop":
        if (!running) return toast("No hay una investigación en curso");
        stop = true;
        toast("Se detendrá después de la ficha actual");
        return;
      case "copy":
        await navigator.clipboard.writeText(campaign[v]);
        toast("Texto copiado");
        return;
      case "prepare": {
        if (
          !confirm(
            "¿Pasar la propuesta a los formularios de Marketing? No se enviará ni activará nada.",
          )
        )
          return;
        const copy = campaign;
        location.hash = "admin/marketing";
        for (let attempt = 0; attempt < 60; attempt++) {
          await new Promise((r) => setTimeout(r, 150));
          let coupon = $('form[data-form="coupon"]'),
            mail = $('form[data-form="campaign"]');
          if (!coupon || !mail) continue;
          coupon.elements.code.value = copy.code;
          coupon.elements.value.value = copy.percent;
          coupon.elements.campaign.value = copy.subject;
          mail.elements.subject.value = copy.subject;
          mail.elements.message.value = copy.email;
          for (const f of [coupon, mail]) {
            f.closest("details").open = true;
            f.elements[0].dispatchEvent(new Event("input", { bubbles: true }));
          }
          toast("Revisa ambos formularios antes de confirmar");
          return;
        }
        throw Error("Abre Marketing y copia la propuesta manualmente");
      }
    }
  }
  document.addEventListener("input", (ev) => {
    if (ev.target.id !== "notaFind") return;
    let s = $("#notaSku");
    s.innerHTML = A.products
      .filter(
        (x) =>
          x.status !== "Archivado" &&
          norm(x.sku + " " + profile(x)).includes(norm(ev.target.value)),
      )
      .map(
        (p) =>
          '<option value="' +
          e(p.sku) +
          '">' +
          e(p.sku + " · " + profile(p)) +
          "</option>",
      )
      .join("");
  });
  document.addEventListener(
    "click",
    async (ev) => {
      if (ev.target.closest("#notaChat a")) close();
      const b = ev.target.closest("[data-n]");
      if (!b) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      b.disabled = true;
      try {
        await action(b.dataset.n, b.dataset.value);
      } catch (err) {
        toast(err.message);
      } finally {
        b.disabled = false;
      }
    },
    true,
  );
  document.addEventListener(
    "submit",
    async (ev) => {
      const f = ev.target;
      if (!f.dataset.nota) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      let btn = f.querySelector('button[type="submit"]');
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        await submit(f);
      } catch (err) {
        toast(err.message);
      } finally {
        btn.disabled = false;
      }
    },
    true,
  );
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") close();
  });
  return { mount, open, dashboard };
})();
