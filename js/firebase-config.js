// ============================================================
// firebase-config.js
// Credenciales del proyecto Firebase de ESTA app (socios).
//
// Usar un proyecto NUEVO, distinto al de la app v1 de Efrén
// (medicarappv1): ahí las reglas son mono-usuario y no deben
// mezclarse con las de 3 socios. Primero el proyecto de PRUEBA,
// y solo cuando todo pase, el de producción (ver README.md).
//
// Se deja embebido en el código (no solo en localStorage) porque
// en HD Crédit se detectó que localStorage se puede perder con
// actualizaciones del sistema operativo del teléfono.
//
// La apiKey de Firebase Web es pública por diseño: lo que protege
// los datos son las reglas de firestore.rules, no ocultar esto.
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const FIREBASE_CONFIG = {
  apiKey: "TU_API_KEY",
  authDomain: "TU_PROYECTO.firebaseapp.com",
  projectId: "TU_PROYECTO",
  storageBucket: "TU_PROYECTO.firebasestorage.app",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:xxxxxxxxxxxxxxxx",
};

// Si alguien publica sin pegar la config real, el login fallaría con
// un error críptico de Firebase. Con esta bandera app.js muestra un
// mensaje claro en vez de eso (aviso de error, no silencio).
export const FIREBASE_LISTO = !FIREBASE_CONFIG.projectId.startsWith("TU_");

const app = initializeApp(FIREBASE_CONFIG);

if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}

export const auth = getAuth(app);
export const db = getFirestore(app);
