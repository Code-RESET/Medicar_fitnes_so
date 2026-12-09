// ============================================================
// core/errores.js
// AVISO DE ERRORES SILENCIOSOS (obligatorio en toda app Code-Reset).
//
// Problema que resuelve: si un guardado falla y nadie lo ve, un
// gasto puede "desaparecer" sin que nadie se entere. Aquí:
//   1. Se atrapan TODOS los errores no manejados del navegador
//      (window "error" + "unhandledrejection").
//   2. Los módulos reportan a mano los suyos con reportarError().
//   3. El usuario ve un aviso (toast), nunca un silencio.
//   4. Se guardan en Firestore, colección `errores`, para que el
//      administrador (y Angel) los revise. Si todavía no hay sesión
//      o no hay red, se guardan en una cola local y se suben después.
// ============================================================

import { showToast } from "../utils/toast.js";
import { APP_VERSION } from "../utils/version.js";

const COLA_KEY = "socios-errores-pendientes";
const MAX_COLA = 20;
const TOAST_CADA_MS = 10000; // máximo un aviso cada 10 s (no saturar)

let uidActual = null;
let ultimoToast = 0;
let subiendo = false;

// ---------- Cola local ----------
function leerCola() {
  try {
    return JSON.parse(localStorage.getItem(COLA_KEY)) || [];
  } catch {
    return [];
  }
}

function guardarCola(cola) {
  try {
    localStorage.setItem(COLA_KEY, JSON.stringify(cola.slice(-MAX_COLA)));
  } catch {
    // Sin almacenamiento disponible: el error ya se mostró en consola y toast.
  }
}

// ---------- Normalización ----------
function recortar(texto, max) {
  return String(texto ?? "").slice(0, max);
}

function normalizar(error, contexto) {
  return {
    mensaje: recortar(error?.message || error, 500) || "Error desconocido",
    codigo: recortar(error?.code, 100),
    stack: recortar(error?.stack, 2000),
    contexto: recortar(contexto, 100),
    ruta: recortar(location.hash, 100),
    version: APP_VERSION,
    agente: recortar(navigator.userAgent, 300),
    fechaLocal: new Date().toISOString(),
  };
}

// Errores que no son de la app (extensiones del navegador, avisos
// benignos del motor de layout) y solo harían ruido.
function esRuido(mensaje, origen) {
  if (origen && /^(chrome|moz|safari)-extension:/.test(origen)) return true;
  return /ResizeObserver loop/.test(mensaje);
}

// ---------- API pública ----------
export function reportarError(error, contexto = "", { avisar = true } = {}) {
  console.error(`[${contexto || "error"}]`, error);
  const registro = normalizar(error, contexto);

  if (avisar && Date.now() - ultimoToast > TOAST_CADA_MS) {
    ultimoToast = Date.now();
    showToast("Algo falló. El error quedó registrado para revisión.", "error");
  }

  guardarCola([...leerCola(), registro]);
  subirCola();
}

// Llamar al iniciar sesión (con perfil válido) y con null al salir.
export function conectarErrores(uid) {
  uidActual = uid;
  if (uid) subirCola();
}

// Sube la cola a Firestore. Si falla, se queda en la cola para el
// siguiente intento. NUNCA reporta su propio fallo con reportarError
// (eso haría un ciclo infinito de errores).
async function subirCola() {
  if (!uidActual || subiendo) return;
  const cola = leerCola();
  if (cola.length === 0) return;

  subiendo = true;
  try {
    // Importación dinámica: no cargar el SDK de Firestore en la landing.
    const { db } = await import("../firebase-config.js");
    const { collection, addDoc, serverTimestamp } = await import(
      "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"
    );
    const pendientes = [];
    for (const registro of cola) {
      try {
        await addDoc(collection(db, "errores"), { ...registro, uid: uidActual, fecha: serverTimestamp() });
      } catch (e) {
        console.warn("No se pudo subir un error a Firestore:", e);
        pendientes.push(registro);
      }
    }
    guardarCola(pendientes);
  } catch (e) {
    console.warn("No se pudo cargar Firestore para subir errores:", e);
  } finally {
    subiendo = false;
  }
}

// Para el indicador del administrador: cuántos errores hubo en los
// últimos `dias` días. Devuelve null si no se pudo consultar.
export async function contarErroresRecientes(dias = 7) {
  try {
    const { db } = await import("../firebase-config.js");
    const { collection, query, where, getCountFromServer, Timestamp } = await import(
      "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"
    );
    const desde = Timestamp.fromMillis(Date.now() - dias * 86400000);
    const snap = await getCountFromServer(query(collection(db, "errores"), where("fecha", ">=", desde)));
    return snap.data().count;
  } catch (e) {
    reportarError(e, "contar-errores", { avisar: false });
    return null;
  }
}

// ---------- Captura global ----------
export function initErrores() {
  window.addEventListener("error", (event) => {
    if (esRuido(event.message, event.filename)) return;
    reportarError(event.error || event.message, "window.onerror");
  });

  window.addEventListener("unhandledrejection", (event) => {
    reportarError(event.reason, "promesa-sin-catch");
  });

  // Al recuperar la red, intentar subir lo pendiente.
  window.addEventListener("online", subirCola);
}
