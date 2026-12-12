// ============================================================
// utils/errores.js — AVISO DE ERRORES SILENCIOSOS (obligatorio Code-Reset)
//
// Problema que resuelve: si guardar un gasto falla y nadie lo ve,
// ese gasto "desaparece". Aquí:
//  1. Se atrapan errores globales (window.onerror y promesas sin catch).
//  2. Cada error se muestra en un aviso visible en pantalla.
//  3. Se guarda en la colección `errores` de Firestore para que el
//     admin los vea en el Inicio (y después avisar a Angel por n8n).
//  4. Si todavía no hay sesión, se guardan en memoria y se envían
//     en cuanto el usuario entra.
// ============================================================

import { auth, db } from "../firebase-config.js";
import { APP_VERSION } from "../version.js";
import {
  collection, addDoc, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const pendientes = [];
let enviando = false; // evita un ciclo infinito si falla el propio reporte

function mostrarAviso(texto) {
  let barra = document.getElementById("aviso-error");
  if (!barra) {
    barra = document.createElement("div");
    barra.id = "aviso-error";
    barra.className = "aviso-error";
    barra.setAttribute("role", "alert");
    document.body.appendChild(barra);
  }
  barra.textContent = `⚠️ ${texto}`;
  barra.hidden = false;
  clearTimeout(barra._t);
  barra._t = setTimeout(() => { barra.hidden = true; }, 8000);
}

async function enviar(registro) {
  const user = auth.currentUser;
  if (!user) { pendientes.push(registro); return; }
  if (enviando) return;
  enviando = true;
  try {
    await addDoc(collection(db, "errores"), { ...registro, uid: user.uid, fecha: serverTimestamp() });
  } catch (e) {
    // Último recurso: si ni el reporte se puede guardar, al menos consola.
    console.error("No se pudo guardar el error en Firestore:", e, registro);
  } finally {
    enviando = false;
  }
}

/**
 * Reporta un error. Usar en cada catch de operaciones importantes.
 * @param {unknown} err  el error atrapado
 * @param {string} origen  dónde pasó, ej. "gastos.guardar"
 * @param {string} [mensajeUsuario]  texto amigable para la pantalla
 */
export function reportarError(err, origen, mensajeUsuario) {
  const mensaje = String(err?.message || err || "Error desconocido").slice(0, 1000);
  console.error(`[${origen}]`, err);
  mostrarAviso(mensajeUsuario || "Algo falló. Ya quedó registrado para revisión.");
  enviar({
    mensaje,
    origen: String(origen).slice(0, 120),
    stack: String(err?.stack || "").slice(0, 4000),
    url: location.href.slice(0, 300),
    userAgent: navigator.userAgent.slice(0, 300),
    appVersion: APP_VERSION,
  });
}

// Se llama al iniciar sesión para mandar lo que quedó en cola.
export function enviarPendientes() {
  while (pendientes.length) enviar(pendientes.shift());
}

window.addEventListener("error", (e) => {
  reportarError(e.error || e.message, "window.onerror");
});

window.addEventListener("unhandledrejection", (e) => {
  reportarError(e.reason, "unhandledrejection");
});
