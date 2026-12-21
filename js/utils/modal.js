// ============================================================
// utils/modal.js
// Hoja modal genérica (bottom sheet en móvil, diálogo centrado en
// escritorio, ver .modal-backdrop/.modal-sheet en components.css).
// Los módulos le pasan su propio HTML interno y reciben `close()`.
// ============================================================

let cerrarActual = null; // close() de la hoja abierta (solo hay una a la vez)

// v18.1: al cerrar sesión se cierra la hoja que estuviera abierta (antes
// se quedaba encima de la pantalla de inicio de sesión).
export function cerrarModalAbierto() {
  if (cerrarActual) cerrarActual();
}

export function openModal(innerHtml, { onMount } = {}) {
  // Evita modales apilados: un doble-tap en el FAB (u otro botón que
  // abra un modal) antes de que el primero se monte ya no crea una
  // segunda hoja encima de la primera.
  if (document.querySelector(".modal-backdrop")) return null;

  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `<div class="modal-sheet">${innerHtml}</div>`;
  document.body.appendChild(backdrop);

  function close() {
    backdrop.removeEventListener("click", onBackdropClick);
    document.removeEventListener("keydown", onKeydown);
    window.removeEventListener("hashchange", close);
    backdrop.remove();
    if (cerrarActual === close) cerrarActual = null;
  }

  function onBackdropClick(e) {
    if (e.target === backdrop) close();
  }
  function onKeydown(e) {
    if (e.key === "Escape") close();
  }

  backdrop.addEventListener("click", onBackdropClick);
  document.addEventListener("keydown", onKeydown);
  // v16: si cambia la pantalla (menú, botón "atrás" del celular) la hoja
  // se cierra; antes se quedaba encima de la pantalla nueva y la tapaba.
  window.addEventListener("hashchange", close);

  cerrarActual = close;
  const sheet = backdrop.querySelector(".modal-sheet");
  if (onMount) onMount(sheet, close);

  return { close, sheet };
}
