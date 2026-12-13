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
  collection, doc, query, where, orderBy, getDocsFromServer, writeBatch, serverTimestamp,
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

function registroBitacora(batch, uid, accion, docId, antes, despues) {
  batch.set(doc(collection(db, "bitacora")), {
    accion, coleccion: "gastos", docId, socioId: uid,
    fecha: serverTimestamp(), antes: antes ?? null, despues: despues ?? null,
  });
}

/**
 * @param {object} datos  campos del gasto (sin createdBy/updatedBy/anulado)
 * @param {Array} items   [{ descripcion, cantidad, precioUnitarioCentavos }]
 * @param {string} uid    usuario que captura
 */
export async function crearGasto(datos, items, uid) {
  const batch = writeBatch(db);
  const ref = doc(collection(db, "gastos"));
  const gasto = {
    ...datos,
    anulado: false,
    itemsCount: items.length,
    createdBy: uid,
    updatedBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  batch.set(ref, gasto);
  for (const it of items) {
    batch.set(doc(collection(ref, "items")), {
      descripcion: it.descripcion,
      cantidad: it.cantidad,
      precioUnitarioCentavos: it.precioUnitarioCentavos,
      subtotalCentavos: Math.round(it.cantidad * it.precioUnitarioCentavos),
    });
  }
  registroBitacora(batch, uid, "crear", ref.id, null, datos);
  await batch.commit();
  return ref.id;
}

export async function actualizarGasto(gasto, cambios, uid) {
  const batch = writeBatch(db);
  batch.update(doc(db, "gastos", gasto.id), { ...cambios, updatedBy: uid, updatedAt: serverTimestamp() });
  const antes = Object.fromEntries(Object.keys(cambios).map((k) => [k, gasto[k] ?? null]));
  registroBitacora(batch, uid, "editar", gasto.id, antes, cambios);
  await batch.commit();
}

export async function anularGasto(gasto, motivo, uid) {
  const batch = writeBatch(db);
  batch.update(doc(db, "gastos", gasto.id), {
    anulado: true,
    motivoAnulacion: motivo.slice(0, 200),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });
  registroBitacora(batch, uid, "anular", gasto.id, { anulado: false }, { anulado: true, motivoAnulacion: motivo });
  await batch.commit();
}
