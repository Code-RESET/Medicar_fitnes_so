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

import { toDate, monthKey, monthLabel } from "./format.js";
import { reportError } from "./errors.js";
import { showToast } from "./toast.js";

function snapshotOnce(subscribeFn) {
  return new Promise((resolve) => {
    let unsubscribe = null;
    let readyToStop = false;
    let resolved = false;

    const stop = () => {
      readyToStop = true;
      unsubscribe?.();
    };

    unsubscribe = subscribeFn((records) => {
      if (resolved) return;
      resolved = true;
      resolve(records);
      // Si subscribeFn llama a este callback de forma síncrona (antes de
      // que termine de asignar `unsubscribe` arriba), esperamos a que esa
      // asignación exista para no invocar undefined.
      if (unsubscribe) stop();
    });

    if (resolved && !readyToStop) stop();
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
  const pagadores = [...repo.socios().map((s) => s.uid), "caja"];
  const rows = [];
  months.forEach((m) => {
    const egresosMes = egresos.filter((r) => monthKey(r.fechaVencimiento) === m);
    pagadores.forEach((p) => {
      const recs = egresosMes.filter((r) => r.pagadoPor === p);
      if (!recs.length) return;
      const sinComp = recs.filter((r) => !r.tieneComprobante);
      rows.push({
        Mes: capitalize(monthLabel(m)),
        "Quién pagó": repo.nombrePagador(p),
        "Total pagado": sum(recs),
        Gastos: recs.length,
        "Con comprobante": sum(recs) - sum(sinComp),
        "Sin comprobante": sum(sinComp),
      });
    });
  });
  return window.XLSX.utils.json_to_sheet(rows.length ? rows : [{ Mes: "Sin gastos registrados" }]);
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
    reportError(err, "respaldo.excel", "No se pudo generar el respaldo. Intenta de nuevo.");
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
  const rows = [
    { Concepto: `Reporte de ${capitalize(monthLabel(month))}`, Monto: "" },
    { Concepto: "Total ingresos", Monto: sum(ingresosMes) },
    { Concepto: "Total gastos", Monto: sum(egresosMes) },
    { Concepto: "Balance (ingresos − gastos)", Monto: sum(ingresosMes) - sum(egresosMes) },
    { Concepto: "Gastos sin comprobante", Monto: sum(egresosMes.filter((r) => !r.tieneComprobante)) },
    { Concepto: "", Monto: "" },
    { Concepto: "¿Quién puso dinero?", Monto: "" },
    ...[...repo.socios().map((s) => s.uid), "caja"].map((p) => ({
      Concepto: repo.nombrePagador(p),
      Monto: sum(egresosMes.filter((r) => r.pagadoPor === p)),
    })),
  ];
  const sheet = window.XLSX.utils.json_to_sheet(rows);
  sheet["!cols"] = [{ wch: 34 }, { wch: 16 }];
  return sheet;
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
    const [ingresos, egresos] = await Promise.all([
      snapshotOnce(repo.subscribeIngresos),
      snapshotOnce(repo.subscribeEgresos),
    ]);
    const ingresosMes = ingresos.filter((r) => monthKey(r.fechaPercepcion) === month);
    let egresosMes = egresos.filter((r) => monthKey(r.fechaVencimiento) === month);
    const mesTexto = capitalize(monthLabel(month));
    const workbook = window.XLSX.utils.book_new();
    let archivo;

    if (pagador) {
      egresosMes = egresosMes.filter((r) => r.pagadoPor === pagador);
      const nombre = repo.nombrePagador(pagador);
      window.XLSX.utils.book_append_sheet(workbook, window.XLSX.utils.json_to_sheet([
        { Concepto: `Pagado por ${nombre} en ${mesTexto}`, Monto: sum(egresosMes) },
        { Concepto: "Con comprobante", Monto: sum(egresosMes.filter((r) => r.tieneComprobante)) },
        { Concepto: "Sin comprobante", Monto: sum(egresosMes.filter((r) => !r.tieneComprobante)) },
        { Concepto: "Número de gastos", Monto: egresosMes.length },
      ]), "Resumen");
      window.XLSX.utils.book_append_sheet(workbook, buildEgresosSheet(egresosMes, repo), "Gastos");
      archivo = `Medicar - Gastos de ${nombre} - ${mesTexto}.xlsx`;
    } else {
      window.XLSX.utils.book_append_sheet(workbook, buildResumenSheet(month, ingresosMes, egresosMes, repo), "Resumen");
      window.XLSX.utils.book_append_sheet(workbook, buildIngresosSheet(ingresosMes), "Ingresos");
      window.XLSX.utils.book_append_sheet(workbook, buildEgresosSheet(egresosMes, repo), "Gastos");
      window.XLSX.utils.book_append_sheet(workbook, buildSociosSheet(egresosMes, repo), "Por socio");
      archivo = `Medicar - Reporte ${mesTexto}.xlsx`;
    }

    window.XLSX.writeFile(workbook, nombreArchivo(archivo));
    showToast("Reporte descargado", "success");
    return true;
  } catch (err) {
    reportError(err, "reportes.excel", "No se pudo generar el reporte. Intenta de nuevo.");
    return false;
  }
}
