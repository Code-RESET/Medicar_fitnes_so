// ============================================================
// utils/fechas.js
// Las fechas de gasto se guardan como texto "AAAA-MM-DD".
// Ventaja: se ordenan y filtran por rango como texto
// ("2026-12-01" <= f < "2027-01-01") sin problemas de zona horaria.
// ============================================================

const pad = (n) => String(n).padStart(2, "0");

export function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// "2026-12" del mes actual
export function mesActual() {
  return hoyISO().slice(0, 7);
}

// Rango [inicio, fin) de un mes "AAAA-MM"
export function rangoMes(mes) {
  const [a, m] = mes.split("-").map(Number);
  const sig = m === 12 ? `${a + 1}-01` : `${a}-${pad(m + 1)}`;
  return { inicio: `${mes}-01`, fin: `${sig}-01` };
}

export function mesAnterior(mes) {
  const [a, m] = mes.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${pad(m - 1)}`;
}

export function nombreMes(mes) {
  const [a, m] = mes.split("-").map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString("es-MX", { month: "long", year: "numeric" });
}

// "dic 2026" — para etiquetas de gráficas donde no cabe el nombre completo
export function nombreMesCorto(mes) {
  const [a, m] = mes.split("-").map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString("es-MX", { month: "short", year: "numeric" });
}

// "AAAA-MM" con mes 01-12. En Firefox/Safari de escritorio <input type="month">
// es un campo de texto y la persona puede escribir cualquier cosa.
export function mesValido(mes) {
  return /^20\d{2}-(0[1-9]|1[0-2])$/.test(String(mes || ""));
}

// "AAAA-MM-DD" real (mismo formato que exige firestore.rules).
export function fechaValida(f) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(f || ""))) return false;
  const [a, m, d] = f.split("-").map(Number);
  const x = new Date(a, m - 1, d);
  return x.getMonth() === m - 1 && x.getDate() === d; // descarta 2026-02-30
}
