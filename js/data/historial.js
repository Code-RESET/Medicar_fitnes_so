// ============================================================
// data/historial.js — Historial de cambios (v16)
//
// Cada vez que alguien crea, edita o borra un gasto/ingreso, o cierra
// o reabre un mes, se escribe un renglón en negocios/{id}/historial,
// EN EL MISMO writeBatch que el cambio: o se guardan los dos, o nada.
// Las reglas no dejan editar ni borrar el historial (solo crear y leer),
// así queda un registro de quién hizo qué y cuándo.
// ============================================================

import { db } from "../firebase-config.js";
import {
  collection, doc, query, orderBy, limit, onSnapshot, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const ACCIONES = ["crear", "editar", "borrar", "cerrar-mes", "reabrir-mes"];

/**
 * Agrega una entrada de historial a un writeBatch ya abierto.
 * @param {WriteBatch} batch
 * @param {{negocioId:string, uid:string, nombre:string}} quien
 * @param {{accion:string, coleccion:string, docId:string, descripcion:string, monto?:number}} que
 */
export function anotarEnBatch(batch, quien, que) {
  if (!ACCIONES.includes(que.accion)) throw new Error(`Acción de historial inválida: ${que.accion}`);
  const ref = doc(collection(db, "negocios", quien.negocioId, "historial"));
  batch.set(ref, {
    accion: que.accion,
    coleccion: que.coleccion,
    docId: que.docId,
    descripcion: String(que.descripcion || "").slice(0, 120),
    monto: Number(que.monto) || 0,
    uid: quien.uid,
    nombre: String(quien.nombre || "").slice(0, 60),
    fecha: serverTimestamp(),
  });
  return ref.id; // v17: cola-offline.js lo usa para saber si el cambio subió
}

/**
 * Escucha las últimas `cuantos` entradas (más nuevas primero).
 * La pantalla pide 20 y, con "Ver más", vuelve a pedir 20 más (paginado).
 */
export function escucharHistorial(negocioId, cuantos, callback, onError) {
  const q = query(collection(db, "negocios", negocioId, "historial"), orderBy("fecha", "desc"), limit(cuantos));
  return onSnapshot(q, (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })), snap.size >= cuantos), onError);
}
