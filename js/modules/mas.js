// ============================================================
// modules/mas.js — "Más" (solo en la barra inferior del celular)
// En el celular solo caben 5 pestañas; el resto de los módulos se
// listan aquí. Recibe la lista ya filtrada por permisos en
// ctx.modules, así no necesita importar router.js (evita un ciclo
// de importaciones router -> mas -> router).
// ============================================================

import { icon } from "../utils/icons.js";
import { escapeHTML } from "../utils/html.js";

export function renderMas(container, ctx) {
  const items = ctx.modules.filter((m) => !m.tab && m.path !== "mas");

  container.innerHTML = `
    <h2 class="view-title">Más</h2>
    <div class="mas-grid stagger">
      ${items
        .map(
          (m) => `
        <a class="mas-item card-solid" href="#/${m.path}">
          ${icon(m.icon)}
          <span>${escapeHTML(m.label)}</span>
          ${m.adminOnly ? `<small class="badge badge-neutral">Admin</small>` : ""}
        </a>`
        )
        .join("")}
    </div>
  `;
}
