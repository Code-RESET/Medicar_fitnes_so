// ============================================================
// utils/toast.js
// Notificaciones flotantes breves para confirmar acciones
// (guardado, error, eliminado...). Requiere <div id="toast-root">
// en index.html.
// ============================================================

// { fijo: true } (v17): el aviso se queda hasta que la persona lo toca.
// Se usa para lo que NO se debe perder de vista (un gasto que no se subió).
export function showToast(message, type = "", { fijo = false } = {}) {
  const root = document.getElementById("toast-root");
  if (!root) return;

  const el = document.createElement("div");
  el.className = `toast ${type ? `toast-${type}` : ""}`.trim();
  el.textContent = message;
  root.appendChild(el);

  if (fijo) {
    el.classList.add("toast-fijo");
    el.setAttribute("role", "alert");
    el.textContent = `${message}  ✕`;
    el.addEventListener("click", () => el.remove());
    return;
  }

  setTimeout(() => {
    el.style.transition = "opacity 220ms ease, transform 220ms ease";
    el.style.opacity = "0";
    el.style.transform = "translateY(8px)";
    setTimeout(() => el.remove(), 220);
  }, 2600);
}
