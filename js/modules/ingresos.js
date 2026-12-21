// ============================================================
// modules/ingresos.js
// Alta, edición, eliminación y filtro por mes de ingresos.
// Esquema: concepto, categoria, monto, fechaPercepcion,
// formaRecepcion, notas.
// ============================================================

import { formatCurrency, formatDate, monthKey, monthLabel, shiftMonthKey, shiftDateToMonth, toDate, fechaDesdeInput } from "../utils/format.js";
import { icon } from "../utils/icons.js";
import { openModal } from "../utils/modal.js";
import { reportError } from "../utils/errors.js";
import { showToast } from "../utils/toast.js";

// v17: sin red el cambio queda guardado en el teléfono (data/cola-offline.js).
const SIN_SENAL = "Guardado en el teléfono: se subirá solo cuando regrese la señal.";
import { appState, setActiveMonth, onStateChange } from "../state.js";
import { suscribirPorMes } from "../utils/month-sub.js";
import { pintarPaginado } from "../utils/paginar.js";
import { montarAvisoCierre } from "../components/aviso-cierre.js";

const CATEGORIAS = ["Honorarios", "Sueldo", "Renta", "Otro"];
const FORMAS = ["Efectivo", "Depósito", "Transferencia"];

export function renderIngresos(container, ctx) {
  const { repo } = ctx;
  let allRecords = [];
  let duplicating = false;
  let cerrado = false; // mes visible cerrado (components/aviso-cierre.js)
  let paginas = { paginas: 1 }; // "Ver más" (utils/paginar.js)

  container.innerHTML = `
    <div class="view-header">
      <h2 class="view-title">Ingresos</h2>
      <div class="month-filter">
        <button type="button" id="ing-prev-month" aria-label="Mes anterior">${icon("chevronLeft")}</button>
        <span id="ing-month-label"></span>
        <button type="button" id="ing-next-month" aria-label="Mes siguiente">${icon("chevronRight")}</button>
      </div>
    </div>
    <div class="list-toolbar">
      <button type="button" id="ing-duplicate" class="btn btn-secondary btn-sm">${icon("copy")} Duplicar mes anterior</button>
    </div>
    <div id="ing-cierre" hidden></div>
    <div id="ing-list" class="record-list stagger"></div>
    <button type="button" class="fab" id="ing-fab" aria-label="Agregar ingreso">${icon("plus")}</button>
  `;

  const listEl = container.querySelector("#ing-list");
  const monthLabelEl = container.querySelector("#ing-month-label");
  const duplicateBtn = container.querySelector("#ing-duplicate");

  function paintMonthLabel() {
    monthLabelEl.textContent = monthLabel(appState.activeMonth);
  }

  function paintList() {
    const records = allRecords.filter((r) => monthKey(r.fechaPercepcion) === appState.activeMonth);

    if (records.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state card">
          ${icon("income")}
          <h3>Sin ingresos este mes</h3>
          <p>Agrega el primer ingreso del mes con el botón +.</p>
        </div>`;
      return;
    }

    pintarPaginado(listEl, records, (r) => `
      <div class="record-row card-solid" data-id="${r.id}">
        <div class="record-main">
          <div class="record-title">${escapeHtml(r.concepto)}</div>
          <div class="record-meta">
            <span>${escapeHtml(r.categoria || "Sin categoría")}</span>
            <span class="dot-sep">${formatDate(r.fechaPercepcion)}</span>
            <span class="dot-sep">${escapeHtml(r.formaRecepcion || "")}</span>
            ${r.capturadoPorNombre ? `<span class="dot-sep">${escapeHtml(r.capturadoPorNombre)}</span>` : ""}
          </div>
        </div>
        <div class="record-amount income">+${formatCurrency(r.monto)}</div>
        <span class="record-chevron">${icon("chevronRight")}</span>
      </div>`
      , { estado: paginas });
  }

  function openForm(record) {
    const isEdit = Boolean(record);
    const dateValue = record ? toInputDate(record.fechaPercepcion) : toInputDate(new Date());

    const html = `
      <div class="modal-header">
        <h3 class="modal-title">${cerrado ? "Ver ingreso (mes cerrado)" : isEdit ? "Editar ingreso" : "Nuevo ingreso"}</h3>
        <button type="button" class="btn-icon" id="modal-close" aria-label="Cerrar">${icon("close")}</button>
      </div>
      <form id="ing-form" novalidate>
        <label class="field">
          <span class="field-label">Concepto</span>
          <input type="text" id="f-concepto" required maxlength="120" value="${record ? escapeAttr(record.concepto) : ""}" placeholder="Ej. Honorarios consulta médica" />
          <p class="field-error" id="f-concepto-error" hidden>Escribe el concepto del ingreso.</p>
        </label>
        <label class="field">
          <span class="field-label">Categoría</span>
          <input type="text" id="f-categoria" list="ing-categorias" maxlength="60" value="${record ? escapeAttr(record.categoria) : ""}" placeholder="Honorarios, Sueldo..." />
          <datalist id="ing-categorias">${CATEGORIAS.map((c) => `<option value="${c}">`).join("")}</datalist>
        </label>
        <label class="field">
          <span class="field-label">Monto</span>
          <input type="number" id="f-monto" required min="0.01" step="0.01" value="${record ? record.monto : ""}" placeholder="0.00" />
          <p class="field-error" id="f-monto-error" hidden>Escribe un monto mayor a $0.</p>
        </label>
        <label class="field">
          <span class="field-label">Fecha de percepción</span>
          <input type="date" id="f-fecha" required value="${dateValue}" />
          <p class="field-error" id="f-fecha-error" hidden>Elige una fecha.</p>
        </label>
        <label class="field">
          <span class="field-label">Forma de recepción</span>
          <input type="text" id="f-forma" list="ing-formas" maxlength="40" value="${record ? escapeAttr(record.formaRecepcion) : ""}" placeholder="Efectivo, Depósito..." />
          <datalist id="ing-formas">${FORMAS.map((f) => `<option value="${f}">`).join("")}</datalist>
        </label>
        <label class="field">
          <span class="field-label">Notas (opcional)</span>
          <textarea id="f-notas" rows="2" maxlength="500">${record ? escapeHtml(record.notas || "") : ""}</textarea>
        </label>

        ${cerrado
          ? `<p class="aviso-cierre">${icon("lock")}<span>El mes está cerrado: solo puedes consultar este ingreso.</span></p>`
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
        const form = sheet.querySelector("#ing-form");

        const montoInput = sheet.querySelector("#f-monto");
        const montoError = sheet.querySelector("#f-monto-error");
        const fechaInput = sheet.querySelector("#f-fecha");
        const fechaError = sheet.querySelector("#f-fecha-error");
        let submitting = false;

        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          if (submitting) return;

          // v18.1: monto redondeado a centavos; concepto vacío se marca
          // (antes el botón no hacía nada y no decía por qué).
          const montoRaw = Math.round(parseFloat(montoInput.value) * 100) / 100;
          const montoValid = Number.isFinite(montoRaw) && montoRaw > 0;
          const fechaRaw = fechaInput.value;
          const fechaValida = Boolean(fechaRaw);
          const conceptoInput = sheet.querySelector("#f-concepto");
          const conceptoValido = Boolean(conceptoInput.value.trim());

          montoError.hidden = montoValid;
          montoInput.classList.toggle("invalid", !montoValid);
          fechaError.hidden = fechaValida;
          fechaInput.classList.toggle("invalid", !fechaValida);
          sheet.querySelector("#f-concepto-error").hidden = conceptoValido;
          conceptoInput.classList.toggle("invalid", !conceptoValido);
          if (!montoValid || !fechaValida || !conceptoValido) return;

          const data = {
            concepto: sheet.querySelector("#f-concepto").value.trim(),
            categoria: sheet.querySelector("#f-categoria").value.trim() || "Otro",
            monto: montoRaw,
            fechaPercepcion: fechaDesdeInput(fechaRaw),
            formaRecepcion: sheet.querySelector("#f-forma").value.trim() || "Efectivo",
            notas: sheet.querySelector("#f-notas").value.trim(),
          };

          submitting = true;
          try {
            if (isEdit) {
              const r = await repo.updateIngreso(record.id, data);
              showToast(r === "en-cola" ? SIN_SENAL : "Ingreso actualizado", "success");
            } else {
              const r = await repo.addIngreso(data);
              showToast(r === "en-cola" ? SIN_SENAL : "Ingreso agregado", "success");
            }
            close();
          } catch (err) {
            reportError(err, "ingresos.guardar", "No se pudo guardar. Intenta de nuevo.");
            submitting = false;
          }
        });

        const deleteBtn = sheet.querySelector("#f-delete");
        deleteBtn?.addEventListener("click", async () => {
          if (!confirm("¿Eliminar este ingreso? Esta acción no se puede deshacer.")) return;
          try {
            const r = await repo.deleteIngreso(record.id, record);
            showToast(r === "en-cola" ? SIN_SENAL : "Ingreso eliminado", "success");
            close();
          } catch (err) {
            reportError(err, "ingresos.eliminar", "No se pudo eliminar. Intenta de nuevo.");
          }
        });
      },
    });
  }

  async function duplicatePrevMonth() {
    if (duplicating) return;

    const prevMonth = shiftMonthKey(appState.activeMonth, -1);
    const prevRecords = allRecords.filter((r) => monthKey(r.fechaPercepcion) === prevMonth);

    if (prevRecords.length === 0) {
      showToast(`No hay ingresos en ${monthLabel(prevMonth)} para duplicar.`);
      return;
    }

    const plural = prevRecords.length === 1 ? "" : "s";
    const yaHay = allRecords.filter((r) => monthKey(r.fechaPercepcion) === appState.activeMonth).length;
    const avisoYaHay = yaHay ? `\n\nOjo: ${monthLabel(appState.activeMonth)} ya tiene ${yaHay} ingreso${yaHay === 1 ? "" : "s"}. Si ya lo duplicaste antes, se repetirán.` : "";
    const confirmMsg = `¿Duplicar ${prevRecords.length} ingreso${plural} de ${monthLabel(prevMonth)} a ${monthLabel(appState.activeMonth)}?${avisoYaHay}`;
    if (!confirm(confirmMsg)) return;

    duplicating = true;
    duplicateBtn.disabled = true;
    try {
      await Promise.all(
        prevRecords.map((r) =>
          repo.addIngreso({
            concepto: r.concepto,
            categoria: r.categoria || "Otro",
            monto: r.monto,
            fechaPercepcion: shiftDateToMonth(r.fechaPercepcion, appState.activeMonth),
            formaRecepcion: r.formaRecepcion || "Efectivo",
            notas: r.notas || "",
          })
        )
      );
      showToast(`${prevRecords.length} ingreso${plural} duplicado${plural}`, "success");
    } catch (err) {
      reportError(err, "ingresos.duplicar", "No se pudo duplicar. Intenta de nuevo.");
    } finally {
      duplicating = false;
      duplicateBtn.disabled = false;
    }
  }

  duplicateBtn.addEventListener("click", duplicatePrevMonth);

  container.querySelector("#ing-fab").addEventListener("click", () => openForm(null));
  listEl.addEventListener("click", (e) => {
    const row = e.target.closest(".record-row");
    if (!row) return;
    const record = allRecords.find((r) => r.id === row.dataset.id);
    if (record) openForm(record);
  });

  container.querySelector("#ing-prev-month").addEventListener("click", () => {
    setActiveMonth(shiftMonthKey(appState.activeMonth, -1));
  });
  container.querySelector("#ing-next-month").addEventListener("click", () => {
    setActiveMonth(shiftMonthKey(appState.activeMonth, 1));
  });

  // Mes visible + el anterior (lo usa "Duplicar mes anterior").
  const unsubscribeRepo = suscribirPorMes(repo.subscribeIngresos, 1, (records) => {
    allRecords = records;
    paintList();
  });
  const unsubscribeState = onStateChange(() => {
    paginas = { paginas: 1 };
    paintMonthLabel();
    paintList();
  });

  paintMonthLabel();

  const unsubscribeCierre = montarAvisoCierre(container.querySelector("#ing-cierre"), repo, (estaCerrado) => {
    cerrado = estaCerrado;
    container.querySelector("#ing-fab").hidden = cerrado;
    duplicateBtn.hidden = cerrado;
  });

  return () => {
    unsubscribeRepo();
    unsubscribeState();
    unsubscribeCierre();
  };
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
