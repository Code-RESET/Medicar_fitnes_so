// ============================================================
// utils/red.js — conexión y tiempos de espera.
//
// Problema que resuelve (encontrado en pruebas v0.2.0):
//  - Sin red, Firestore NO falla al leer: devuelve su caché local y la
//    app mostraba "$0.00" como si fuera real. Por eso las lecturas usan
//    *FromServer y pasan por conTiempo(): si no hay respuesta, ERROR visible.
//  - Sin red, una escritura se queda esperando para siempre (no falla).
//    esperarEscritura() avisa al usuario a los pocos segundos y bloquea
//    cerrar la pestaña mientras haya algo sin confirmar.
// ============================================================

export const LECTURA_MS = 15000;
export const AVISO_ESCRITURA_MS = 8000;

let escriturasPendientes = 0;

window.addEventListener("beforeunload", (e) => {
  if (escriturasPendientes > 0) {
    e.preventDefault();
    e.returnValue = ""; // el navegador muestra su propio "¿Salir del sitio?"
  }
});

export function hayEscriturasPendientes() {
  return escriturasPendientes > 0;
}

export function sinRed() {
  return navigator.onLine === false;
}

export class SinConexionError extends Error {
  constructor(msg = "Sin conexión con el servidor.") {
    super(msg);
    this.name = "SinConexionError";
    this.code = "sin-conexion";
  }
}

// Lecturas: rechaza si tarda más de `ms` (o si el teléfono dice que no hay red).
export function conTiempo(promesa, ms = LECTURA_MS) {
  if (sinRed()) return Promise.reject(new SinConexionError());
  let t;
  const limite = new Promise((_, rej) => {
    t = setTimeout(() => rej(new SinConexionError("El servidor no respondió a tiempo.")), ms);
  });
  return Promise.race([promesa, limite]).finally(() => clearTimeout(t));
}

/**
 * Escrituras: NO se cancelan (Firestore la reintentará sola cuando vuelva
 * la red; cancelarla y reintentar duplicaría el gasto). En su lugar:
 *  - si el teléfono ya sabe que no hay red, ni se intenta;
 *  - si tarda, se llama onLento() para avisar "sin conexión, no cierres la app";
 *  - mientras esté pendiente, cerrar la pestaña pide confirmación.
 */
export async function esperarEscritura(crearPromesa, onLento) {
  if (sinRed()) throw new SinConexionError();
  escriturasPendientes++;
  const t = setTimeout(() => onLento?.(), AVISO_ESCRITURA_MS);
  try {
    return await crearPromesa();
  } finally {
    clearTimeout(t);
    escriturasPendientes--;
  }
}
