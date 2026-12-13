// ============================================================
// utils/agrupar.js — cálculos de métricas (sin Firebase).
// Separado de las vistas para poder reutilizarlo en Inicio,
// Mis gastos y, más adelante, Reportes y Comparativa.
// ============================================================

// Suma montoCentavos agrupando por una llave. Devuelve [{ clave, total, n }] de mayor a menor.
export function totalPor(gastos, llave) {
  const mapa = new Map();
  for (const g of gastos) {
    const k = typeof llave === "function" ? llave(g) : g[llave];
    const actual = mapa.get(k) || { clave: k, total: 0, n: 0 };
    actual.total += g.montoCentavos || 0;
    actual.n += 1;
    mapa.set(k, actual);
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total);
}

export function vigentes(gastos) {
  return gastos.filter((g) => !g.anulado);
}

// Barra horizontal accesible: muestra el monto en texto, no solo el color.
export function barra(etiqueta, valor, maximo, color, texto) {
  const pct = maximo && valor ? Math.max(2, Math.round((valor / maximo) * 100)) : 0;
  return `
    <div class="barra-fila">
      <span class="barra-etq">${etiqueta}</span>
      <span class="barra-pista"><span class="barra" style="width:${pct}%;--c:${color}"></span></span>
      <span class="barra-val">${texto}</span>
    </div>`;
}
