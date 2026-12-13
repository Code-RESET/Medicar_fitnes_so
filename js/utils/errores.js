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
  collection, addDoc, doc, setDoc, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const pendientes = [];
const MAX_PENDIENTES = 50; // evita crecer sin límite si un error se repite en bucle
let socioActivo = false; // lo pone auth.js cuando confirma el perfil
let enviando = null; // promesa del envío en curso (evita envíos en paralelo)

// Un usuario que todavía no es socio activo solo puede dejar UN reporte con
// id = su uid (las reglas lo limitan así para que nadie inunde la colección).
export function marcarSocioActivo(v) {
  socioActivo = v;
}

export function mostrarAviso(texto) {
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

// Envía los reportes de uno en uno. Si llega un error mientras otro se está
// enviando (pasa siempre que no hay red), se ENCOLA; antes se descartaba.
function enviar(registro) {
  if (registro && pendientes.length < MAX_PENDIENTES) pendientes.push(registro);
  if (!auth.currentUser) return Promise.resolve();
  if (enviando) return enviando; // ya hay un envío en curso: esperar ese mismo
  enviando = (async () => {
    try {
      while (pendientes.length && auth.currentUser) {
        const r = pendientes[0];
        const uid = auth.currentUser.uid;
        const datos = { ...r, uid, fecha: serverTimestamp() };
        if (socioActivo) await addDoc(collection(db, "errores"), datos);
        else await setDoc(doc(db, "errores", uid), datos);
        pendientes.shift();
      }
    } catch (e) {
      // Último recurso: si ni el reporte se puede guardar, al menos consola.
      // Se queda en la cola y se reintenta en el siguiente error o al volver la red.
      console.error("No se pudo guardar el error en Firestore:", e);
    } finally {
      enviando = null;
    }
  })();
  return enviando;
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
  return enviar();
}

window.addEventListener("online", () => enviar());

window.addEventListener("error", (e) => {
  reportarError(e.error || e.message, "window.onerror");
});

window.addEventListener("unhandledrejection", (e) => {
  reportarError(e.reason, "unhandledrejection");
});
