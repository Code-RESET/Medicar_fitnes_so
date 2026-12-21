// ============================================================
// modules/egresos.js
// Alta, edición, eliminación y filtro por mes de egresos.
// Esquema: gasto, categoria, monto, diaVencimiento,
// fechaVencimiento, formaPago, estado (Pagado/Pendiente), notas,
// pagadoPor ("caja" o uid del socio que lo pagó de su bolsa),
// tieneComprobante (la foto vive en comprobantes/{egresoId}).
// Ordenado por fecha de vencimiento.
// ============================================================

import { formatCurrency, formatDate, monthKey, monthLabel, shiftMonthKey, shiftDateToMonth, daysUntil, toDate, fechaDesdeInput } from "../utils/format.js";
import { icon } from "../utils/icons.js";
import { openModal } from "../utils/modal.js";
import { reportError } from "../utils/errors.js";
import { showToast } from "../utils/toast.js";

// v17: sin red el cambio queda guardado en el teléfono (data/cola-offline.js).
const SIN_SENAL = "Guardado en el teléfono: se subirá solo cuando regrese la señal.";
import { comprimirFoto } from "../utils/image.js";
import { appState, setActiveMonth, onStateChange } from "../state.js";
import { suscribirPorMes } from "../utils/month-sub.js";
import { pintarPaginado } from "../utils/paginar.js";
import { montarAvisoCierre } from "../components/aviso-cierre.js";

const CATEGORIAS = ["Insumos médicos", "Limpieza", "Agua", "Renta", "Luz", "Internet", "Sueldos", "Mantenimiento", "Papelería", "Otro"];
const FORMAS = ["Domiciliado", "Efectivo", "Transferencia", "Tarjeta"];

export function renderEgresos(container, ctx) {
  const { repo } = ctx;
  let allRecords = [];
  let statusFilter = "todos"; // todos | pagado | pendiente
  let duplicating = false;
  let cerrado = false; // mes visible cerrado (ver components/aviso-cierre.js)
  let paginas = { paginas: 1 }; // "Ver más" (utils/paginar.js)

  container.innerHTML = `
    <div class="view-header">
      <h2 class="view-title">Egresos</h2>
      <div class="month-filter">
        <button type="button" id="eg-prev-month" aria-label="Mes anterior">${icon("chevronLeft")}</button>
        <span id="eg-month-label"></span>
        <button type="button" id="eg-next-month" aria-label="Mes siguiente">${icon("chevronRight")}</button>
      </div>
    </div>
    <div class="list-toolbar">
      <div class="segmented" id="eg-filter">
        <button type="button" data-value="todos" class="active">Todos</button>
        <button type="button" data-value="pendiente">Pendientes</button>
        <button type="button" data-value="pagado">Pagados</button>
      </div>
      <button type="button" id="eg-duplicate" class="btn btn-secondary btn-sm">${icon("copy")} Duplicar mes anterior</button>
    </div>
    <div id="eg-cierre" hidden></div>
    <div id="eg-list" class="record-list stagger"></div>
    <button type="button" class="fab" id="eg-fab" aria-label="Agregar egreso">${icon("plus")}</button>
  `;

  const listEl = container.querySelector("#eg-list");
  const monthLabelEl = container.querySelector("#eg-month-label");
  const filterEl = container.querySelector("#eg-filter");
  const duplicateBtn = container.querySelector("#eg-duplicate");

  function paintMonthLabel() {
    monthLabelEl.textContent = monthLabel(appState.activeMonth);
  }

  function paintList() {
    let records = allRecords.filter((r) => monthKey(r.fechaVencimiento) === appState.activeMonth);
    if (statusFilter === "pagado") records = records.filter((r) => r.estado === "Pagado");
    if (statusFilter === "pendiente") records = records.filter((r) => r.estado !== "Pagado");

    if (records.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state card">
          ${icon("expense")}
          <h3>Sin egresos aquí</h3>
          <p>Agrega el primer gasto del mes con el botón +.</p>
        </div>`;
      return;
    }

    pintarPaginado(listEl, records, (r) => {
        const isPaid = r.estado === "Pagado";
        const days = daysUntil(r.fechaVencimiento);
        let dueHint = formatDate(r.fechaVencimiento);
        if (!isPaid && days !== null) {
          if (days < 0) dueHint = `Venció hace ${Math.abs(days)} día${Math.abs(days) === 1 ? "" : "s"}`;
          else if (days === 0) dueHint = "Vence hoy";
          else dueHint = `Vence en ${days} día${days === 1 ? "" : "s"}`;
        }
        return `
      <div class="record-row card-solid" data-id="${r.id}">
        <span class="record-status-dot ${isPaid ? "paid" : "pending"}" title="${isPaid ? "Pagado" : "Pendiente"}"></span>
        <div class="record-main">
          <div class="record-title">${escapeHtml(r.gasto)}</div>
          <div class="record-meta">
            <span>${escapeHtml(r.categoria || "Sin categoría")}</span>
            <span class="dot-sep">${dueHint}</span>
            ${r.pagadoPor ? `<span class="dot-sep">Pagó ${escapeHtml(repo.nombrePagador(r.pagadoPor))}</span>` : ""}
          </div>
          ${r.tieneComprobante
            ? `<span class="receipt-tag ok">${icon("receipt")} Con comprobante</span>`
            : `<span class="receipt-tag missing">${icon("receipt")} Sin comprobante</span>`}
        </div>
        <div class="record-amount">${formatCurrency(r.monto)}</div>
        <span class="record-chevron">${icon("chevronRight")}</span>
      </div>`;
      }, { estado: paginas });
  }

  function openForm(record) {
    const isEdit = Boolean(record);
    const dateValue = record ? toInputDate(record.fechaVencimiento) : toInputDate(new Date());
    const pagadorOptions = [
      ...repo.socios().map((s) => ({ value: s.uid, label: s.nombre })),
      { value: "caja", label: "Caja del negocio" },
    ];
    // Por defecto: quien está capturando (el caso más común es "yo lo pagué").
    // Si el gasto lo pagó alguien que ya no es socio, no se preselecciona
    // nada y se pide elegir (las reglas solo aceptan socios actuales o caja).
    const pagadorInicial = record
      ? (pagadorValido(repo, record.pagadoPor) ? record.pagadoPor : null)
      : appState.user?.uid || "caja";

    const html = `
      <div class="modal-header">
        <h3 class="modal-title">${cerrado ? "Ver egreso (mes cerrado)" : isEdit ? "Editar egreso" : "Nuevo egreso"}</h3>
        <button type="button" class="btn-icon" id="modal-close" aria-label="Cerrar">${icon("close")}</button>
      </div>
      <form id="eg-form" novalidate>
        <label class="field">
          <span class="field-label">Gasto</span>
          <input type="text" id="f-gasto" required maxlength="120" value="${record ? escapeAttr(record.gasto) : ""}" placeholder="Ej. Garrafones de agua" />
          <p class="field-error" id="f-gasto-error" hidden>Escribe qué se pagó.</p>
        </label>
        <label class="field">
          <span class="field-label">Categoría</span>
          <input type="text" id="f-categoria" list="eg-categorias" maxlength="60" value="${record ? escapeAttr(record.categoria) : ""}" placeholder="Insumos, Limpieza, Agua..." />
          <datalist id="eg-categorias">${CATEGORIAS.map((c) => `<option value="${c}">`).join("")}</datalist>
        </label>
        <label class="field">
          <span class="field-label">Monto</span>
          <input type="number" id="f-monto" required min="0.01" step="0.01" value="${record ? record.monto : ""}" placeholder="0.00" />
          <p class="field-error" id="f-monto-error" hidden>Escribe un monto mayor a $0.</p>
        </label>
        <label class="field">
          <span class="field-label">Fecha del gasto</span>
          <input type="date" id="f-fecha" required value="${dateValue}" />
          <p class="field-error" id="f-fecha-error" hidden>Elige una fecha.</p>
        </label>
        <div class="field">
          <span class="field-label">¿Quién pagó?</span>
          <div class="chip-group" id="f-pagador">
            ${pagadorOptions
              .map((o) => `<button type="button" class="chip ${o.value === pagadorInicial ? "active" : ""}" data-value="${escapeAttr(o.value)}">${escapeHtml(o.label)}</button>`)
              .join("")}
          </div>
          <span class="field-hint">Si lo pagaste de tu bolsa, elige tu nombre: así a fin de mes se sabe cuánto puso cada quien.</span>
          <p class="field-error" id="f-pagador-error" ${record && !pagadorInicial ? "" : "hidden"}>Quien pagó este gasto ya no es socio. Elige quién pagó (o Caja del negocio).</p>
        </div>
        <div class="field">
          <span class="field-label">Comprobante (foto del ticket o factura)</span>
          <input type="file" id="f-foto" accept="image/*" hidden />
          <div class="receipt-box">
            <img id="f-foto-preview" class="receipt-preview" alt="Comprobante" hidden />
            <div class="u-flex u-gap-2" style="flex-wrap:wrap;">
              <button type="button" id="f-foto-btn" class="btn btn-secondary btn-sm" ${cerrado ? "hidden" : ""}>${icon("camera")} ${record?.tieneComprobante ? "Cambiar foto" : "Tomar o elegir foto"}</button>
              ${record?.tieneComprobante ? `<button type="button" id="f-foto-ver" class="btn btn-secondary btn-sm">${icon("receipt")} Ver comprobante</button>` : ""}
            </div>
            <span class="field-hint" id="f-foto-status">${record?.tieneComprobante ? "Este gasto ya tiene comprobante." : "Sin comprobante todavía."}</span>
          </div>
        </div>
        <label class="field">
          <span class="field-label">Forma de pago</span>
          <input type="text" id="f-forma" list="eg-formas" maxlength="40" value="${record ? escapeAttr(record.formaPago) : ""}" placeholder="Domiciliado, Efectivo..." />
          <datalist id="eg-formas">${FORMAS.map((f) => `<option value="${f}">`).join("")}</datalist>
        </label>
        <label class="field">
          <span class="field-label">Estado</span>
          <div class="segmented" id="f-estado" style="width:100%;">
            <button type="button" data-value="Pendiente" class="${record && record.estado !== "Pagado" ? "active" : ""}" style="flex:1;">Pendiente</button>
            <button type="button" data-value="Pagado" class="${!record || record.estado === "Pagado" ? "active" : ""}" style="flex:1;">Pagado</button>
          </div>
        </label>
        <label class="field">
          <span class="field-label">Notas (opcional)</span>
          <textarea id="f-notas" rows="2" maxlength="500">${record ? escapeHtml(record.notas || "") : ""}</textarea>
        </label>
        ${isEdit && record.capturadoPorNombre ? `<p class="field-hint">Capturado por ${escapeHtml(record.capturadoPorNombre)}.</p>` : ""}

        ${cerrado
          ? `<p class="aviso-cierre">${icon("lock")}<span>El mes está cerrado: solo puedes consultar este gasto.</span></p>`
          : `<div class="modal-actions">
          ${isEdit ? `<button type="button" id="f-delete" class="btn btn-danger">${icon("trash")} Eliminar</button>` : ""}
          <button type="submit" class="btn btn-primary">${isEdit ? "Guardar" : "Agregar"}</button>
        </div>`}
      </form>
    `;

    openModal(html, {
      onMount(sheet, close) {
        // v16: mes cerrado = solo lectura. Se bloquean los campos para que no
        // parezca que se puede editar (el servidor igual lo rechazaría).
        if (cerrado) sheet.querySelectorAll("input, textarea, select, .chip-group button, .segmented button").forEach((el) => { el.disabled = true; });
        sheet.querySelector("#modal-close").addEventListener("click", close);

        // Un gasto nuevo entra como "Pagado": lo normal es registrar dinero
        // que ya salió. Para una cuenta por pagar, se toca "Pendiente".
        let estadoValue = !record || record.estado === "Pagado" ? "Pagado" : "Pendiente";
        const estadoGroup = sheet.querySelector("#f-estado");
        estadoGroup.addEventListener("click", (e) => {
          const btn = e.target.closest("button[data-value]");
          if (!btn) return;
          estadoValue = btn.dataset.value;
          estadoGroup.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
        });

        let pagadorValue = pagadorInicial;
        const pagadorGroup = sheet.querySelector("#f-pagador");
        pagadorGroup.addEventListener("click", (e) => {
          const btn = e.target.closest("button[data-value]");
          if (!btn) return;
          pagadorValue = btn.dataset.value;
          sheet.querySelector("#f-pagador-error").hidden = true;
          pagadorGroup.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
        });

        // Foto: se comprime en cuanto se elige, para mostrar vista previa
        // y no hacer esperar al tocar "Agregar".
        let fotoDataUrl = null;
        let fotoProcesando = null;
        const fotoInput = sheet.querySelector("#f-foto");
        const fotoPreview = sheet.querySelector("#f-foto-preview");
        const fotoStatus = sheet.querySelector("#f-foto-status");
        sheet.querySelector("#f-foto-btn").addEventListener("click", () => fotoInput.click());
        fotoInput.addEventListener("change", () => {
          const file = fotoInput.files && fotoInput.files[0];
          if (!file) return;
          fotoStatus.textContent = "Preparando foto…";
          fotoInput.value = ""; // permite volver a elegir la misma foto
          fotoDataUrl = null;   // mientras se procesa la nueva, no usar la anterior
          fotoPreview.hidden = true; // ni mostrarla
          const tarea = comprimirFoto(file)
            .then((url) => {
              if (fotoProcesando !== tarea) return; // ya eligieron otra foto
              fotoDataUrl = url;
              fotoPreview.src = url;
              fotoPreview.hidden = false;
              fotoStatus.textContent = `Foto lista (${Math.round((url.length * 0.75) / 1024)} KB). Se guarda al tocar ${isEdit ? "Guardar" : "Agregar"}.`;
            })
            .catch((err) => {
              if (fotoProcesando !== tarea) return;
              fotoDataUrl = null;
              fotoStatus.textContent = "No se pudo usar esa foto. Intenta con otra.";
              reportError(err, "egresos.foto", "No se pudo procesar la foto.");
            })
            .finally(() => {
              // Solo se limpia si sigue siendo la última foto elegida
              // (si eligieron otra mientras tanto, esa es la que manda).
              if (fotoProcesando === tarea) fotoProcesando = null;
            });
          fotoProcesando = tarea;
        });
        sheet.querySelector("#f-foto-ver")?.addEventListener("click", async () => {
          fotoStatus.textContent = "Cargando comprobante…";
          try {
            const url = await repo.getComprobante(record.id);
            // Si mientras cargaba eligieron una foto nueva, no tapar su vista previa.
            if (fotoProcesando || fotoDataUrl) return;
            if (!url) { fotoStatus.textContent = "No se encontró la foto."; return; }
            fotoPreview.src = url;
            fotoPreview.hidden = false;
            fotoStatus.textContent = "Toca la foto para verla completa.";
          } catch (err) {
            reportError(err, "egresos.verFoto", "No se pudo cargar el comprobante.");
          }
        });
        fotoPreview.addEventListener("click", () => openPhoto(fotoPreview.src));

        const form = sheet.querySelector("#eg-form");
        const montoInput = sheet.querySelector("#f-monto");
        const montoError = sheet.querySelector("#f-monto-error");
        const fechaInput = sheet.querySelector("#f-fecha");
        const fechaError = sheet.querySelector("#f-fecha-error");
        let submitting = false;

        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          if (submitting) return;

          // v18.1: el monto se redondea a centavos (evita 100.005 o 0.001).
          const montoRaw = Math.round(parseFloat(montoInput.value) * 100) / 100;
          const montoValid = Number.isFinite(montoRaw) && montoRaw > 0;
          const fechaRaw = fechaInput.value;
          const fechaValida = Boolean(fechaRaw);
          const gastoInput = sheet.querySelector("#f-gasto");
          const gastoValido = Boolean(gastoInput.value.trim());

          montoError.hidden = montoValid;
          montoInput.classList.toggle("invalid", !montoValid);
          fechaError.hidden = fechaValida;
          fechaInput.classList.toggle("invalid", !fechaValida);
          // v18.1: antes, sin nombre del gasto el botón no hacía nada y no
          // decía por qué. Ahora se marca el campo.
          sheet.querySelector("#f-gasto-error").hidden = gastoValido;
          gastoInput.classList.toggle("invalid", !gastoValido);
          if (!montoValid || !fechaValida || !gastoValido) return;

          const fechaVencimiento = fechaDesdeInput(fechaRaw);
          const data = {
            gasto: sheet.querySelector("#f-gasto").value.trim(),
            categoria: sheet.querySelector("#f-categoria").value.trim() || "Otro",
            monto: montoRaw,
            diaVencimiento: fechaVencimiento.getDate(),
            fechaVencimiento,
            formaPago: sheet.querySelector("#f-forma").value.trim() || "Efectivo",
            estado: estadoValue,
            notas: sheet.querySelector("#f-notas").value.trim(),
            pagadoPor: pagadorValue,
          };
          // Al editar se manda el valor actual: así también se pueden editar
          // gastos guardados antes de que existiera este campo.
          if (isEdit) data.tieneComprobante = Boolean(record.tieneComprobante);
          if (!pagadorValue) {
            sheet.querySelector("#f-pagador-error").hidden = false;
            return;
          }

          submitting = true;
          try {
            while (fotoProcesando) await fotoProcesando; // la foto aún se está comprimiendo
            if (isEdit) {
              const r = await repo.updateEgreso(record.id, data, fotoDataUrl);
              showToast(r === "en-cola" ? SIN_SENAL : "Egreso actualizado", "success");
            } else {
              const r = await repo.addEgreso(data, fotoDataUrl);
              showToast(r === "en-cola" ? SIN_SENAL : fotoDataUrl ? "Egreso agregado con comprobante" : "Egreso agregado (sin comprobante)", "success");
            }
            close();
          } catch (err) {
            reportError(err, "egresos.guardar", "No se pudo guardar. Intenta de nuevo.");
            submitting = false;
          }
        });

        const deleteBtn = sheet.querySelector("#f-delete");
        deleteBtn?.addEventListener("click", async () => {
          if (!confirm("¿Eliminar este egreso? Esta acción no se puede deshacer.")) return;
          try {
            const r = await repo.deleteEgreso(record.id, record);
            showToast(r === "en-cola" ? SIN_SENAL : "Egreso eliminado", "success");
            close();
          } catch (err) {
            reportError(err, "egresos.eliminar", "No se pudo eliminar. Intenta de nuevo.");
          }
        });
      },
    });
  }

  async function duplicatePrevMonth() {
    if (duplicating) return;

    const prevMonth = shiftMonthKey(appState.activeMonth, -1);
    const prevRecords = allRecords.filter((r) => monthKey(r.fechaVencimiento) === prevMonth);

    if (prevRecords.length === 0) {
      showToast(`No hay egresos en ${monthLabel(prevMonth)} para duplicar.`);
      return;
    }

    const plural = prevRecords.length === 1 ? "" : "s";
    // v18.1: si ya se duplicó antes (o ya hay gastos), se avisa para no
    // meter la renta o la luz dos veces por accidente.
    const yaHay = allRecords.filter((r) => monthKey(r.fechaVencimiento) === appState.activeMonth).length;
    const avisoYaHay = yaHay ? `\n\nOjo: ${monthLabel(appState.activeMonth)} ya tiene ${yaHay} egreso${yaHay === 1 ? "" : "s"}. Si ya lo duplicaste antes, se repetirán.` : "";
    const confirmMsg = `¿Duplicar ${prevRecords.length} egreso${plural} de ${monthLabel(prevMonth)} a ${monthLabel(appState.activeMonth)}? Se marcarán como Pendientes.${avisoYaHay}`;
    if (!confirm(confirmMsg)) return;

    duplicating = true;
    duplicateBtn.disabled = true;
    try {
      await Promise.all(
        prevRecords.map((r) => {
          const fechaVencimiento = shiftDateToMonth(r.fechaVencimiento, appState.activeMonth);
          return repo.addEgreso({
            gasto: r.gasto,
            categoria: r.categoria || "Otro",
            monto: r.monto,
            diaVencimiento: fechaVencimiento.getDate(),
            fechaVencimiento,
            formaPago: r.formaPago || "Efectivo",
            estado: "Pendiente",
            notas: r.notas || "",
            pagadoPor: pagadorValido(repo, r.pagadoPor) ? r.pagadoPor : "caja",
          });
        })
      );
      showToast(`${prevRecords.length} egreso${plural} duplicado${plural}`, "success");
    } catch (err) {
      reportError(err, "egresos.duplicar", "No se pudo duplicar. Intenta de nuevo.");
    } finally {
      duplicating = false;
      duplicateBtn.disabled = false;
    }
  }

  duplicateBtn.addEventListener("click", duplicatePrevMonth);

  container.querySelector("#eg-fab").addEventListener("click", () => openForm(null));
  listEl.addEventListener("click", (e) => {
    const row = e.target.closest(".record-row");
    if (!row) return;
    const record = allRecords.find((r) => r.id === row.dataset.id);
    if (record) openForm(record);
  });

  filterEl.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-value]");
    if (!btn) return;
    statusFilter = btn.dataset.value;
    paginas = { paginas: 1 };
    filterEl.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
    paintList();
  });

  container.querySelector("#eg-prev-month").addEventListener("click", () => {
    setActiveMonth(shiftMonthKey(appState.activeMonth, -1));
  });
  container.querySelector("#eg-next-month").addEventListener("click", () => {
    setActiveMonth(shiftMonthKey(appState.activeMonth, 1));
  });

  // Mes visible + el anterior (lo usa "Duplicar mes anterior").
  const unsubscribeRepo = suscribirPorMes(repo.subscribeEgresos, 1, (records) => {
    allRecords = records;
    paintList();
  });
  const unsubscribeState = onStateChange(() => {
    paginas = { paginas: 1 }; // otro mes: volver a la primera página
    paintMonthLabel();
    paintList();
  });

  paintMonthLabel();

  // Mes cerrado: se oculta "+" y "Duplicar", y el formulario queda de solo lectura.
  const unsubscribeCierre = montarAvisoCierre(container.querySelector("#eg-cierre"), repo, (estaCerrado) => {
    cerrado = estaCerrado;
    container.querySelector("#eg-fab").hidden = cerrado;
    duplicateBtn.hidden = cerrado;
  });

  return () => {
    unsubscribeRepo();
    unsubscribeState();
    unsubscribeCierre();
  };
}

function pagadorValido(repo, p) {
  return p === "caja" || repo.socios().some((s) => s.uid === p);
}

// Visor de la foto a pantalla completa (tocar para cerrar).
function openPhoto(src) {
  if (!src) return;
  const v = document.createElement("div");
  v.className = "photo-viewer";
  v.innerHTML = `<img alt="Comprobante" />`;
  v.querySelector("img").src = src;
  v.addEventListener("click", () => v.remove());
  document.body.appendChild(v);
}

function toInputDate(date) {
  const d = toDate(date) || new Date();
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function escapeAttr(str) {
  return escapeHtml(str);
}
