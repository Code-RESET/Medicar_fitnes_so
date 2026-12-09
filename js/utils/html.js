// ============================================================
// utils/html.js
// Todo texto que venga de Firestore o del usuario se escapa antes
// de meterlo en innerHTML. Sin esto, un concepto o nombre como
// <img src=x onerror=...> ejecutaría código en la app (XSS).
// ============================================================

export function escapeHTML(texto = "") {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
