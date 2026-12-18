// ============================================================
// firebase-config.js
// ÚNICO archivo que cambia por cliente: credenciales del proyecto
// Firebase del NEGOCIO (no el de Medicar personal de Efrén, para no
// mezclar datos ni pisar sus reglas). Ver README.md, paso 3.
//
// Se deja embebido en el código (no solo en localStorage) porque en
// HD Crédit se detectó que localStorage se puede perder con
// actualizaciones del sistema operativo del teléfono.
// Esta llave es pública por diseño de Firebase: lo que protege los
// datos son las reglas (firestore.rules), no ocultarla.
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, connectAuthEmulator } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Proyecto de PRUEBA "Medicar-prueba" (medicar-13778), 2026-12-14.
// Para entregar al cliente se cambia por el proyecto definitivo del negocio.
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyC-xxeswK3-ryzoGcxAtHCCLj6BZt5bAxA",
  authDomain: "medicar-13778.firebaseapp.com",
  projectId: "medicar-13778",
  storageBucket: "medicar-13778.firebasestorage.app",
  messagingSenderId: "439688453980",
  appId: "1:439688453980:web:e810b018639480bbb56b99",
};

// MODO EMULADOR: abrir http://localhost:8080/?emulador=1 con
// `npm run emulador` corriendo en tests/. Así se prueba todo sin tocar
// ningún proyecto real. Solo se activa en localhost, nunca en GitHub Pages.
const USAR_EMULADOR = ["localhost", "127.0.0.1"].includes(location.hostname)
  && new URLSearchParams(location.search).has("emulador");

const app = initializeApp(
  USAR_EMULADOR ? { apiKey: "demo", projectId: "demo-medicar", authDomain: "localhost" } : FIREBASE_CONFIG
);

// Persistencia de almacenamiento local (evita que iOS/Android
// limpien datos en bajo almacenamiento).
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}

export const auth = getAuth(app);
// v17: caché offline. Firestore guarda en el teléfono (IndexedDB) lo que
// ya se descargó y los cambios hechos sin señal; los sube solo al volver
// la red. MultipleTab: funciona aunque la app esté abierta en 2 pestañas.
// Si el navegador no permite IndexedDB (p. ej. modo incógnito), Firebase
// sigue funcionando solo con memoria (sin captura offline).
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (USAR_EMULADOR) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8081);
  console.info("Usando emuladores de Firebase (demo-medicar)");
}
