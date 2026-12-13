// ============================================================
// firebase-config.js
// Reemplazar DEFAULT_FB_CONFIG con las credenciales del proyecto
// Firebase de este cliente específico. Se deja embebido directo
// en el código (no solo en localStorage) porque en HD Crédit se
// detectó que localStorage se puede perder con actualizaciones
// del sistema operativo del teléfono.
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, connectAuthEmulator } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, connectFirestoreEmulator } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DEFAULT_FB_CONFIG = {
  apiKey: "TU_API_KEY",
  authDomain: "TU_PROYECTO.firebaseapp.com",
  projectId: "TU_PROYECTO",
  storageBucket: "TU_PROYECTO.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:xxxxxxxxxxxxxxxx"
};

// MODO EMULADOR: abrir http://localhost:8080/?emulador=1 con
// `firebase emulators:start` corriendo. Así se prueba todo sin tocar
// el proyecto real. Solo se activa en localhost, nunca en GitHub Pages.
const USAR_EMULADOR = ["localhost", "127.0.0.1"].includes(location.hostname)
  && new URLSearchParams(location.search).has("emulador");

const app = initializeApp(USAR_EMULADOR ? { apiKey: "demo", projectId: "demo-medicar", authDomain: "localhost" } : DEFAULT_FB_CONFIG);

// Persistencia de almacenamiento local (evita que iOS/Android
// limpien datos en bajo almacenamiento).
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}

export const auth = getAuth(app);
export const db = getFirestore(app);

if (USAR_EMULADOR) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8081);
  console.info("⚙️ Usando emuladores de Firebase (demo-medicar)");
}
