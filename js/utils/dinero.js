// ============================================================
// utils/dinero.js
// Todo el dinero se guarda en CENTAVOS enteros (250.50 MXN -> 25050).
// Por qué: en JS 0.1 + 0.2 = 0.30000000000000004. Con enteros las
// sumas siempre cuadran al centavo. Solo se convierte a pesos al
// mostrar en pantalla.
// ============================================================

const formato = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

// Limpia un número escrito por el usuario. La coma SOLO se acepta como
// separador de miles en grupos de 3 ("1,250.50"). "12,50" se rechaza en
// lugar de convertirse en 1250 (antes pasaba eso, en silencio).
// Devuelve { enteros, dec } o null.
function partesNumero(texto) {
  const limpio = String(texto ?? "").replace(/[\s$]/g, "");
  if (!/\d/.test(limpio)) return null;
  if (!/^(\d{1,3}(,\d{3})+|\d*)(\.\d+)?$/.test(limpio)) return null;
  const [enteros, dec = ""] = limpio.replace(/,/g, "").split(".");
  return { enteros: enteros || "0", dec };
}

// "1,250.5" -> 125050 ; ".5" -> 50 ; "12,50" -> null (ambiguo).
export function pesosACentavos(texto) {
  const p = partesNumero(texto);
  if (!p || p.dec.length > 2) return null;
  return Number(p.enteros) * 100 + Number(p.dec.padEnd(2, "0"));
}

// Cantidades de artículos (pueden llevar decimales: 1.5 kg). null si no es válida.
export function leerCantidad(texto) {
  const p = partesNumero(texto);
  if (!p || p.dec.length > 3) return null;
  const n = Number(`${p.enteros}.${p.dec || "0"}`);
  return n > 0 && n <= 100000 ? n : null;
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
