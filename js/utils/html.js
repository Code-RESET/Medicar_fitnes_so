// ============================================================
// utils/html.js
// esc(): escapa texto antes de meterlo en innerHTML. Todo lo que
// escribe un usuario (concepto, notas, proveedor) pasa por aquí;
// sin esto, alguien podría guardar "<img onerror=...>" y ejecutar
// código en el teléfono de los otros socios (XSS).
// ============================================================

export function esc(valor) {
  return String(valor ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
