// ============================================================
// utils/dinero.js
// Todo el dinero se guarda en CENTAVOS enteros (250.50 MXN -> 25050).
// Por qué: en JS 0.1 + 0.2 = 0.30000000000000004. Con enteros las
// sumas siempre cuadran al centavo. Solo se convierte a pesos al
// mostrar en pantalla.
// ============================================================

const formato = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

// "1,250.5" -> 125050 ; devuelve null si no es un monto válido.
export function pesosACentavos(texto) {
  const limpio = String(texto ?? "").replace(/[,\s$]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return null;
  const [enteros, dec = ""] = limpio.split(".");
  return Number(enteros) * 100 + Number(dec.padEnd(2, "0"));
}

export function formatoMXN(centavos) {
  return formato.format((centavos || 0) / 100);
}

export function sumar(lista, campo = "montoCentavos") {
  return lista.reduce((acc, x) => acc + (x[campo] || 0), 0);
}

// Variación % entre dos montos; null si el anterior es 0 (no se puede dividir).
export function variacionPct(actual, anterior) {
  if (!anterior) return null;
  return Math.round(((actual - anterior) / anterior) * 1000) / 10;
}
