// ============================================================
// logic/liquidacion.js — "¿Quién le debe a quién?"
//
// Regla (supuesto acordado para la v16): lo que cada socio pagó DE SU
// BOLSA en el mes se reparte en PARTES IGUALES entre los socios. Lo que
// pagó la "Caja del negocio" no entra (ya es dinero de todos). Solo
// cuentan los gastos marcados como "Pagado".
//
// Ejemplo: Karen pagó $3,000 y Miguel $1,000; Carlos $0.
//   Total $4,000 ÷ 3 = $1,333.33 le toca a cada uno.
//   Karen puso $1,666.67 de más; Miguel debe $333.33 y Carlos $1,333.33.
//   → Carlos le paga $1,333.33 a Karen y Miguel le paga $333.33 a Karen.
//
// Es una función "pura": recibe datos y regresa el resultado, sin tocar
// pantalla ni Firebase. Así se puede probar y reutilizar (Inicio y Excel).
// ============================================================

const aCentavos = (n) => Math.round((Number(n) || 0) * 100);

/**
 * @param {Array} egresosMes  egresos del mes (cualquier estado)
 * @param {Array} socios      [{ uid, nombre }]
 * @returns {{ total:number, cuota:number, filas:Array, transferencias:Array }}
 *          montos en pesos (con centavos ya redondeados)
 */
export function calcularLiquidacion(egresosMes, socios) {
  const aporte = new Map(socios.map((s) => [s.uid, 0]));
  egresosMes.forEach((r) => {
    if (r.estado === "Pagado" && aporte.has(r.pagadoPor)) {
      aporte.set(r.pagadoPor, aporte.get(r.pagadoPor) + aCentavos(r.monto));
    }
  });

  const total = [...aporte.values()].reduce((a, b) => a + b, 0);
  const n = socios.length || 1;
  // Se reparte en centavos enteros; los centavos que sobran de la división
  // se asignan a los primeros socios para que todo cuadre exacto.
  const base = Math.floor(total / n);
  let sobrante = total - base * n;

  const filas = socios.map((s) => {
    const cuota = base + (sobrante-- > 0 ? 1 : 0);
    const aporto = aporte.get(s.uid);
    return { uid: s.uid, nombre: s.nombre, aporto, cuota, saldo: aporto - cuota };
  });

  // Emparejar a quien debe con quien puso de más (de mayor a mayor).
  const deudores = filas.filter((f) => f.saldo < 0).map((f) => ({ ...f, resta: -f.saldo })).sort((a, b) => b.resta - a.resta);
  const acreedores = filas.filter((f) => f.saldo > 0).map((f) => ({ ...f, resta: f.saldo })).sort((a, b) => b.resta - a.resta);
  const transferencias = [];
  let i = 0;
  let j = 0;
  while (i < deudores.length && j < acreedores.length) {
    const monto = Math.min(deudores[i].resta, acreedores[j].resta);
    if (monto > 0) transferencias.push({ de: deudores[i].nombre, a: acreedores[j].nombre, monto: monto / 100 });
    deudores[i].resta -= monto;
    acreedores[j].resta -= monto;
    if (deudores[i].resta === 0) i++;
    if (acreedores[j].resta === 0) j++;
  }

  return {
    total: total / 100,
    cuota: base / 100,
    filas: filas.map((f) => ({ ...f, aporto: f.aporto / 100, cuota: f.cuota / 100, saldo: f.saldo / 100 })),
    transferencias,
  };
}
