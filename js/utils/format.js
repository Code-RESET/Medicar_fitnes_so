// ============================================================
// utils/format.js
// Helpers de formato compartidos por todos los módulos: moneda,
// fechas y llaves de mes (YYYY-MM) usadas para agrupar/filtrar.
// ============================================================

const currencyFormatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
});

export function formatCurrency(amount) {
  return currencyFormatter.format(Number(amount) || 0);
}

export function formatDate(date) {
  const d = toDate(date);
  if (!d) return "";
  return d.toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateShort(date) {
  const d = toDate(date);
  if (!d) return "";
  return d.toLocaleDateString("es-MX", { day: "2-digit", month: "short" });
}

export function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value.toDate === "function") return value.toDate(); // Firestore Timestamp
  return new Date(value);
}

export function monthKey(date) {
  const d = toDate(date);
  if (!d) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(monthKeyStr) {
  const [year, month] = monthKeyStr.split("-").map(Number);
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString("es-MX", { month: "long", year: "numeric" });
}

export function shiftMonthKey(monthKeyStr, delta) {
  const [year, month] = monthKeyStr.split("-").map(Number);
  const d = new Date(year, month - 1 + delta, 1);
  return monthKey(d);
}

// Mueve una fecha al mismo día del mes de destino, sin desbordarse al mes
// siguiente cuando ese día no existe ahí (ej. 31 de enero -> 28/29 de
// febrero, no marzo). Se usa para "duplicar mes anterior".
export function shiftDateToMonth(date, targetMonthKeyStr) {
  const d = toDate(date);
  if (!d) return null;
  const [year, month] = targetMonthKeyStr.split("-").map(Number);
  const lastDayOfTargetMonth = new Date(year, month, 0).getDate();
  const day = Math.min(d.getDate(), lastDayOfTargetMonth);
  return new Date(year, month - 1, day);
}

export function currentMonthKey() {
  return monthKey(new Date());
}

export function daysUntil(date) {
  const d = toDate(date);
  if (!d) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);
  return Math.round((target - today) / 86400000);
}

// ------------------------------------------------------------
// Montos en CENTAVOS (enteros). Regla del proyecto: en Firestore
// nunca se guardan pesos con decimales, porque 0.1 + 0.2 da
// 0.30000000000000004 en JavaScript. Con enteros la suma siempre
// cuadra; solo se convierte a pesos al MOSTRAR.
// ------------------------------------------------------------

export function formatCentavos(centavos) {
  return formatCurrency((Number(centavos) || 0) / 100);
}

// Convierte lo que el usuario escribe ("1,250.5", "$300") a centavos
// SIN pasar por multiplicar un decimal (1250.5 * 100 puede dar
// 125049.99999). Se separa la parte entera y los decimales como texto.
// Devuelve null si el texto no es un monto válido.
export function pesosACentavos(texto) {
  let limpio = String(texto ?? "").replace(/[\s,$]/g, "");
  if (limpio.startsWith(".")) limpio = "0" + limpio; // ".5" -> "0.5"
  if (!/^\d+(\.\d{0,2})?$/.test(limpio)) return null;
  const [entero, decimales = ""] = limpio.split(".");
  return Number(entero) * 100 + Number(decimales.padEnd(2, "0"));
}
