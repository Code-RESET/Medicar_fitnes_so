// ============================================================
// utils/xlsx-export.js
// Respaldo directo en Excel: junta ingresos + egresos del repo
// activo y genera un .xlsx descargable con la
// misma estructura de hojas que la plantilla original de Excel del
// cliente ("Gastos del Mes", "Ingresos", "Balance"), para que sirva
// como respaldo real y sea familiar si algún día lo abre a mano.
//
// Usa SheetJS (window.XLSX) cargado por CDN en index.html — si no
// hay conexión y no cargó, se avisa con un toast en vez de fallar
// en silencio (mismo patrón que Chart.js en modules/dashboard.js).
// ============================================================

import { toDate, monthKey, monthLabel, monthRange } from "./format.js";
import { reportError } from "./errors.js";
import { showToast } from "./toast.js";
import { MOSTRAR_INGRESOS } from "../config.js";
import { calcularLiquidacion } from "../logic/liquidacion.js";

// Lee los datos UNA vez (se suscribe y se desuscribe al primer resultado).
// Si Firestore falla o no responde en 20 s, la promesa se RECHAZA: así el
// botón de descarga se libera y se avisa, en vez de quedarse girando.
function snapshotOnce(subscribeFn) {
  return new Promise((resolve, reject) => {
    let unsubscribe = null;
    let done = false;

    const finish = (fn, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      fn(value);
      // Puede llegar aquí antes de que subscribeFn regrese `unsubscribe`
      // (callback síncrono): en ese caso se desuscribe justo después.
      if (unsubscribe) unsubscribe();
    };

    const timer = setTimeout(() => finish(reject, new Error("Tiempo de espera agotado al leer los datos")), 20000);

    unsubscribe = subscribeFn(
      (records) => finish(resolve, records),
      (err) => finish(reject, err)
    );
    if (done) unsubscribe();
  });
}

function buildEgresosSheet(egresos, repo) {
  const rows = egresos.map((r) => ({
    Gasto: r.gasto || "",
    Categoría: r.categoria || "",
    Monto: Number(r.monto) || 0,
    "Día de vencimiento": r.diaVencimiento || "",
    "Fecha de vencimiento": toDate(r.fechaVencimiento),
    "Forma de pago": r.formaPago || "",
    Estado: r.estado || "Pendiente",
    "Quién pagó": repo.nombrePagador(r.pagadoPor) || "Sin indicar",
    Comprobante: r.tieneComprobante ? "Sí" : "No",
    "Capturado por": r.capturadoPorNombre || "",
    Notas: r.notas || "",
  }));
  return window.XLSX.utils.json_to_sheet(rows);
}

function buildIngresosSheet(ingresos) {
  const rows = ingresos.map((r) => ({
    Concepto: r.concepto || "",
    Categoría: r.categoria || "",
    Monto: Number(r.monto) || 0,
    "Fecha de percepción": toDate(r.fechaPercepcion),
    "Forma de recepción": r.formaRecepcion || "",
    Notas: r.notas || "",
  }));
  return window.XLSX.utils.json_to_sheet(rows);
}

function buildBalanceSheet(ingresos, egresos) {
  const months = [...new Set([...ingresos.map((r) => monthKey(r.fechaPercepcion)), ...egresos.map((r) => monthKey(r.fechaVencimiento))])]
    .filter(Boolean)
    .sort();

  const rows = months.map((m) => {
    const ingresosMes = ingresos.filter((r) => monthKey(r.fechaPercepcion) === m);
    const egresosMes = egresos.filter((r) => monthKey(r.fechaVencimiento) === m);
    const totalIngresos = sum(ingresosMes);
    const totalGastos = sum(egresosMes);
    const pagado = sum(egresosMes.filter((r) => r.estado === "Pagado"));
    const pendiente = sum(egresosMes.filter((r) => r.estado !== "Pagado"));

    return {
      Mes: capitalize(monthLabel(m)),
      "Total ingresos": totalIngresos,
      "Total gastos": totalGastos,
      "Gastos pagados": pagado,
      "Gastos pendientes": pendiente,
      "Balance del mes": totalIngresos - totalGastos,
    };
  });

  return window.XLSX.utils.json_to_sheet(rows);
}

// Hoja "Por socio": un renglón por mes y por quien pagó. Es el
// "registro real de cuánto gastó cada quien" para el cierre de mes.
function buildSociosSheet(egresos, repo) {
  const months = [...new Set(egresos.map((r) => monthKey(r.fechaVencimiento)))].filter(Boolean).sort();
  const pagadores = [...repo.socios().map((s) => s.uid), "caja", null]; // null = otros / sin indicar
  const rows = [];
  months.forEach((m) => {
    const egresosMes = egresos.filter((r) => monthKey(r.fechaVencimiento) === m);
    pagadores.forEach((p) => {
      const recs = egresosMes.filter((r) => r.estado === "Pagado" &&
        (p === null ? !esPagadorConocido(repo, r.pagadoPor) : r.pagadoPor === p));
      if (!recs.length) return;
      const sinComp = recs.filter((r) => !r.tieneComprobante);
      rows.push({
        Mes: capitalize(monthLabel(m)),
        "Quién pagó": p === null ? "Otros / sin indicar" : repo.nombrePagador(p),
        "Total pagado": sum(recs),
        Gastos: recs.length,
        "Con comprobante": sum(recs) - sum(sinComp),
        "Sin comprobante": sum(sinComp),
      });
    });
  });
  return window.XLSX.utils.json_to_sheet(rows.length ? rows : [{ Mes: "Sin gastos registrados" }]);
}

function esPagadorConocido(repo, p) {
  return p === "caja" || repo.socios().some((s) => s.uid === p);
}

function sum(records) {
  return records.reduce((acc, r) => acc + (Number(r.monto) || 0), 0);
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export async function downloadBackup(repo) {
  if (!window.XLSX) {
    showToast("No se pudo generar el Excel: necesitas conexión a internet para cargarlo.", "error");
    return;
  }

  try {
    const [ingresos, egresos] = await Promise.all([
      snapshotOnce(repo.subscribeIngresos),
      snapshotOnce(repo.subscribeEgresos),
    ]);

    const workbook = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(workbook, buildIngresosSheet(ingresos), "Ingresos");
    window.XLSX.utils.book_append_sheet(workbook, buildEgresosSheet(egresos, repo), "Gastos del Mes");
    window.XLSX.utils.book_append_sheet(workbook, buildSociosSheet(egresos, repo), "Por socio");
    window.XLSX.utils.book_append_sheet(workbook, buildBalanceSheet(ingresos, egresos), "Balance");

    const today = new Date().toISOString().slice(0, 10);
    window.XLSX.writeFile(workbook, `Medicar - Respaldo - ${today}.xlsx`);
    showToast("Respaldo descargado", "success");
  } catch (err) {
    if (!err?.yaReportado) reportError(err, "respaldo.excel", "No se pudo generar el respaldo. Intenta de nuevo.");
  }
}

// ------------------------------------------------------------
// Reportes de la pestaña "Reportes" (v13)
// ------------------------------------------------------------

function nombreArchivo(texto) {
  return texto.replace(/[\\/:*?"<>|]/g, "-");
}

// Hoja "Resumen": tabla de 2 columnas (Concepto | Monto), fácil de leer
// o imprimir para el cierre de mes entre socios.
function buildResumenSheet(month, ingresosMes, egresosMes, repo) {
  // Con Ingresos oculto (config.js) el resumen habla solo de gastos.
  const filasIngresos = MOSTRAR_INGRESOS
    ? [{ Concepto: "Total ingresos", Monto: sum(ingresosMes) }]
    : [];
  const filaBalance = MOSTRAR_INGRESOS
    ? [{ Concepto: "Balance (ingresos − gastos)", Monto: sum(ingresosMes) - sum(egresosMes) }]
    : [];
  const rows = [
    { Concepto: `Reporte de ${capitalize(monthLabel(month))}`, Monto: "" },
    ...filasIngresos,
    { Concepto: "Total gastos", Monto: sum(egresosMes) },
    ...filaBalance,
    // Mismo criterio que la tarjeta de Inicio: solo gastos ya pagados.
    { Concepto: "Gastos pagados sin comprobante", Monto: sum(egresosMes.filter((r) => r.estado === "Pagado" && !r.tieneComprobante)) },
    { Concepto: "", Monto: "" },
    { Concepto: "¿Quién puso dinero? (solo pagados)", Monto: "" },
    ...[...repo.socios().map((s) => s.uid), "caja"].map((p) => ({
      Concepto: repo.nombrePagador(p),
      Monto: sum(egresosMes.filter((r) => r.pagadoPor === p && r.estado === "Pagado")),
    })),
    // Igual que en Inicio: lo pagado por alguien que ya no es socio (o sin
    // dato) va aquí, para que las filas + pendientes sumen el total.
    { Concepto: "Otros / sin indicar", Monto: sum(egresosMes.filter((r) => r.estado === "Pagado" && !esPagadorConocido(repo, r.pagadoPor))) },
    { Concepto: "Gastos por pagar (pendientes)", Monto: sum(egresosMes.filter((r) => r.estado !== "Pagado")) },
    ...filasLiquidacion(egresosMes, repo),
  ];
  const sheet = window.XLSX.utils.json_to_sheet(rows);
  sheet["!cols"] = [{ wch: 40 }, { wch: 16 }];
  return sheet;
}

// "¿Quién le debe a quién?" (v16): mismo cálculo que la tarjeta de Inicio
// (logic/liquidacion.js), para que el Excel y la app digan lo mismo.
function filasLiquidacion(egresosMes, repo) {
  const liq = calcularLiquidacion(egresosMes, repo.socios());
  if (!liq.total) return [];
  return [
    { Concepto: "", Monto: "" },
    { Concepto: "¿Quién le debe a quién? (partes iguales)", Monto: "" },
    { Concepto: "Pagado de su bolsa entre todos", Monto: liq.total },
    { Concepto: "Le toca a cada socio", Monto: liq.cuota },
    ...(liq.transferencias.length
      ? liq.transferencias.map((t) => ({ Concepto: `${t.de} le debe a ${t.a}`, Monto: t.monto }))
      : [{ Concepto: "Están a mano", Monto: 0 }]),
  ];
}

/**
 * Reporte de un mes. Si se pasa `pagador` ("caja" o uid de un socio),
 * solo incluye los gastos que pagó esa persona (reporte por socio).
 */
export async function downloadMonthReport(repo, month, pagador = null) {
  if (!window.XLSX) {
    showToast("No se pudo generar el Excel: necesitas conexión a internet para cargarlo.", "error");
    return false;
  }
  try {
    // Con Ingresos oculto no se lee esa colección (ahorra lecturas).
    const [ingresos, egresos] = await Promise.all([
      MOSTRAR_INGRESOS
        ? snapshotOnce((cb, onErr) => repo.subscribeIngresos(cb, onErr, monthRange(month)))
        : Promise.resolve([]),
      snapshotOnce((cb, onErr) => repo.subscribeEgresos(cb, onErr, monthRange(month))),
    ]);
    const ingresosMes = ingresos.filter((r) => monthKey(r.fechaPercepcion) === month);
    let egresosMes = egresos.filter((r) => monthKey(r.fechaVencimiento) === month);
    const mesTexto = capitalize(monthLabel(month));
    const workbook = window.XLSX.utils.book_new();
    let archivo;

    if (pagador) {
      egresosMes = egresosMes.filter((r) => r.pagadoPor === pagador);
      const pagados = egresosMes.filter((r) => r.estado === "Pagado");
      const nombre = repo.nombrePagador(pagador);
      window.XLSX.utils.book_append_sheet(workbook, window.XLSX.utils.json_to_sheet([
        { Concepto: `Pagado por ${nombre} en ${mesTexto}`, Monto: sum(pagados) },
        { Concepto: "Con comprobante", Monto: sum(pagados.filter((r) => r.tieneComprobante)) },
        { Concepto: "Sin comprobante", Monto: sum(pagados.filter((r) => !r.tieneComprobante)) },
        { Concepto: "Número de gastos pagados", Monto: pagados.length },
        { Concepto: "Pendientes asignados (aún no pagados)", Monto: sum(egresosMes.filter((r) => r.estado !== "Pagado")) },
      ]), "Resumen");
      window.XLSX.utils.book_append_sheet(workbook, buildEgresosSheet(egresosMes, repo), "Gastos");
      archivo = `Medicar - Gastos de ${nombre} - ${mesTexto}.xlsx`;
    } else {
      window.XLSX.utils.book_append_sheet(workbook, buildResumenSheet(month, ingresosMes, egresosMes, repo), "Resumen");
      if (MOSTRAR_INGRESOS) window.XLSX.utils.book_append_sheet(workbook, buildIngresosSheet(ingresosMes), "Ingresos");
      window.XLSX.utils.book_append_sheet(workbook, buildEgresosSheet(egresosMes, repo), "Gastos");
      window.XLSX.utils.book_append_sheet(workbook, buildSociosSheet(egresosMes, repo), "Por socio");
      archivo = `Medicar - Reporte ${mesTexto}.xlsx`;
    }

    window.XLSX.writeFile(workbook, nombreArchivo(archivo));
    showToast("Reporte descargado", "success");
    return true;
  } catch (err) {
    if (!err?.yaReportado) reportError(err, "reportes.excel", "No se pudo generar el reporte. Intenta de nuevo.");
    return false;
  }
}
