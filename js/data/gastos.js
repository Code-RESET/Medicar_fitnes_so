// ============================================================
// data/gastos.js — lectura y escritura de gastos.
//
// Decisiones:
//  - Crear un gasto, sus artículos y su registro de bitácora va en un
//    solo writeBatch: o se guarda todo o no se guarda nada.
//  - Nunca se borra: anular = { anulado: true, motivoAnulacion }.
//  - Las consultas usan SOLO rango por fechaGasto. Los filtros por
//    socio/categoría/estado se aplican en el teléfono. Así no hay que
//    crear índices compuestos en Firebase, y con 3 socios el volumen
//    de un mes es pequeño.
// ============================================================

import { db } from "../firebase-config.js";
import {
  collection, doc, query, where, orderBy, getDocsFromServer, writeBatch, runTransaction, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { conTiempo } from "../utils/red.js";

export const FORMAS_PAGO = ["Efectivo", "Transferencia", "Tarjeta", "Domiciliado"];
export const ESTADOS = ["Pagado", "Pendiente"];
export const MONTO_MAX_CENTAVOS = 100000000; // $1,000,000.00 (mismo tope que firestore.rules)
export const PAGADO_POR = { caja_comun: "Caja del consultorio", socio: "Bolsa propia del socio" };

export async function listarGastosRango(inicio, fin) {
  const q = query(
    collection(db, "gastos"),
    where("fechaGasto", ">=", inicio),
    where("fechaGasto", "<", fin),
    orderBy("fechaGasto", "desc"),
  );
  const snap = await conTiempo(getDocsFromServer(q));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listarItems(gastoId) {
  const snap = await conTiempo(getDocsFromServer(collection(db, "gastos", gastoId, "items")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// La bitácora tiene id "<gastoId>_<version>": las reglas exigen que cada
// versión del gasto tenga su entrada en el mismo batch/transacción.
function datosBitacora(uid, accion, docId, antes, despues) {
  return {
    accion, coleccion: "gastos", docId, socioId: uid,
    fecha: serverTimestamp(), antes: antes ?? null, despues: despues ?? null,
  };
}

const refBitacora = (gastoId, version) => doc(db, "bitacora", `${gastoId}_${version}`);

/**
 * Alta: gasto + artículos + bitácora en un solo writeBatch (todo o nada).
 * Un batch, a diferencia de una transacción, se queda en cola sin red y se
 * envía solo al volver la señal.
 * @param {object} datos  campos del gasto (sin createdBy/updatedBy/anulado)
 * @param {Array} items   [{ descripcion, cantidad, precioUnitarioCentavos }]
 * @param {string} uid    usuario que captura
 */
export async function crearGasto(datos, items, uid) {
  const batch = writeBatch(db);
  const ref = doc(collection(db, "gastos"));
  batch.set(ref, {
    ...datos,
    anulado: false,
    itemsCount: items.length,
    version: 1,
    createdBy: uid,
    updatedBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  for (const it of items) {
    batch.set(doc(collection(ref, "items")), {
      descripcion: it.descripcion,
      cantidad: it.cantidad,
      precioUnitarioCentavos: it.precioUnitarioCentavos,
      subtotalCentavos: subtotal(it),
    });
  }
  batch.set(refBitacora(ref.id, 1), datosBitacora(uid, "crear", ref.id, null, datos));
  await batch.commit();
  return ref.id;
}

export function subtotal(it) {
  return Math.round(it.cantidad * it.precioUnitarioCentavos);
}

/**
 * Editar y anular usan una TRANSACCIÓN: lee la versión actual del gasto en el
 * servidor y escribe la siguiente. Si otro socio lo cambió al mismo tiempo,
 * Firestore reintenta con los datos nuevos (no se pisan cambios) y el "antes"
 * de la bitácora siempre es el real.
 */
async function escribirVersion(gastoId, uid, accion, construir) {
  const ref = doc(db, "gastos", gastoId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw Object.assign(new Error("El gasto ya no existe."), { code: "not-found" });
    const actual = snap.data();
    const version = (actual.version || 0) + 1;
    const { cambios, despues } = construir(actual);
    const antes = Object.fromEntries(Object.keys(despues).map((k) => [k, actual[k] ?? null]));
    tx.update(ref, { ...cambios, version, updatedBy: uid, updatedAt: serverTimestamp() });
    tx.set(refBitacora(gastoId, version), datosBitacora(uid, accion, gastoId, antes, despues));
  });
}

export async function actualizarGasto(gasto, cambios, uid) {
  await escribirVersion(gasto.id, uid, "editar", () => ({ cambios, despues: cambios }));
}

export async function anularGasto(gasto, motivo, uid) {
  const m = motivo.slice(0, 200);
  await escribirVersion(gasto.id, uid, "anular", () => ({
    cambios: { anulado: true, motivoAnulacion: m },
    despues: { anulado: true, motivoAnulacion: m },
  }));
}
