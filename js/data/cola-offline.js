// ============================================================
// data/cola-offline.js — guardar sin internet (v17)
//
// Con la caché offline de Firestore (firebase-config.js) un cambio se
// guarda primero en el teléfono y Firebase lo sube solo cuando regresa
// la señal. El problema: `await batch.commit()` NO termina hasta que el
// servidor confirma, así que sin red el botón "Guardar" se quedaría
// girando para siempre. Este módulo:
//
//   1. Lanza el commit y espera como máximo ESPERA_MS. Si el servidor no
//      contesta (o ya sabemos que no hay red), responde "en-cola": la
//      pantalla se cierra y avisa "se subirá al volver la señal".
//   2. Anota el cambio en una lista (localStorage) para el indicador
//      "N por subir" y para revisarlo si la app se cierra antes de subir.
//   3. Si al subir el servidor lo RECHAZA (p. ej. el mes se cerró
//      mientras tanto), avisa con el nombre del gasto. Sin esto el gasto
//      desaparecería de la lista sin explicación.
//
// Analogía del taller: es la libreta de pendientes. Si no está el
// cliente, anotas el trabajo y lo entregas cuando llegue; y si al
// llegar ya no lo acepta, te enteras y se lo dices al técnico.
// ============================================================

import { db } from "../firebase-config.js";
import { doc, getDocFromServer, waitForPendingWrites } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { reportError } from "../utils/errors.js";
import { showToast } from "../utils/toast.js";

const ESPERA_MS = 2500;
const CLAVE = "medicar-por-subir";
const oyentes = new Set();

function leer() {
  try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch { return []; }
}
function escribir(lista) {
  try { localStorage.setItem(CLAVE, JSON.stringify(lista)); } catch { /* sin espacio: solo se pierde el contador */ }
  oyentes.forEach((fn) => fn(lista.length));
}
function quitar(id) {
  escribir(leer().filter((p) => p.id !== id));
}

/** Cuántos cambios esperan subir (para el indicador). */
export function porSubir() {
  return leer().length;
}
/** fn(n) se llama cada vez que cambia el número de pendientes. Regresa "desuscribir". */
export function alCambiarPorSubir(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}

function avisarRechazo(info, err) {
  const que = info.descripcion ? `"${info.descripcion}"` : "un cambio";
  const verbo = { crear: "agregar", editar: "editar", borrar: "borrar" }[info.accion] || "guardar";
  const motivo = err?.code === "permission-denied"
    ? "el mes ya estaba cerrado o ya no tienes permiso"
    : "el servidor lo rechazó";
  // Aviso FIJO (no se borra solo): si la persona no lo ve, el gasto se
  // perdería sin que nadie se entere.
  showToast(`No se pudo ${verbo} ${que}: ${motivo}. Revísalo y vuelve a capturarlo.`, "error", { fijo: true });
  reportError(err, "offline.rechazado", null);
}

/**
 * Envía un writeBatch tolerando falta de red.
 * @param batch  writeBatch ya armado
 * @param info   { historialId, accion, descripcion } — historialId es el
 *               id del renglón de historial que va en el MISMO batch: si
 *               después existe en el servidor, el cambio entero se subió.
 * @returns "subido" | "en-cola"
 */
export async function enviar(batch, info) {
  const id = info.historialId;
  escribir([...leer(), { id, accion: info.accion, descripcion: info.descripcion || "" }]);

  const commit = batch.commit().then(
    () => { quitar(id); return "subido"; },
    (err) => { quitar(id); throw err; }
  );

  if (!navigator.onLine) {
    commit.catch((err) => avisarRechazo(info, err));
    return "en-cola";
  }
  let vencio = false;
  const espera = new Promise((resolve) => setTimeout(() => { vencio = true; resolve("en-cola"); }, ESPERA_MS));
  commit.catch((err) => { if (vencio) avisarRechazo(info, err); });
  // Si el servidor contesta rápido (con red), el error llega aquí normal
  // y la pantalla lo maneja como siempre (no se cierra el formulario).
  return Promise.race([commit, espera]);
}

/**
 * Al abrir la app: revisa cambios que quedaron pendientes de una sesión
 * anterior (la app se cerró sin señal). Cuando ya no queda nada por
 * subir, pregunta al servidor por cada uno: si su renglón de historial
 * no existe, es que Firebase lo rechazó → se avisa.
 */
export async function revisarPendientesAnteriores(negocioId) {
  const anteriores = leer();
  oyentes.forEach((fn) => fn(anteriores.length));
  if (!anteriores.length) return;
  try {
    await waitForPendingWrites(db); // espera a que haya red y se suba todo
    for (const p of anteriores) {
      const snap = await getDocFromServer(doc(db, "negocios", negocioId, "historial", p.id));
      if (!snap.exists()) avisarRechazo(p, { code: "permission-denied" });
      quitar(p.id);
    }
  } catch (err) {
    reportError(err, "offline.revisar", "No se pudo confirmar si se subieron los cambios guardados sin señal.");
  }
}
