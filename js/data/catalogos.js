// ============================================================
// data/catalogos.js — categorías y proveedores.
// Mismo formato para ambos: { nombre, activo }. Nunca se borran,
// se desactivan, para que los gastos viejos sigan mostrando su nombre.
// ============================================================

import { db } from "../firebase-config.js";
import {
  collection, getDocsFromServer, addDoc, doc, updateDoc, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { conTiempo } from "../utils/red.js";

export const CATEGORIAS_SUGERIDAS = [
  "Renta", "Servicios", "Sueldos", "Insumos médicos", "Equipo",
  "Mantenimiento", "Publicidad", "Impuestos", "Deudas", "Otro",
];

const cache = {};

export function limpiarCacheCatalogos() {
  for (const k of Object.keys(cache)) delete cache[k];
}

export async function listar(coleccion, { refrescar = false } = {}) {
  if (cache[coleccion] && !refrescar) return cache[coleccion];
  const snap = await conTiempo(getDocsFromServer(collection(db, coleccion)));
  cache[coleccion] = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
  return cache[coleccion];
}

export async function crear(coleccion, nombre) {
  const ref = await addDoc(collection(db, coleccion), {
    nombre: nombre.trim().slice(0, 80),
    activo: true,
    createdAt: serverTimestamp(),
  });
  delete cache[coleccion];
  return ref.id;
}

export async function cambiarActivo(coleccion, id, activo) {
  await updateDoc(doc(db, coleccion, id), { activo, updatedAt: serverTimestamp() });
  delete cache[coleccion];
}

// Mapa id -> nombre para pintar tablas rápido.
export function mapaNombres(lista) {
  return Object.fromEntries(lista.map((x) => [x.id, x.nombre]));
}
