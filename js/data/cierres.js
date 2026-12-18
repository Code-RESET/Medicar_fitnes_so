// ============================================================
// data/cierres.js — Cierre de mes (v16)
//
// "Cerrar" un mes = crear el documento negocios/{id}/cierres/{AAAA-MM}.
// Mientras exista, las REGLAS de Firestore rechazan crear, editar o
// borrar gastos/ingresos con fecha de ese mes (no es solo la pantalla:
// lo impide el servidor). "Reabrir" = borrar ese documento.
// Las dos acciones quedan en el historial.
// ============================================================

import { db } from "../firebase-config.js";
import {
  doc, onSnapshot, writeBatch, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { anotarEnBatch } from "./historial.js";

/** Escucha si el mes está cerrado. callback(null) = abierto. */
export function escucharCierre(negocioId, mes, callback, onError) {
  return onSnapshot(
    doc(db, "negocios", negocioId, "cierres", mes),
    (snap) => callback(snap.exists() ? snap.data() : null),
    onError
  );
}

export async function cerrarMes(quien, mes) {
  const batch = writeBatch(db);
  batch.set(doc(db, "negocios", quien.negocioId, "cierres", mes), {
    cerradoPor: quien.uid,
    cerradoPorNombre: quien.nombre,
    cerradoEn: serverTimestamp(),
  });
  anotarEnBatch(batch, quien, { accion: "cerrar-mes", coleccion: "cierres", docId: mes, descripcion: `Cerró el mes ${mes}` });
  await batch.commit();
}

export async function reabrirMes(quien, mes) {
  const batch = writeBatch(db);
  batch.delete(doc(db, "negocios", quien.negocioId, "cierres", mes));
  anotarEnBatch(batch, quien, { accion: "reabrir-mes", coleccion: "cierres", docId: mes, descripcion: `Reabrió el mes ${mes}` });
  await batch.commit();
}
