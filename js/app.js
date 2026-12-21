// ============================================================
// app.js
// Punto de entrada: decide qué pantalla mostrar (landing, login
// o app-shell), maneja el formulario de login con validación en
// vivo y logout.
//
// auth.js y data/firestore-repo.js (y con ellos el SDK de Firebase
// vía CDN) se importan de forma DINÁMICA, solo cuando hacen falta
// (al enviar el login, o al detectar sesión activa), para no
// bloquear la carga inicial de la landing con el SDK de Firebase.
// ============================================================

import { icon } from "./utils/icons.js";
import { initRouter, stopRouter } from "./router.js";
import { appState, setActiveMonth } from "./state.js";
import { downloadBackup } from "./utils/xlsx-export.js";
import { initThemeToggle } from "./utils/theme.js";
import { currentMonthKey } from "./utils/format.js";
import { showToast } from "./utils/toast.js";
import { APP_VERSION } from "./utils/version.js";
import { reportError, setErrorSink } from "./utils/errors.js";
import { cerrarModalAbierto } from "./utils/modal.js";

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

// Reemplaza los <span data-icon="..."> / <div data-icon="..."> por su SVG.
document.querySelectorAll("[data-icon]").forEach((el) => {
  el.innerHTML = icon(el.dataset.icon);
});

initThemeToggle();

// ---------- Versión visible ----------
document.getElementById("app-version-header").textContent = `v${APP_VERSION}`;
document.getElementById("app-version-sidebar").textContent = `v${APP_VERSION}`;
document.getElementById("app-version-drawer").textContent = `v${APP_VERSION}`;

// ---------- Menú hamburguesa ----------
// Analogía: es la guantera. El encabezado queda limpio (logo + un botón)
// y las opciones que se usan poco (tema, actualizar, salir) viven aquí.
const drawer = document.getElementById("app-drawer");
const drawerBackdrop = document.getElementById("drawer-backdrop");
const menuBtn = document.getElementById("menu-btn");

function setDrawer(open) {
  drawer.classList.toggle("open", open);
  drawer.setAttribute("aria-hidden", String(!open));
  drawerBackdrop.hidden = !open;
  menuBtn.setAttribute("aria-expanded", String(open));
  if (open) document.getElementById("drawer-close").focus();
}
menuBtn.addEventListener("click", () => setDrawer(true));
document.getElementById("drawer-close").addEventListener("click", () => setDrawer(false));
drawerBackdrop.addEventListener("click", () => setDrawer(false));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && drawer.classList.contains("open")) setDrawer(false);
});
// Al elegir una sección del menú, se cierra solo.
document.getElementById("drawer-nav").addEventListener("click", (e) => {
  if (e.target.closest("a")) setDrawer(false);
});

const screens = {
  landing: document.getElementById("landing-screen"),
  login: document.getElementById("login-screen"),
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
const retryBtn = document.getElementById("login-retry");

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
  retryBtn.hidden = true;
}

function showLoginAlert(message) {
  loginAlert.textContent = message;
  loginAlert.hidden = false;
}

emailInput?.addEventListener("input", validateLoginForm);
passwordInput?.addEventListener("input", validateLoginForm);

loginForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!validateLoginForm()) return;

  hideLoginAlert();
  loginBtn.disabled = true;
  const originalLabel = loginBtn.textContent;
  loginBtn.innerHTML = '<span class="spinner"></span>';

  try {
    const { login } = await loadAuth();
    const cred = await login(emailInput.value.trim(), passwordInput.value);
    // Si la sesión ya estaba abierta con este mismo usuario (falló abrir el
    // negocio por la red), Firebase no vuelve a avisar: reintentamos aquí.
    if (retryUser && cred?.user?.uid === retryUser.uid) startSharedSession(cred.user);
    // watchAuthState() se encarga de mostrar el app-shell.
  } catch (err) {
    const { translateAuthError } = await loadAuth();
    showLoginAlert(translateAuthError(err.code));
  } finally {
    loginBtn.textContent = originalLabel;
    validateLoginForm();
  }
});

document.getElementById("landing-login-btn")?.addEventListener("click", () => showScreen("login"));
document.getElementById("landing-login-btn-2")?.addEventListener("click", () => showScreen("login"));
document.getElementById("login-back")?.addEventListener("click", (e) => {
  e.preventDefault();
  hideLoginAlert();
  loginForm.reset();
  validateLoginForm();
  showScreen("landing");
});

// ---------- Logout ----------
async function handleLogout() {
  // v17: lo guardado sin señal se sube con la sesión abierta. Si sale
  // ahora, se queda en el teléfono hasta que vuelva a entrar.
  const { porSubir } = await import("./data/cola-offline.js");
  const n = porSubir();
  if (n && !confirm(`Tienes ${n} cambio${n === 1 ? "" : "s"} sin subir por falta de señal. Si cierras sesión no se subirán hasta que vuelvas a entrar. ¿Cerrar sesión de todos modos?`)) return;
  const { logout } = await loadAuth();
  await logout();
}
document.getElementById("logout-btn-sidebar")?.addEventListener("click", handleLogout);
document.getElementById("logout-btn-header")?.addEventListener("click", handleLogout);
document.getElementById("logout-btn-drawer")?.addEventListener("click", () => { setDrawer(false); handleLogout(); });

// ---------- Respaldo en Excel ----------
function handleBackup() {
  if (appState.repo) downloadBackup(appState.repo);
}
document.getElementById("backup-btn-sidebar")?.addEventListener("click", handleBackup);
document.getElementById("backup-btn-header")?.addEventListener("click", handleBackup);

// ---------- Buscar actualización ----------
// El service worker ya usa skipWaiting()/clients.claim() (ver
// service-worker.js), así que en cuanto haya una versión nueva
// instalada basta con recargar para que tome control. reg.update()
// fuerza a que el navegador revise ahora mismo en vez de esperar a su
// chequeo automático (que puede tardar hasta 24h).
async function checkForUpdate() {
  if (!("serviceWorker" in navigator)) {
    location.reload();
    return;
  }
  showToast("Buscando actualizaciones…");
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) await reg.update();
  } catch (err) {
    // Aun si falla la revisión, recargamos: si ya había una versión
    // nueva instalada de una revisión anterior, esto la activa igual.
  }
  setTimeout(() => location.reload(), 600);
}
document.getElementById("update-btn-sidebar")?.addEventListener("click", checkForUpdate);
document.getElementById("update-btn-header")?.addEventListener("click", checkForUpdate);
document.getElementById("update-btn-drawer")?.addEventListener("click", checkForUpdate);

// ---------- Identidad del usuario en el sidebar ----------
function paintUser(user, name) {
  const email = user?.email || "";
  const label = name || email;
  document.getElementById("user-email-sidebar").textContent = label;
  document.getElementById("user-email-sidebar").title = email;
  document.getElementById("user-avatar").textContent = label.charAt(0).toUpperCase() || "?";
  document.getElementById("drawer-avatar").textContent = label.charAt(0).toUpperCase() || "?";
  document.getElementById("drawer-name").textContent = label;
  document.getElementById("drawer-email").textContent = email;
  // v18: chip con el nombre en el encabezado del celular
  document.getElementById("user-chip-avatar").textContent = label.charAt(0).toUpperCase() || "?";
  document.getElementById("user-chip-name").textContent = label;
  document.getElementById("user-chip-header").title = email;
}
document.getElementById("user-chip-header")?.addEventListener("click", () => setDrawer(true));

// ---------- Sesión compartida (3 socios, mismos datos) ----------
// Paso nuevo respecto a Medicar v1: después del login hay que
// averiguar a qué NEGOCIO pertenece este usuario (documento
// negocios/{id} cuyo arreglo `miembros` contiene su uid). Si no
// pertenece a ninguno, no entra: se le avisa y se cierra su sesión.
// Si no se pudo abrir el negocio por la red, se guarda aquí el usuario
// para reintentar (botón "Reintentar" o al volver la conexión) SIN
// cerrarle la sesión: así no tiene que volver a escribir su contraseña.
let retryUser = null;

retryBtn.addEventListener("click", () => {
  if (retryUser) startSharedSession(retryUser);
});
window.addEventListener("online", () => {
  if (retryUser) startSharedSession(retryUser);
});

async function startSharedSession(user) {
  hideLoginAlert();
  let mod, negocio;
  try {
    mod = await import("./data/firestore-repo.js");
    negocio = await mod.findNegocioForUser(user.uid);
  } catch (err) {
    // Solo si Firebase dice "sin permiso" se cierra la sesión; si es la
    // red, se ofrece reintentar y la sesión se conserva.
    if (err?.code === "permission-denied") {
      retryUser = null;
      reportError(err, "app.inicioSesion", "Tu cuenta no tiene acceso a este negocio.");
      const { logout } = await loadAuth();
      await logout().catch(() => {});
      showScreen("login");
      showLoginAlert("Tu cuenta no tiene acceso. Pide al administrador que te agregue.");
      return;
    }
    retryUser = user;
    reportError(err, "app.inicioSesion", "No se pudo abrir el negocio. Revisa tu conexión.");
    showScreen("login");
    showLoginAlert("No se pudo abrir el negocio. Revisa tu conexión y toca Reintentar.");
    retryBtn.hidden = false;
    return;
  }
  retryUser = null;
  const { createFirestoreRepo, displayName, saveErrorRecord } = mod;
  if (!negocio) {
    const { logout } = await loadAuth();
    await logout();
    showScreen("login");
    showLoginAlert("Tu cuenta todavía no está dada de alta como socio. Pide al administrador que te agregue.");
    return;
  }
  setErrorSink((r) => saveErrorRecord(negocio.id, user.uid, r));
  // Fuera del try: un error al dibujar la pantalla NO debe sacar al socio
  // ni confundirse con un problema de conexión (lo atrapa errors.js).
  enterApp(user, createFirestoreRepo(negocio, user), displayName(negocio, user));
}

// ---------- Arranque de la app autenticada ----------
function enterApp(user, repo, name) {
  appState.user = user;
  appState.userName = name;
  // v18: bienvenida solo al iniciar sesión (no en cada recarga de la app)
  if (sessionStorage.getItem("medicar-bienvenida") !== user.uid) {
    sessionStorage.setItem("medicar-bienvenida", user.uid);
    showToast(`Hola, ${name}. Sesión iniciada`, "success");
  }
  appState.repo = repo;
  paintUser(user, name);
  showScreen("app");
  initRouter({ user, repo });
  // v17: indicador de red y revisión de lo que quedó sin subir.
  import("./components/estado-red.js").then((m) => m.montarEstadoRed());
  import("./data/cola-offline.js").then((m) => m.revisarPendientesAnteriores(repo.negocioId));
}

// ---------- Arranque ----------
// v16: se quitó el bloqueo "solo celular". La app funciona en celular,
// tablet y PC (en pantallas anchas usa la barra lateral, ver app.css).
{
  loadAuth()
    .then(({ watchAuthState }) => {
      watchAuthState((user) => {
        if (user) {
          startSharedSession(user);
        } else {
          stopRouter();
          setDrawer(false);
          cerrarModalAbierto();
          document.querySelectorAll(".photo-viewer").forEach((v) => v.remove());
          retryUser = null;
          appState.user = null;
          appState.userName = "";
          sessionStorage.removeItem("medicar-bienvenida");
          appState.repo = null;
          setErrorSink(null);
          setActiveMonth(currentMonthKey());
          // Si el usuario ya está en la pantalla de login (tocó "Iniciar
          // sesión" antes de que Firebase respondiera, o se le acaba de
          // avisar que no es socio), no lo regresamos a la landing.
          if (screens.login.classList.contains("hidden-screen")) showScreen("landing");
        }
      });
    })
    .catch((err) => {
      reportError(err, "app.cargarFirebase", "No se pudo conectar. Revisa tu internet.");
      showScreen("landing");
    });
}

