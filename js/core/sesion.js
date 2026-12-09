// ============================================================
// core/sesion.js
// Cierre automático de sesión por inactividad. Son datos
// financieros de 3 dueños: un celular olvidado en el consultorio
// con la app abierta no debe quedar con acceso indefinido.
//
// Se mide con la HORA de la última actividad (no con un contador),
// así funciona aunque el teléfono suspenda la pestaña: al volver,
// se compara contra el reloj y si ya pasó el límite, se cierra.
// ============================================================

import { showToast } from "../utils/toast.js";

const EVENTOS = ["pointerdown", "keydown", "touchstart", "wheel"];
const REVISAR_CADA_MS = 30000;

let ultimaActividad = Date.now();
let intervalo = null;
let avisado = false;
let config = null;

function marcarActividad() {
  ultimaActividad = Date.now();
  avisado = false;
}

function revisar() {
  if (!config) return;
  const inactivoMs = Date.now() - ultimaActividad;
  const limiteMs = config.minutos * 60000;

  if (inactivoMs >= limiteMs) {
    const { onExpirar } = config;
    detenerVigilancia();
    onExpirar();
    return;
  }
  if (!avisado && inactivoMs >= limiteMs - 60000) {
    avisado = true;
    showToast("Tu sesión se cerrará en 1 minuto por inactividad.");
  }
}

function alCambiarVisibilidad() {
  if (document.visibilityState === "visible") revisar();
}

export function iniciarVigilancia({ minutos = 15, onExpirar }) {
  detenerVigilancia();
  config = { minutos, onExpirar };
  marcarActividad();
  EVENTOS.forEach((ev) => window.addEventListener(ev, marcarActividad, { passive: true }));
  document.addEventListener("visibilitychange", alCambiarVisibilidad);
  intervalo = setInterval(revisar, REVISAR_CADA_MS);
}

export function detenerVigilancia() {
  EVENTOS.forEach((ev) => window.removeEventListener(ev, marcarActividad));
  document.removeEventListener("visibilitychange", alCambiarVisibilidad);
  clearInterval(intervalo);
  intervalo = null;
  config = null;
}
