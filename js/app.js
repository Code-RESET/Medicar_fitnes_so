// ============================================================
// app.js
// Punto de entrada: decide qué pantalla mostrar (landing, login,
// bloqueo o app), maneja el login con validación en vivo, logout,
// cierre por inactividad y el indicador de errores del admin.
//
// Flujo al iniciar sesión:
//   Firebase Auth OK -> leer socios/{uid} -> ¿existe y activo?
//     sí -> entrar a la app
//     no -> pantalla de bloqueo (tener cuenta no basta)
//
// auth.js y Firebase se importan de forma DINÁMICA para no cargar
// el SDK de Firebase solo para mostrar la landing.
// ============================================================

import { icon } from "./utils/icons.js";
import { initRouter, stopRouter } from "./router.js";
import { appState, setActiveMonth } from "./state.js";
import { initThemeToggle } from "./utils/theme.js";
import { currentMonthKey } from "./utils/format.js";
import { showToast } from "./utils/toast.js";
import { APP_VERSION } from "./utils/version.js";
import { escapeHTML } from "./utils/html.js";
import { avatarHTML } from "./utils/socio-ui.js";
import { esAdmin } from "./core/permisos.js";
import { initErrores, reportarError, conectarErrores, contarErroresRecientes } from "./core/errores.js";
import { iniciarVigilancia, detenerVigilancia } from "./core/sesion.js";

// Lo primero: capturar errores globales, antes que cualquier otra cosa.
initErrores();

const MINUTOS_INACTIVIDAD = 15;

let authModPromise = null;
function loadAuth() {
  if (!authModPromise) {
    authModPromise = import("./auth.js").catch((err) => {
      authModPromise = null;
      throw err;
    });
  }
  return authModPromise;
}

// Reemplaza los <span data-icon="..."> por su SVG.
document.querySelectorAll("[data-icon]").forEach((el) => {
  el.innerHTML = icon(el.dataset.icon);
});

initThemeToggle();

document.querySelectorAll("[data-app-version]").forEach((el) => {
  el.textContent = `v${APP_VERSION}`;
});

// ---------- Pantallas ----------
const screens = {
  landing: document.getElementById("landing-screen"),
  login: document.getElementById("login-screen"),
  bloqueo: document.getElementById("bloqueo-screen"),
  app: document.getElementById("app-shell"),
};

function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => {
    el.classList.toggle("hidden-screen", key !== name);
  });
}

// ---------- Login: validación en vivo ----------
const loginForm = document.getElementById("login-form");
const emailInput = document.getElementById("login-email");
const passwordInput = document.getElementById("login-password");
const emailError = document.getElementById("email-error");
const passwordError = document.getElementById("password-error");
const loginBtn = document.getElementById("login-btn");
const loginAlert = document.getElementById("login-alert");

function isEmailValid(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validateLoginForm() {
  const emailValue = emailInput.value.trim();
  const passwordValue = passwordInput.value;
  const emailOk = isEmailValid(emailValue);
  const passOk = passwordValue.length >= 6;

  emailError.hidden = emailOk || emailValue.length === 0;
  emailInput.classList.toggle("invalid", !emailOk && emailValue.length > 0);
  emailError.textContent = "Escribe un correo válido.";

  passwordError.hidden = passOk || passwordValue.length === 0;
  passwordInput.classList.toggle("invalid", !passOk && passwordValue.length > 0);
  passwordError.textContent = "Mínimo 6 caracteres.";

  loginBtn.disabled = !(emailOk && passOk);
  return emailOk && passOk;
}

function hideLoginAlert() {
  loginAlert.hidden = true;
  loginAlert.textContent = "";
}

function showLoginAlert(message) {
  loginAlert.textContent = message;
  loginAlert.hidden = false;
}

emailInput.addEventListener("input", validateLoginForm);
passwordInput.addEventListener("input", validateLoginForm);

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!validateLoginForm()) return;

  hideLoginAlert();
  loginBtn.disabled = true;
  const originalLabel = loginBtn.textContent;
  loginBtn.innerHTML = '<span class="spinner"></span>';

  try {
    const auth = await loadAuth();
    if (!auth.FIREBASE_LISTO) {
      showLoginAlert("La app aún no está conectada a Firebase. Falta pegar la configuración en js/firebase-config.js.");
      return;
    }
    await auth.login(emailInput.value.trim(), passwordInput.value);
    // watchAuthState() se encarga del resto.
  } catch (err) {
    if (err?.code?.startsWith("auth/")) {
      const { translateAuthError } = await loadAuth();
      showLoginAlert(translateAuthError(err.code));
    } else {
      // No es un error de credenciales: es un fallo real (red, CDN...).
      reportarError(err, "login", { avisar: false });
      showLoginAlert("No se pudo conectar. Revisa tu internet e inténtalo de nuevo.");
    }
  } finally {
    loginBtn.textContent = originalLabel;
    validateLoginForm();
  }
});

document.querySelectorAll("[data-go-login]").forEach((btn) => btn.addEventListener("click", () => showScreen("login")));
document.getElementById("login-back").addEventListener("click", (e) => {
  e.preventDefault();
  hideLoginAlert();
  loginForm.reset();
  validateLoginForm();
  showScreen("landing");
});

// ---------- Logout ----------
async function handleLogout() {
  try {
    const { logout } = await loadAuth();
    await logout();
  } catch (err) {
    reportarError(err, "logout");
  }
}
document.querySelectorAll("[data-logout]").forEach((btn) => btn.addEventListener("click", handleLogout));

// ---------- Buscar actualización ----------
// El service worker usa skipWaiting()/clients.claim(): basta con
// pedirle que revise ahora (reg.update) y recargar.
async function checkForUpdate() {
  if (!("serviceWorker" in navigator)) {
    location.reload();
    return;
  }
  showToast("Buscando actualizaciones…");
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) await reg.update();
  } catch {
    // Aun si falla la revisión, recargar activa una versión ya instalada.
  }
  setTimeout(() => location.reload(), 600);
}
document.querySelectorAll("[data-check-update]").forEach((btn) => btn.addEventListener("click", checkForUpdate));

// ---------- Identidad del socio ----------
function paintSocio(perfil) {
  document.getElementById("user-avatar-slot").innerHTML = avatarHTML(perfil);
  document.getElementById("user-name-sidebar").textContent = perfil.nombre || perfil.correo || "";
  document.getElementById("user-role-sidebar").textContent = esAdmin(perfil) ? "Administrador" : "Socio";
}

// ---------- Indicador de errores (solo admin) ----------
async function paintErroresBadge(perfil) {
  const badges = document.querySelectorAll("[data-errores-badge]");
  badges.forEach((b) => (b.hidden = true));
  if (!esAdmin(perfil)) return;

  const total = await contarErroresRecientes(7);
  if (!total) return;
  badges.forEach((b) => {
    b.hidden = false;
    b.querySelector("[data-errores-count]").textContent = total;
    b.title = `${total} error(es) en los últimos 7 días`;
  });
}

// ---------- Pantalla de bloqueo ----------
const MOTIVOS = {
  "sin-perfil": "Tu cuenta existe, pero no está dada de alta como socio. Pide al administrador que te registre.",
  inactivo: "Tu acceso como socio está desactivado. Habla con el administrador.",
  error: "No se pudo verificar tu acceso. Revisa tu conexión e inténtalo de nuevo.",
};

function mostrarBloqueo(motivo, email) {
  document.getElementById("bloqueo-motivo").textContent = MOTIVOS[motivo] || MOTIVOS.error;
  document.getElementById("bloqueo-email").innerHTML = email ? `Sesión: <strong>${escapeHTML(email)}</strong>` : "";
  showScreen("bloqueo");
}

// ---------- Entrar / salir ----------
function enterApp(user, perfil) {
  appState.user = user;
  appState.perfil = perfil;
  paintSocio(perfil);
  conectarErrores(user.uid);
  showScreen("app");
  initRouter({ user, perfil });
  paintErroresBadge(perfil);

  iniciarVigilancia({
    minutos: MINUTOS_INACTIVIDAD,
    onExpirar: async () => {
      await handleLogout();
      showToast("Sesión cerrada por inactividad.");
    },
  });
}

function exitApp() {
  detenerVigilancia();
  stopRouter();
  conectarErrores(null);
  appState.user = null;
  appState.perfil = null;
  setActiveMonth(currentMonthKey());
}

loadAuth()
  .then(({ watchAuthState, FIREBASE_LISTO }) => {
    if (!FIREBASE_LISTO) {
      console.warn("Firebase sin configurar: ver js/firebase-config.js");
      showScreen("landing");
      return;
    }
    watchAuthState(async (user) => {
      if (!user) {
        exitApp();
        showScreen("landing");
        return;
      }
      const { cargarPerfil } = await import("./data/perfil.js");
      const resultado = await cargarPerfil(user.uid);
      if (resultado.ok) {
        enterApp(user, resultado.perfil);
      } else {
        exitApp();
        if (resultado.motivo === "error") reportarError(resultado.error, "cargar-perfil", { avisar: false });
        mostrarBloqueo(resultado.motivo, user.email);
      }
    });
  })
  .catch((err) => {
    reportarError(err, "cargar-firebase", { avisar: false });
    showScreen("landing");
  });
