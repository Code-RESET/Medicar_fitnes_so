// ============================================================
// modules/mis-gastos.js — Vista por socio (módulo 3)
// Cuánto ha gastado un socio, en qué, a quién le compra y qué
// tiene pendiente. Por defecto muestra al socio que inició sesión;
// se puede cambiar de socio porque todos ven todo (propuesta duda 5).
// ============================================================

import { esc } from "../utils/html.js";
import { formatoMXN, sumar } from "../utils/dinero.js";
import { mesActual, rangoMes, nombreMes, mesValido } from "../utils/fechas.js";
import { totalPor, vigentes, barra } from "../utils/agrupar.js";
import { reportarError } from "../utils/errores.js";
import { listarSocios } from "../data/socios.js";
import { listar, mapaNombres } from "../data/catalogos.js";
import { listarGastosRango } from "../data/gastos.js";

let mes = mesActual();
let socioSel = null;
let uidAnterior = null; // si cambia el usuario, se reinician socio y mes
let tk = 0; // turno de consulta: descarta respuestas viejas que lleguen tarde

export async function renderMisGastos(container, sesion) {
  const [socios, categorias, proveedores] = await Promise.all([
    listarSocios(), listar("categorias"), listar("proveedores"),
  ]);
  if (uidAnterior !== sesion.user.uid) {
    socioSel = sesion.user.uid;
    uidAnterior = sesion.user.uid;
    mes = mesActual();
  }

  container.innerHTML = `
    <div class="vista-head"><h2 class="titulo">Mis gastos</h2></div>
    <div class="filtros">
      <label class="field"><span>Socio</span><select id="m-socio">
        ${socios.map((s) => `<option value="${esc(s.id)}" ${s.id === socioSel ? "selected" : ""}>${esc(s.nombre)}${s.id === sesion.user.uid ? " (yo)" : ""}</option>`).join("")}
      </select></label>
      <label class="field"><span>Mes</span><input type="month" id="m-mes" value="${mes}" placeholder="AAAA-MM" /></label>
    </div>
    <div id="m-cuerpo"><div class="cargando">Cargando…</div></div>`;

  const pintar = async () => {
    const cuerpo = container.querySelector("#m-cuerpo");
    cuerpo.innerHTML = `<div class="cargando">Cargando…</div>`;
    const turno = ++tk;
    const mesPedido = mes; // se copia: `mes` puede cambiar mientras se espera
    const socioPedido = socioSel;
    try {
      const anio = mesPedido.slice(0, 4);
      // Una sola consulta del año: sirve para el acumulado y para el mes.
      const todos = await listarGastosRango(`${anio}-01-01`, `${Number(anio) + 1}-01-01`);
      if (turno !== tk) return; // llegó tarde: ya se pidió otro mes/socio
      const delAnio = vigentes(todos).filter((g) => g.socioId === socioPedido);
      const { inicio, fin } = rangoMes(mesPedido);
      const delMes = delAnio.filter((g) => g.fechaGasto >= inicio && g.fechaGasto < fin);
      const socio = socios.find((s) => s.id === socioPedido);
      const color = socio?.color || "#9ACD32";
      const nomCat = mapaNombres(categorias);
      const nomProv = mapaNombres(proveedores);

      const pagado = sumar(delMes.filter((g) => g.estado === "Pagado"));
      const pendiente = sumar(delMes.filter((g) => g.estado === "Pendiente"));
      const porCat = totalPor(delMes, "categoriaId");
      const porProv = totalPor(delMes.filter((g) => g.proveedorId), "proveedorId").slice(0, 5);
      const porConcepto = totalPor(delMes, (g) => g.concepto.trim().toLowerCase()).slice(0, 5);
      const max = (l) => l[0]?.total || 0;
      // Se agrupa sin importar mayúsculas, pero se muestra como lo escribió el socio.
      const etiquetaConcepto = (clave) => delMes.find((g) => g.concepto.trim().toLowerCase() === clave)?.concepto.trim() || clave;

      cuerpo.innerHTML = `
        <div class="tarjetas">
          <div class="tarjeta"><small>Gasto de ${esc(nombreMes(mesPedido))}</small><strong>${formatoMXN(sumar(delMes))}</strong><small>${delMes.length} gasto(s)</small></div>
          <div class="tarjeta"><small>Acumulado ${esc(anio)}</small><strong>${formatoMXN(sumar(delAnio))}</strong></div>
          <div class="tarjeta"><small>✓ Pagado</small><strong>${formatoMXN(pagado)}</strong></div>
          <div class="tarjeta"><small>⏳ Pendiente</small><strong>${formatoMXN(pendiente)}</strong></div>
        </div>
        ${delMes.length ? `
        <section class="card"><h3>En qué gastó (categorías)</h3>
          ${porCat.map((c) => barra(esc(nomCat[c.clave] || "Sin categoría"), c.total, max(porCat), color, formatoMXN(c.total))).join("")}
        </section>
        <section class="card"><h3>Qué compra más (conceptos)</h3>
          ${porConcepto.map((c) => barra(esc(etiquetaConcepto(c.clave)), c.total, max(porConcepto), color, `${formatoMXN(c.total)} · ${c.n}×`)).join("")}
        </section>
        ${porProv.length ? `<section class="card"><h3>A quién le compra (proveedores)</h3>
          ${porProv.map((p) => barra(esc(nomProv[p.clave] || "—"), p.total, max(porProv), color, formatoMXN(p.total))).join("")}
        </section>` : ""}
        ${pendiente ? `<section class="card"><h3>⏳ Pendientes por pagar</h3>
          <ul class="lista-simple">${delMes.filter((g) => g.estado === "Pendiente").map((g) =>
            `<li>${esc(g.concepto)} · <strong>${formatoMXN(g.montoCentavos)}</strong>${g.fechaVencimiento ? ` · vence ${esc(g.fechaVencimiento)}` : ""}</li>`).join("")}</ul>
        </section>` : ""}
        ` : `<p class="vacio">Sin gastos en este mes.</p>`}`;
    } catch (err) {
      if (turno !== tk) return;
      cuerpo.innerHTML = `<p class="error-text">No se pudo cargar el resumen.</p>`;
      reportarError(err, "mis-gastos.cargar");
    }
  };

  container.querySelector("#m-socio").addEventListener("change", (e) => { socioSel = e.target.value; pintar(); });
  container.querySelector("#m-mes").addEventListener("change", (e) => {
    const valor = e.target.value.trim();
    if (valor && !mesValido(valor)) {
      container.querySelector("#m-cuerpo").innerHTML = `<p class="error-text">Escribe el mes como AAAA-MM (ej. 2026-12).</p>`;
      return;
    }
    mes = valor || mesActual();
    pintar();
  });
  await pintar();
}
