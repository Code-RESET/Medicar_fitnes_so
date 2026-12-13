// ============================================================
// modules/dashboard.js — Inicio (módulo 1)
// Tarjetas del mes, gasto por socio, pagado vs pendiente,
// comparativa de los últimos 6 meses y top categorías.
// Para el admin: aviso de errores registrados en los últimos 7 días.
//
// Pendiente por dudas: ingresos y balance (módulo Ingresos),
// % de gasto vs % de participación (duda 4).
// ============================================================

import { db } from "../firebase-config.js";
import {
  collection, query, where, getCountFromServer, Timestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc } from "../utils/html.js";
import { formatoMXN, sumar, variacionPct } from "../utils/dinero.js";
import { mesActual, mesAnterior, rangoMes, nombreMes, nombreMesCorto } from "../utils/fechas.js";
import { totalPor, vigentes, barra } from "../utils/agrupar.js";
import { reportarError } from "../utils/errores.js";
import { listarSocios } from "../data/socios.js";
import { listar, mapaNombres } from "../data/catalogos.js";
import { listarGastosRango } from "../data/gastos.js";

export async function renderDashboard(container, sesion) {
  const mes = mesActual();
  const meses = [mes];
  for (let i = 0; i < 5; i++) meses.unshift(mesAnterior(meses[0]));

  const [socios, categorias, todos] = await Promise.all([
    listarSocios(),
    listar("categorias"),
    listarGastosRango(rangoMes(meses[0]).inicio, rangoMes(mes).fin).then(vigentes),
  ]);

  const delMes = todos.filter((g) => g.fechaGasto.startsWith(mes));
  const delAnterior = todos.filter((g) => g.fechaGasto.startsWith(mesAnterior(mes)));
  const total = sumar(delMes);
  const totalAnt = sumar(delAnterior);
  const varPct = variacionPct(total, totalAnt);
  const pagado = sumar(delMes.filter((g) => g.estado === "Pagado"));
  const pendiente = total - pagado;

  const porSocio = socios.map((s) => {
    const suyos = delMes.filter((g) => g.socioId === s.id);
    return { s, total: sumar(suyos), n: suyos.length };
  }).sort((a, b) => b.total - a.total);
  const maxSocio = Math.max(0, ...porSocio.map((x) => x.total));

  const porMes = meses.map((m) => ({ m, total: sumar(todos.filter((g) => g.fechaGasto.startsWith(m))) }));
  const maxMes = Math.max(0, ...porMes.map((x) => x.total));

  const nomCat = mapaNombres(categorias);
  const topCat = totalPor(delMes, "categoriaId").slice(0, 5);

  const flecha = varPct === null ? "" : varPct > 0 ? `▲ ${varPct}%` : varPct < 0 ? `▼ ${Math.abs(varPct)}%` : "= 0%";

  container.innerHTML = `
    <div class="vista-head"><h2 class="titulo">Inicio</h2><small class="dim">Hola, ${esc(sesion.perfil.nombre)}</small></div>
    <div id="aviso-admin"></div>
    <div class="tarjetas">
      <div class="tarjeta"><small>Gasto de ${esc(nombreMes(mes))}</small><strong>${formatoMXN(total)}</strong>
        <small>${flecha ? `${flecha} vs mes anterior` : "Sin datos del mes anterior"}</small></div>
      <div class="tarjeta"><small>✓ Pagado</small><strong>${formatoMXN(pagado)}</strong></div>
      <div class="tarjeta"><small>⏳ Pendiente</small><strong>${formatoMXN(pendiente)}</strong></div>
      <div class="tarjeta"><small>Gastos registrados</small><strong>${delMes.length}</strong></div>
    </div>

    <section class="card"><h3>Gasto por socio · ${esc(nombreMes(mes))}</h3>
      ${porSocio.map(({ s, total: t, n }) => barra(
        `<span class="avatar mini" style="--c:${esc(s.color)}">${esc(s.nombre.slice(0, 1))}</span> ${esc(s.nombre)}`,
        t, maxSocio, s.color,
        `${formatoMXN(t)}${total ? ` · ${Math.round((t / total) * 100)}%` : ""} · ${n}`)).join("")}
    </section>

    <section class="card"><h3>Últimos 6 meses (total del consultorio)</h3>
      ${porMes.map(({ m, total: t }, i) => {
        const v = i ? variacionPct(t, porMes[i - 1].total) : null;
        return barra(esc(nombreMesCorto(m)), t, maxMes, "var(--accent)",
          `${formatoMXN(t)}${v === null ? "" : ` (${v > 0 ? "▲" : v < 0 ? "▼" : "="}${Math.abs(v)}%)`}`);
      }).join("")}
    </section>

    ${topCat.length ? `<section class="card"><h3>Top categorías del mes</h3>
      ${topCat.map((c) => barra(esc(nomCat[c.clave] || "Sin categoría"), c.total, topCat[0].total, "var(--accent)", formatoMXN(c.total))).join("")}
    </section>` : `<p class="vacio">Aún no hay gastos este mes. Registra el primero en <a href="#/gastos">Gastos</a>.</p>`}
  `;

  if (sesion.perfil.rol === "admin") avisoErrores(container.querySelector("#aviso-admin"));
}

// Solo admin: cuántos errores se registraron en 7 días (aviso de errores silenciosos).
async function avisoErrores(slot) {
  try {
    const hace7 = Timestamp.fromDate(new Date(Date.now() - 7 * 864e5));
    const snap = await getCountFromServer(query(collection(db, "errores"), where("fecha", ">=", hace7)));
    const n = snap.data().count;
    if (n) {
      slot.innerHTML = `<p class="nota alerta">⚠️ ${n} error(es) registrados en los últimos 7 días. Revisa la colección <code>errores</code> en Firebase o avisa a Code-Reset.</p>`;
    }
  } catch (err) {
    reportarError(err, "dashboard.avisoErrores");
  }
}
