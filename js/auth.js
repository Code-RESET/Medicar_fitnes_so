// ============================================================
// auth.js
// Maneja login, logout y el cambio de pantalla login <-> app-shell.
// No mezclar lógica de negocio aquí: solo autenticación.
// ============================================================

import { auth } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { initRouter, stopRouter } from "./router.js";
import { cargarPerfil, limpiarCacheSocios } from "./data/socios.js";
import { limpiarCacheCatalogos } from "./data/catalogos.js";
import { reportarError, enviarPendientes, marcarSocioActivo } from "./utils/errores.js";
import { hayEscriturasPendientes, conTiempo } from "./utils/red.js";

// Señal para el respaldo de index.html: si este módulo no cargó (sin red y sin
// caché), el formulario no se envía como HTML normal.
window.__authListo = true;

const loginScreen = document.getElementById("login-screen");
const appShell = document.getElementById("app-shell");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const loginBtn = document.getElementById("login-btn");
const logoutBtn = document.getElementById("logout-btn");

function showError(msg) {
  loginError.textContent = msg;
  loginError.hidden = false;
}

function clearError() {
  loginError.hidden = true;
  loginError.textContent = "";
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError();
  loginBtn.disabled = true;
  loginBtn.textContent = "Entrando...";

  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;

  try {
    await signInWithEmailAndPassword(auth, email, password);
    // No dejar la contraseña escrita en pantalla (PC compartida del consultorio).
    document.getElementById("login-password").value = "";
    // onAuthStateChanged se encarga de mostrar el app-shell
  } catch (err) {
    showError(traducirErrorFirebase(err.code));
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = "Entrar";
  }
});

logoutBtn.addEventListener("click", async () => {
  // Un gasto en cola sin red se envía con la sesión de quien lo capturó:
  // si sale ahora, no se manda hasta que esa persona vuelva a entrar.
  if (hayEscriturasPendientes()
    && !confirm("Hay un cambio que AÚN NO se guarda (sin conexión). Si sales ahora puede perderse. ¿Salir de todos modos?")) {
    return;
  }
  try {
    await signOut(auth);
  } catch (err) {
    reportarError(err, "auth.logout");
  }
});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    marcarSocioActivo(false);
    loginForm.reset(); // que el siguiente no entre con la cuenta del anterior
    stopRouter();
    limpiarCacheSocios();
    limpiarCacheCatalogos();
    appShell.hidden = true;
    loginScreen.hidden = false;
    return;
  }

  // Tener cuenta en Firebase Auth NO basta: hay que estar dado de alta
  // en /socios con activo == true. Si no, se cierra la sesión.
  let perfil = null;
  try {
    perfil = await cargarPerfil(user.uid);
  } catch (err) {
    // Falla de red o del servidor: NO decir "no estás dado de alta" (sería falso).
    reportarError(err, "auth.cargarPerfil", "No se pudo leer tu perfil de socio.");
    await signOut(auth).catch((e) => reportarError(e, "auth.signOut"));
    showError("No se pudo verificar tu cuenta. Revisa tu conexión e intenta de nuevo.");
    return;
  }

  if (!perfil || perfil.activo !== true) {
    // Antes de cerrar sesión se intenta mandar el reporte (máx. 5 s): después
    // de signOut, Firestore ya no lo enviaría con la cuenta de esta persona.
    reportarError(new Error("Cuenta sin perfil de socio activo"), "auth.sinPerfil", "Tu cuenta no está dada de alta.");
    await conTiempo(enviarPendientes(), 5000).catch((e) => console.error("Reporte no enviado:", e));
    await signOut(auth);
    showError("Tu cuenta no está dada de alta como socio activo. Pide acceso al administrador.");
    return;
  }

  marcarSocioActivo(true);
  enviarPendientes();
  document.getElementById("user-chip").textContent = `${perfil.nombre}${perfil.rol === "admin" ? " · admin" : ""}`;
  loginScreen.hidden = true;
  appShell.hidden = false;
  initRouter(user, perfil);
});

function traducirErrorFirebase(code) {
  const mapa = {
    "auth/invalid-email": "Correo inválido.",
    "auth/invalid-credential": "Correo o contraseña incorrectos.",
    "auth/user-not-found": "Ese usuario no existe.",
    "auth/wrong-password": "Contraseña incorrecta.",
    "auth/too-many-requests": "Demasiados intentos. Espera unos minutos."
  };
  return mapa[code] || "No se pudo iniciar sesión. Intenta de nuevo.";
}
