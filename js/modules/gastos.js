// ============================================================
// modules/gastos.js — Gastos y compras (módulo 2 de requerimientos)
//
// Qué hace:
//  - Lista los gastos del mes elegido con filtros (socio, categoría,
//    proveedor, estado, mostrar anulados).
//  - Alta rápida: monto, concepto, categoría y listo; lo demás es opcional.
//  - Detalle de artículos comprados (qué se compró, cantidad, precio).
//  - Editar y anular (nunca borrar). Las reglas de Firestore deciden
//    en el servidor quién puede; aquí solo se esconden botones.
//
// Pendiente (dudas abiertas): foto del ticket (duda 8, requiere Storage).
// ============================================================

import { esc } from "../utils/html.js";
import { pesosACentavos, leerCantidad, formatoMXN, sumar } from "../utils/dinero.js";
import { hoyISO, mesActual, rangoMes, nombreMes, mesValido, fechaValida } from "../utils/fechas.js";
import { reportarError, mostrarAviso } from "../utils/errores.js";
import { esperarEscritura } from "../utils/red.js";
import { listarSocios, iniciales } from "../data/socios.js";
import { listar, crear, mapaNombres } from "../data/catalogos.js";
import {
  listarGastosRango, listarItems, crearGasto, actualizarGasto, anularGasto,
  FORMAS_PAGO, ESTADOS, PAGADO_POR, MONTO_MAX_CENTAVOS, subtotal,
} from "../data/gastos.js";

// Estado del módulo mientras está en pantalla.
const st = {
  uid: null, // si entra otro usuario, filtros y mes se reinician
  mes: mesActual(),
  mesElegido: false, // false = seguir al mes actual (la PWA puede quedar abierta días)
  tk: 0, // turno de consulta: descarta respuestas viejas que lleguen tarde
  filtros: { socio: "", categoria: "", proveedor: "", estado: "", anulados: false },
  gastos: [],
};

export async function renderGastos(container, sesion) {
  if (st.uid !== sesion.user.uid) {
    st.uid = sesion.user.uid;
    st.mesElegido = false;
    st.filtros = { socio: "", categoria: "", proveedor: "", estado: "", anulados: false };
    st.gastos = [];
  }
  if (!st.mesElegido) st.mes = mesActual();
  // refrescar: así un socio ve la categoría nueva sin recargar la página.
  const [socios, categorias, proveedores] = await Promise.all([
    listarSocios({ refrescar: true }),
    listar("categorias", { refrescar: true }),
    listar("proveedores", { refrescar: true }),
  ]);
  const ctx = { container, sesion, socios, categorias, proveedores };

  container.innerHTML = `
    <div class="vista-head">
      <h2 class="titulo">Gastos y compras</h2>
      <button class="btn-primary btn-auto" id="btn-nuevo">+ Nuevo gasto</button>
    </div>
    <div id="form-slot"></div>
    <div class="filtros">
      <label class="field"><span>Mes</span><input type="month" id="f-mes" value="${st.mes}" placeholder="AAAA-MM" pattern="\\d{4}-\\d{2}" /></label>
      <label class="field"><span>Socio</span><select id="f-socio">
        <option value="">Todos</option>
        ${socios.map((s) => `<option value="${esc(s.id)}">${esc(s.nombre)}</option>`).join("")}
      </select></label>
      <label class="field"><span>Categoría</span><select id="f-categoria">
        <option value="">Todas</option>
        ${categorias.map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join("")}
      </select></label>
      <label class="field"><span>Proveedor</span><select id="f-proveedor">
        <option value="">Todos</option>
        ${proveedores.map((p) => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join("")}
      </select></label>
      <label class="field"><span>Estado</span><select id="f-estado">
        <option value="">Todos</option>
        ${ESTADOS.map((e) => `<option>${e}</option>`).join("")}
      </select></label>
      <label class="check"><input type="checkbox" id="f-anulados" /> Ver anulados</label>
    </div>
    <div id="resumen" class="resumen"></div>
    <div id="lista" class="lista"></div>
  `;

  if (!categorias.some((c) => c.activo)) {
    container.querySelector("#form-slot").innerHTML = `
      <p class="nota">Aún no hay categorías. ${sesion.perfil.rol === "admin"
        ? `Créalas en <a href="#/catalogos">Catálogos</a>.`
        : "Pide al administrador que las dé de alta."}</p>`;
  }

  // Restaurar filtros elegidos antes
  for (const k of ["socio", "categoria", "proveedor", "estado"]) {
    container.querySelector(`#f-${k}`).value = st.filtros[k];
  }
  container.querySelector("#f-anulados").checked = st.filtros.anulados;

  container.querySelector("#f-mes").addEventListener("change", async (e) => {
    // Firefox y Safari de escritorio muestran un campo de texto en lugar del
    // selector de mes: se valida el formato antes de consultar.
    const valor = e.target.value.trim();
    if (valor && !mesValido(valor)) {
      ctx.container.querySelector("#lista").innerHTML = `<p class="error-text">Escribe el mes como AAAA-MM (ej. 2026-12).</p>`;
      ctx.container.querySelector("#resumen").innerHTML = "";
      return;
    }
    st.mes = valor || mesActual();
    st.mesElegido = Boolean(valor) && st.mes !== mesActual();
    await cargar(ctx);
  });
  for (const k of ["socio", "categoria", "proveedor", "estado"]) {
    container.querySelector(`#f-${k}`).addEventListener("change", (e) => {
      st.filtros[k] = e.target.value;
      pintarLista(ctx);
    });
  }
  container.querySelector("#f-anulados").addEventListener("change", (e) => {
    st.filtros.anulados = e.target.checked;
    pintarLista(ctx);
  });
  container.querySelector("#btn-nuevo").addEventListener("click", () => abrirFormulario(ctx));

  await cargar(ctx);
}

async function cargar(ctx) {
  const lista = ctx.container.querySelector("#lista");
  lista.innerHTML = `<div class="cargando">Cargando gastos…</div>`;
  const tk = ++st.tk;
  try {
    const { inicio, fin } = rangoMes(st.mes);
    const gastos = await listarGastosRango(inicio, fin);
    if (tk !== st.tk) return; // llegó tarde: ya se pidió otro mes
    st.gastos = gastos;
    pintarLista(ctx);
  } catch (err) {
    if (tk !== st.tk) return;
    lista.innerHTML = `<p class="error-text">No se pudieron cargar los gastos.</p>`;
    reportarError(err, "gastos.cargar");
  }
}

function filtrados() {
  const f = st.filtros;
  return st.gastos.filter((g) =>
    (f.anulados || !g.anulado)
    && (!f.socio || g.socioId === f.socio)
    && (!f.categoria || g.categoriaId === f.categoria)
    && (!f.proveedor || g.proveedorId === f.proveedor)
    && (!f.estado || g.estado === f.estado));
}

function pintarLista(ctx) {
  const { container, socios, categorias, proveedores } = ctx;
  const nomCat = mapaNombres(categorias);
  const nomProv = mapaNombres(proveedores);
  const socioPorId = Object.fromEntries(socios.map((s) => [s.id, s]));
  const lista = filtrados();
  const vigentes = lista.filter((g) => !g.anulado);

  container.querySelector("#resumen").innerHTML = `
    <span>${esc(nombreMes(st.mes))}</span>
    <span>${vigentes.length} gasto(s)</span>
    <strong>${formatoMXN(sumar(vigentes))}</strong>`;

  if (!lista.length) {
    container.querySelector("#lista").innerHTML = `<p class="vacio">No hay gastos con estos filtros.</p>`;
    return;
  }

  container.querySelector("#lista").innerHTML = lista.map((g) => {
    const s = socioPorId[g.socioId];
    return `
      <article class="gasto ${g.anulado ? "anulado" : ""}" data-id="${esc(g.id)}">
        <span class="avatar" style="--c:${esc(s?.color || "#666")}" title="${esc(s?.nombre || "")}">${esc(iniciales(s?.nombre) || "?")}</span>
        <div class="gasto-info">
          <strong>${esc(g.concepto)}</strong>
          <small>${esc(g.fechaGasto)} · ${esc(nomCat[g.categoriaId] || "Sin categoría")}${g.proveedorId ? " · " + esc(nomProv[g.proveedorId] || "") : ""}${g.itemsCount ? ` · ${g.itemsCount} artículo(s)` : ""}</small>
        </div>
        <div class="gasto-monto">
          <strong>${formatoMXN(g.montoCentavos)}</strong>
          ${g.anulado
            ? `<span class="etiqueta">✕ Anulado</span>`
            : `<span class="etiqueta ${g.estado === "Pagado" ? "ok" : "pend"}">${g.estado === "Pagado" ? "✓" : "⏳"} ${esc(g.estado)}</span>`}
        </div>
      </article>`;
  }).join("");

  container.querySelectorAll(".gasto").forEach((el) => {
    el.addEventListener("click", () => abrirDetalle(ctx, st.gastos.find((g) => g.id === el.dataset.id)));
  });
}

// ---------------- Formulario (alta y edición) ----------------
function abrirFormulario(ctx, gasto = null) {
  const { container, sesion, socios, categorias, proveedores } = ctx;
  const esAdmin = sesion.perfil.rol === "admin";
  const editando = Boolean(gasto);
  const g = gasto || {
    socioId: sesion.user.uid, fechaGasto: hoyISO(), formaPago: "Efectivo",
    pagadoPor: "caja_comun", estado: "Pagado",
  };
  const opts = (lista, sel) => lista.filter((x) => x.activo !== false || x.id === sel)
    .map((x) => `<option value="${esc(x.id)}" ${x.id === sel ? "selected" : ""}>${esc(x.nombre)}</option>`).join("");

  const slot = container.querySelector("#form-slot");
  slot.innerHTML = `
    <form id="form-gasto" class="card form-gasto" novalidate>
      <h3>${editando ? "Editar gasto" : "Nuevo gasto"}</h3>
      <div class="grid-2">
        <label class="field"><span>Monto (MXN) *</span>
          <input id="g-monto" inputmode="decimal" required placeholder="0.00"
            value="${editando ? (g.montoCentavos / 100).toFixed(2) : ""}" /></label>
        <label class="field"><span>Concepto *</span>
          <input id="g-concepto" required maxlength="120" value="${esc(g.concepto || "")}" placeholder="Ej. Guantes de nitrilo" /></label>
        <label class="field"><span>Categoría *</span>
          <select id="g-categoria" required><option value="">Elige…</option>${opts(categorias, g.categoriaId)}</select></label>
        <label class="field"><span>Fecha *</span>
          <input type="date" id="g-fecha" required value="${esc(g.fechaGasto)}" /></label>
      </div>

      <details ${editando ? "open" : ""}>
        <summary>Más datos (opcional)</summary>
        <div class="grid-2">
          ${esAdmin ? `<label class="field"><span>Socio que gastó</span>
            <select id="g-socio">${socios.filter((s) => s.activo || s.id === g.socioId).map((s) =>
              `<option value="${esc(s.id)}" ${s.id === g.socioId ? "selected" : ""}>${esc(s.nombre)}${s.activo ? "" : " (inactivo)"}</option>`).join("")}</select></label>` : ""}
          <label class="field"><span>Proveedor</span>
            <select id="g-proveedor"><option value="">Sin proveedor</option>${opts(proveedores, g.proveedorId)}
              <option value="__nuevo">+ Agregar proveedor…</option></select></label>
          <label class="field" id="g-prov-nuevo-wrap" hidden><span>Nombre del proveedor nuevo</span>
            <input id="g-prov-nuevo" maxlength="80" /></label>
          <label class="field"><span>Forma de pago</span>
            <select id="g-forma">${FORMAS_PAGO.map((f) => `<option ${f === g.formaPago ? "selected" : ""}>${f}</option>`).join("")}</select></label>
          <label class="field"><span>¿Con qué dinero se pagó?</span>
            <select id="g-pagadopor">${Object.entries(PAGADO_POR).map(([k, v]) =>
              `<option value="${k}" ${k === g.pagadoPor ? "selected" : ""}>${v}</option>`).join("")}</select></label>
          <label class="field"><span>Estado</span>
            <select id="g-estado">${ESTADOS.map((e) => `<option ${e === g.estado ? "selected" : ""}>${e}</option>`).join("")}</select></label>
          <label class="field"><span>Vence (si está pendiente)</span>
            <input type="date" id="g-vence" value="${esc(g.fechaVencimiento || "")}" /></label>
        </div>
        <label class="field"><span>Notas</span><textarea id="g-notas" maxlength="500" rows="2">${esc(g.notas || "")}</textarea></label>
      </details>

      ${editando ? "" : `
      <details>
        <summary>¿Qué se compró? (artículos, opcional)</summary>
        <div id="items"></div>
        <button type="button" class="btn-ghost" id="btn-item">+ Agregar artículo</button>
        <p class="nota" id="items-total"></p>
      </details>`}

      <p id="g-error" class="error-text" hidden></p>
      <div class="acciones">
        <button type="button" class="btn-ghost" id="g-cancelar">Cancelar</button>
        <button type="submit" class="btn-primary btn-auto" id="g-guardar">${editando ? "Guardar cambios" : "Guardar gasto"}</button>
      </div>
    </form>`;

  const $ = (sel) => slot.querySelector(sel);
  $("#g-proveedor").addEventListener("change", (e) => {
    $("#g-prov-nuevo-wrap").hidden = e.target.value !== "__nuevo";
  });
  $("#g-cancelar").addEventListener("click", () => { slot.innerHTML = ""; });

  if (!editando) {
    const agregarItem = () => {
      const fila = document.createElement("div");
      fila.className = "item-fila";
      fila.innerHTML = `
        <input class="i-desc" placeholder="Descripción" maxlength="120" />
        <input class="i-cant" inputmode="decimal" placeholder="Cant." value="1" />
        <input class="i-precio" inputmode="decimal" placeholder="Precio unit." />
        <button type="button" class="btn-ghost i-quitar" aria-label="Quitar artículo">✕</button>`;
      fila.querySelector(".i-quitar").addEventListener("click", () => { fila.remove(); totalItems(); });
      fila.querySelectorAll("input").forEach((i) => i.addEventListener("input", totalItems));
      $("#items").appendChild(fila);
    };
    const totalItems = () => {
      const { items } = leerItems(slot);
      const total = items.reduce((a, it) => a + subtotal(it), 0);
      $("#items-total").textContent = items.length ? `Suma de artículos: ${formatoMXN(total)}` : "";
    };
    $("#btn-item").addEventListener("click", agregarItem);
  }

  $("#form-gasto").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("#g-error");
    err.hidden = true;

    const monto = pesosACentavos($("#g-monto").value);
    const concepto = $("#g-concepto").value.trim();
    const categoriaId = $("#g-categoria").value;
    const fechaGasto = $("#g-fecha").value;
    const problemas = [];
    if (!monto) problemas.push("monto válido, con punto para centavos (ej. 1,250.50)");
    else if (monto > MONTO_MAX_CENTAVOS) problemas.push(`un monto menor a ${formatoMXN(MONTO_MAX_CENTAVOS)}`);
    if (!concepto) problemas.push("concepto");
    if (!categoriaId) problemas.push("categoría");
    if (!fechaValida(fechaGasto)) problemas.push("fecha válida (AAAA-MM-DD)");
    const { items, invalidos } = editando ? { items: [], invalidos: 0 } : leerItems(slot);
    if (invalidos) problemas.push("artículos completos (descripción, cantidad y precio)");
    const vence = $("#g-vence").value;
    if (vence && !fechaValida(vence)) problemas.push("fecha de vencimiento válida (AAAA-MM-DD)");
    if (items.some((it) => !Number.isSafeInteger(subtotal(it)) || subtotal(it) > MONTO_MAX_CENTAVOS)) {
      problemas.push(`artículos con subtotal menor a ${formatoMXN(MONTO_MAX_CENTAVOS)}`);
    }
    if (vence && fechaGasto && vence < fechaGasto && $("#g-estado").value === "Pendiente") problemas.push("fecha de vencimiento igual o posterior a la del gasto");
    if (problemas.length) {
      err.textContent = `Falta: ${problemas.join(", ")}.`;
      err.hidden = false;
      return;
    }
    if (items.length) {
      const sumaItems = items.reduce((acc, it) => acc + subtotal(it), 0);
      if (sumaItems !== monto && !confirm(`La suma de artículos (${formatoMXN(sumaItems)}) no coincide con el monto (${formatoMXN(monto)}). ¿Guardar así?`)) return;
    }

    const btn = $("#g-guardar");
    btn.disabled = true;
    btn.textContent = "Guardando…";
    try {
      const lento = () => {
        btn.textContent = "Sin conexión… reintentando";
        // Mensaje fijo en el formulario (el aviso flotante se oculta a los 8 s).
        // Alta: va en cola y se envía sola. Edición: es transacción y necesita red.
        err.textContent = editando
          ? "Sin conexión: el cambio AÚN NO se guarda. Si no regresa la señal, se cancelará y podrás reintentar."
          : "Sin conexión: el gasto AÚN NO se guarda. No cierres la app; se enviará solo al volver la señal.";
        err.hidden = false;
        mostrarAviso("Sin conexión: el gasto AÚN NO se guarda. No cierres la app.");
      };
      let proveedorId = $("#g-proveedor").value;
      if (proveedorId === "__nuevo") {
        const nombre = $("#g-prov-nuevo").value.trim();
        proveedorId = nombre ? await esperarEscritura(() => crear("proveedores", nombre), lento) : "";
        if (proveedorId) {
          // Si el gasto falla después, al reintentar se reutiliza este proveedor
          // en lugar de crearlo otra vez.
          const sel = $("#g-proveedor");
          sel.insertAdjacentHTML("afterbegin", `<option value="${esc(proveedorId)}">${esc(nombre)}</option>`);
          sel.value = proveedorId;
          $("#g-prov-nuevo-wrap").hidden = true;
          ctx.proveedores = [...ctx.proveedores, { id: proveedorId, nombre, activo: true }];
        }
      }
      const datos = {
        socioId: esAdmin ? $("#g-socio").value : (editando ? g.socioId : sesion.user.uid),
        concepto,
        categoriaId,
        montoCentavos: monto,
        fechaGasto,
        formaPago: $("#g-forma").value,
        pagadoPor: $("#g-pagadopor").value,
        estado: $("#g-estado").value,
        notas: $("#g-notas").value.trim(),
        // Un gasto pagado ya no vence: se limpia para que no salga en "pendientes".
        fechaVencimiento: $("#g-estado").value === "Pendiente" ? ($("#g-vence").value || null) : null,
      };
      if (proveedorId) datos.proveedorId = proveedorId;
      else if (editando && g.proveedorId) datos.proveedorId = ""; // quitar proveedor

      if (editando) {
        await esperarEscritura(() => actualizarGasto(g, datos, sesion.user.uid), lento);
      } else {
        await esperarEscritura(() => crearGasto(datos, items, sesion.user.uid), lento);
        st.mes = fechaGasto.slice(0, 7); // brincar al mes del gasto recién creado
        container.querySelector("#f-mes").value = st.mes;
      }
      slot.innerHTML = `<p class="nota ok">✓ Gasto guardado.</p>`;
      await cargar(ctx);
    } catch (e2) {
      btn.disabled = false;
      btn.textContent = editando ? "Guardar cambios" : "Guardar gasto";
      err.textContent = e2?.code === "permission-denied"
        ? "No tienes permiso para guardar este gasto (o cambió mientras lo editabas). Cierra y vuelve a abrirlo."
        : ["sin-conexion", "unavailable", "failed-precondition"].includes(e2?.code)
          ? "Sin conexión. El gasto NO se guardó: conéctate e intenta de nuevo."
          : e2?.code === "not-found"
            ? "Ese gasto ya no existe."
            : "No se pudo guardar. Revisa tu conexión e intenta de nuevo.";
      err.hidden = false;
      reportarError(e2, editando ? "gastos.editar" : "gastos.crear", "El gasto NO se guardó.");
    }
  });

  $("#g-monto").focus();
  slot.scrollIntoView({ behavior: "smooth", block: "start" });
}

function leerItems(slot) {
  let invalidos = 0;
  const items = [];
  slot.querySelectorAll(".item-fila").forEach((f) => {
    const descripcion = f.querySelector(".i-desc").value.trim();
    const cantidad = leerCantidad(f.querySelector(".i-cant").value);
    const precio = pesosACentavos(f.querySelector(".i-precio").value);
    const vacia = !descripcion && !f.querySelector(".i-precio").value.trim();
    if (vacia) return;
    if (!descripcion || cantidad === null || precio === null) { invalidos++; return; }
    items.push({ descripcion, cantidad, precioUnitarioCentavos: precio });
  });
  return { items, invalidos };
}

// ---------------- Detalle, editar, anular ----------------
async function abrirDetalle(ctx, g) {
  const { container, sesion, socios, categorias, proveedores } = ctx;
  if (!g) return;
  const esAdmin = sesion.perfil.rol === "admin";
  const puedeEditar = !g.anulado && (esAdmin || g.socioId === sesion.user.uid);
  const socio = socios.find((s) => s.id === g.socioId);
  const slot = container.querySelector("#form-slot");

  slot.innerHTML = `<div class="card"><div class="cargando">Cargando detalle…</div></div>`;
  slot.scrollIntoView({ behavior: "smooth", block: "start" });
  let items = [];
  try {
    if (g.itemsCount) items = await listarItems(g.id);
  } catch (err) {
    reportarError(err, "gastos.items");
  }

  slot.innerHTML = `
    <div class="card detalle">
      <h3>${esc(g.concepto)}</h3>
      <dl>
        <dt>Monto</dt><dd>${formatoMXN(g.montoCentavos)}</dd>
        <dt>Socio</dt><dd>${esc(socio?.nombre || g.socioId)}</dd>
        <dt>Fecha</dt><dd>${esc(g.fechaGasto)}</dd>
        <dt>Categoría</dt><dd>${esc(mapaNombres(categorias)[g.categoriaId] || "—")}</dd>
        <dt>Proveedor</dt><dd>${esc(mapaNombres(proveedores)[g.proveedorId] || "—")}</dd>
        <dt>Forma de pago</dt><dd>${esc(g.formaPago)}</dd>
        <dt>Pagado con</dt><dd>${esc(PAGADO_POR[g.pagadoPor] || g.pagadoPor)}</dd>
        <dt>Estado</dt><dd>${esc(g.anulado ? "Anulado" : g.estado)}${g.fechaVencimiento ? ` · vence ${esc(g.fechaVencimiento)}` : ""}</dd>
        ${g.notas ? `<dt>Notas</dt><dd>${esc(g.notas)}</dd>` : ""}
        ${g.anulado ? `<dt>Motivo anulación</dt><dd>${esc(g.motivoAnulacion || "—")}</dd>` : ""}
      </dl>
      ${items.length ? `
        <table class="tabla">
          <thead><tr><th>Artículo</th><th>Cant.</th><th>P. unit.</th><th>Subtotal</th></tr></thead>
          <tbody>${items.map((i) => `<tr><td>${esc(i.descripcion)}</td><td>${esc(i.cantidad)}</td>
            <td>${formatoMXN(i.precioUnitarioCentavos)}</td><td>${formatoMXN(i.subtotalCentavos)}</td></tr>`).join("")}</tbody>
        </table>` : ""}
      <p id="d-error" class="error-text" hidden></p>
      <div class="acciones">
        <button class="btn-ghost" id="d-cerrar">Cerrar</button>
        ${puedeEditar ? `<button class="btn-ghost" id="d-anular">Anular</button>
          <button class="btn-primary btn-auto" id="d-editar">Editar</button>` : ""}
      </div>
    </div>`;

  slot.querySelector("#d-cerrar").addEventListener("click", () => { slot.innerHTML = ""; });
  if (!puedeEditar) return;
  slot.querySelector("#d-editar").addEventListener("click", () => abrirFormulario(ctx, g));
  slot.querySelector("#d-anular").addEventListener("click", async () => {
    // prompt() bloquea la página, pero es la forma más simple y funciona
    // en todos los navegadores; se puede cambiar por un modal propio después.
    const motivo = prompt("Motivo de la anulación (obligatorio):");
    if (!motivo || !motivo.trim()) return;
    const bAnular = slot.querySelector("#d-anular");
    const bEditar = slot.querySelector("#d-editar");
    bAnular.disabled = true; bEditar.disabled = true; // evita anular dos veces
    bAnular.textContent = "Anulando…";
    try {
      await esperarEscritura(() => anularGasto(g, motivo.trim(), sesion.user.uid), () => {
        bAnular.textContent = "Sin conexión… reintentando";
        mostrarAviso("Sin conexión: la anulación AÚN NO se guarda.");
      });
      slot.innerHTML = `<p class="nota ok">✓ Gasto anulado.</p>`;
      await cargar(ctx);
    } catch (err) {
      bAnular.disabled = false; bEditar.disabled = false;
      bAnular.textContent = "Anular";
      const e = slot.querySelector("#d-error");
      e.textContent = ["sin-conexion", "unavailable", "failed-precondition"].includes(err?.code)
        ? "Sin conexión. NO se anuló: intenta de nuevo con señal."
        : "No se pudo anular.";
      e.hidden = false;
      reportarError(err, "gastos.anular", "El gasto NO se anuló.");
    }
  });
}
