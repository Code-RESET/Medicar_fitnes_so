// ============================================================
// utils/paginar.js — "Ver más" para listas largas (v16)
//
// Muestra los primeros `porPagina` elementos y un botón "Ver más" que
// agrega otra página. Así una lista de 200 gastos no se vuelve un muro
// difícil de leer en el celular.
// ============================================================

/**
 * @param {HTMLElement} el         contenedor de la lista
 * @param {Array} items            elementos a mostrar
 * @param {(item) => string} fila  HTML de cada elemento
 * @param {{porPagina?: number, estado?: {paginas: number}}} opciones
 *        `estado` se conserva entre repintados (si llegan datos nuevos,
 *        no se regresa a la página 1).
 */
export function pintarPaginado(el, items, fila, { porPagina = 20, estado = { paginas: 1 } } = {}) {
  const visibles = items.slice(0, porPagina * estado.paginas);
  const faltan = items.length - visibles.length;
  el.innerHTML =
    visibles.map(fila).join("") +
    (faltan > 0
      ? `<button type="button" class="btn btn-secondary btn-block ver-mas" data-ver-mas>Ver más (${faltan} restante${faltan === 1 ? "" : "s"})</button>`
      : "");
  const btn = el.querySelector("[data-ver-mas]");
  btn?.addEventListener("click", (e) => {
    e.stopPropagation();
    estado.paginas += 1;
    pintarPaginado(el, items, fila, { porPagina, estado });
  });
  return estado;
}
