// ============================================================
// utils/errors.js — AVISO DE ERRORES SILENCIOSOS (obligatorio Code-Reset)
//
// Problema: si guardar un ingreso falla y nadie lo ve, ese dato
// "desaparece" sin que el socio se entere. Aquí:
//  1. Se atrapan errores globales (window.onerror y promesas sin catch).
//  2. Cada error se avisa en pantalla con un toast rojo.
//  3. Si ya hay negocio activo, se guarda en negocios/{id}/errores
//     para revisarlo después en Firebase Console (o avisar por n8n).
//
// No importa Firebase de forma estática: así la landing sigue
// cargando rápido. El guardado se conecta desde app.js con
// setErrorSink() en cuanto el socio entra.
// ============================================================

import { showToast } from "./toast.js";
import { APP_VERSION } from "./version.js";

let sink = null; // función async (registro) => guarda en Firestore
const pending = [];
const MAX_PENDING = 20; // evita crecer sin límite si un error se repite en bucle

let generacion = 0; // cambia con cada sesión: un envío viejo no toca la cola nueva

export function setErrorSink(fn) {
  sink = fn;
  generacion++;
  // Al cerrar sesión (fn = null) se descarta la cola: si no, los errores
  // de un socio se guardarían a nombre del siguiente que entre.
  if (!fn) pending.length = 0;
  flush();
}

let flushing = false; // candado: un solo envío a la vez (evita duplicados/pérdidas)

async function flush() {
  if (!sink || flushing) return;
  flushing = true;
  const miGeneracion = generacion;
  try {
    while (pending.length && sink && miGeneracion === generacion) {
      const r = pending[0];
      try {
        await sink(r);
        if (pending[0] === r) pending.shift();
      } catch (e) {
        // Último recurso: si ni el reporte se puede guardar (sin red),
        // queda en la cola y se reintenta con el siguiente error.
        console.error("No se pudo guardar el error:", e);
        return;
      }
    }
  } finally {
    flushing = false;
    // Si cambió la sesión mientras se enviaba, procesar lo de la nueva.
    if (miGeneracion !== generacion && pending.length) flush();
  }
}

/**
 * Reporta un error: lo muestra al usuario y lo guarda.
 * @param {unknown} err  el error atrapado
 * @param {string} origen  dónde pasó, ej. "ingresos.guardar"
 * @param {string|null} [userMessage]  texto amigable para la pantalla
 *        (null = no mostrar nada; quien llama ya avisó a su manera)
 */
export function reportError(err, origen, userMessage) {
  console.error(`[${origen}]`, err);
  if (userMessage !== null) showToast(userMessage || "Algo salió mal. Si se repite, avisa a soporte.", "error");
  if (pending.length < MAX_PENDING) {
    pending.push({
      origen: String(origen).slice(0, 100),
      mensaje: String(err?.message || err || "Error desconocido").slice(0, 1000),
      codigo: String(err?.code || "").slice(0, 100),
      version: APP_VERSION,
      agente: navigator.userAgent.slice(0, 300),
    });
  }
  flush();
}

window.addEventListener("error", (e) => {
  reportError(e.error || e.message, "window.onerror");
});
window.addEventListener("unhandledrejection", (e) => {
  reportError(e.reason, "promesa-sin-catch");
});
