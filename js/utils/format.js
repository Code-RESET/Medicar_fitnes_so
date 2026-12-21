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
  return new Date(year, month - 1, day, 12); // a mediodía: ver fechaDesdeInput()
}

// v18.1: convierte el valor de un <input type="date"> ("2026-12-05") en la
// fecha que se guarda, a las 12:00 del día (antes 00:00). Las reglas de
// Firestore sacan el mes en hora UTC; a medianoche, un teléfono con otra
// zona horaria podía caer en el día (y el mes) anterior. A mediodía el día
// es el mismo en cualquier zona de América y Europa.
export function fechaDesdeInput(valor) {
  return new Date(`${valor}T12:00:00`);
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

// Rango de fechas [desde, hasta) que cubre el mes `key` y los
// `mesesAtras` meses anteriores. Se usa para pedirle a Firestore SOLO
// esos documentos (ver data/firestore-repo.js).
export function monthRange(key, mesesAtras = 0) {
  const [y, m] = key.split("-").map(Number);
  return { desde: new Date(y, m - 1 - mesesAtras, 1), hasta: new Date(y, m, 1) };
}
