// ============================================================
// modules/catalogos.js — Categorías y proveedores (módulos 7 y 8)
// Solo admin (el menú lo esconde y las reglas lo imponen).
// Se desactivan en lugar de borrarse: un gasto viejo sigue
// apuntando a su categoría y debe poder mostrar el nombre.
// ============================================================

import { esc } from "../utils/html.js";
import { reportarError } from "../utils/errores.js";
import { listar, crear, cambiarActivo, CATEGORIAS_SUGERIDAS } from "../data/catalogos.js";

export async function renderCatalogos(container, sesion) {
  if (sesion.perfil.rol !== "admin") {
    container.innerHTML = `<p class="vacio">Solo el administrador gestiona catálogos.</p>`;
    return;
  }
  container.innerHTML = `
    <div class="vista-head"><h2 class="titulo">Catálogos</h2></div>
    <div class="grid-2">
      <section class="card" id="cat-categorias"></section>
      <section class="card" id="cat-proveedores"></section>
    </div>`;
  await Promise.all([
    pintar(container.querySelector("#cat-categorias"), "categorias", "Categorías"),
    pintar(container.querySelector("#cat-proveedores"), "proveedores", "Proveedores"),
  ]);
}

async function pintar(slot, coleccion, titulo) {
  const lista = await listar(coleccion, { refrescar: true });
  const faltantes = coleccion === "categorias"
    ? CATEGORIAS_SUGERIDAS.filter((n) => !lista.some((c) => c.nombre.toLowerCase() === n.toLowerCase()))
    : [];

  slot.innerHTML = `
    <h3>${titulo}</h3>
    <form class="fila-alta">
      <input maxlength="80" placeholder="Nombre nuevo" required />
      <button class="btn-primary btn-auto">Agregar</button>
    </form>
    ${faltantes.length ? `<button class="btn-ghost" data-sugeridas>Cargar sugeridas (${faltantes.length})</button>` : ""}
    <ul class="lista-simple">
      ${lista.map((x) => `<li class="${x.activo ? "" : "inactivo"}">
        <span>${esc(x.nombre)}${x.activo ? "" : " (inactivo)"}</span>
        <button class="btn-ghost" data-id="${esc(x.id)}" data-activo="${x.activo}">${x.activo ? "Desactivar" : "Activar"}</button>
      </li>`).join("") || `<li class="vacio">Sin registros.</li>`}
    </ul>`;

  slot.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombre = e.target.querySelector("input").value.trim();
    if (!nombre) return;
    try {
      await crear(coleccion, nombre);
      await pintar(slot, coleccion, titulo);
    } catch (err) {
      reportarError(err, `catalogos.crear.${coleccion}`, `No se pudo agregar a ${titulo}.`);
    }
  });

  slot.querySelector("[data-sugeridas]")?.addEventListener("click", async () => {
    try {
      for (const n of faltantes) await crear(coleccion, n);
      await pintar(slot, coleccion, titulo);
    } catch (err) {
      reportarError(err, "catalogos.sugeridas", "No se pudieron cargar todas las categorías.");
    }
  });

  slot.querySelectorAll("button[data-id]").forEach((b) => b.addEventListener("click", async () => {
    try {
      await cambiarActivo(coleccion, b.dataset.id, b.dataset.activo !== "true");
      await pintar(slot, coleccion, titulo);
    } catch (err) {
      reportarError(err, `catalogos.activo.${coleccion}`);
    }
  }));
}
