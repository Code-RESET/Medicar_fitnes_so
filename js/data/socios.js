// ============================================================
// data/socios.js — lectura de socios (perfil y lista).
// El documento /socios/{uid} decide si alguien puede usar la app
// y con qué rol. Las reglas de Firestore lo vuelven a revisar en
// el servidor: esta lectura es solo para pintar la pantalla.
// ============================================================

import { db } from "../firebase-config.js";
import {
  doc, getDocFromServer, collection, getDocsFromServer,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { conTiempo } from "../utils/red.js";

// Color fijo por socio (requisito: mismo color en todas las gráficas).
// Si el admin guarda `color` en el socio, se usa ese.
const PALETA = ["#9ACD32", "#4FC3F7", "#FFB74D", "#BA68C8", "#F06292"];

const COLOR_OK = /^#[0-9a-fA-F]{6}$/;

let cache = null;

// Se llama al cerrar sesión: otro usuario no debe ver datos en caché del anterior.
export function limpiarCacheSocios() { cache = null; }

export async function cargarPerfil(uid) {
  const snap = await conTiempo(getDocFromServer(doc(db, "socios", uid)));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function listarSocios({ refrescar = false } = {}) {
  if (cache && !refrescar) return cache;
  const snap = await conTiempo(getDocsFromServer(collection(db, "socios")));
  cache = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
    // Solo se acepta un color "#RRGGBB": el color va dentro de style="" y
    // un texto raro ahí podría romper el HTML.
    .map((s, i) => ({ ...s, color: COLOR_OK.test(s.color || "") ? s.color : PALETA[i % PALETA.length] }));
  return cache;
}

export function iniciales(nombre = "") {
  return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
}
