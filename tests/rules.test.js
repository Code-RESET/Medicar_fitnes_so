// ============================================================
// tests/rules.test.js — pruebas de firestore.rules en el EMULADOR.
// No toca ningún proyecto real (projectId "demo-*").
// Correr:  cd tests && npm install && npm test
// ============================================================

import { readFileSync } from "node:fs";
import { test, before, after, beforeEach } from "node:test";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import {
  doc, setDoc, getDoc, updateDoc, deleteDoc, addDoc, collection, writeBatch, serverTimestamp, Timestamp,
} from "firebase/firestore";

let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-medicar",
    firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
  });
});

after(async () => { await env.cleanup(); });

// Datos base: admin (efren), socio (ana), socio inactivo (beto), y un gasto de ana.
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "socios/efren"), { nombre: "Efrén", rol: "admin", activo: true });
    await setDoc(doc(db, "socios/ana"), { nombre: "Ana", rol: "socio", activo: true });
    await setDoc(doc(db, "socios/beto"), { nombre: "Beto", rol: "socio", activo: false });
    await setDoc(doc(db, "categorias/insumos"), { nombre: "Insumos", activo: true });
    await setDoc(doc(db, "proveedores/p1"), { nombre: "Farmacia", activo: true });
    await setDoc(doc(db, "gastos/g-ana"), gasto("ana", { version: 1 }));
  });
});

const db = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();

function gasto(socioId, extra = {}) {
  return {
    socioId, concepto: "Guantes", categoriaId: "insumos", montoCentavos: 25050,
    fechaGasto: "2026-12-10", formaPago: "Efectivo", pagadoPor: "caja_comun",
    estado: "Pagado", anulado: false, createdBy: socioId, updatedBy: socioId, ...extra,
  };
}

// ---------- Ayudantes: escriben IGUAL que la app (js/data/gastos.js) ----------
// Alta: gasto (version 1) + artículos + bitácora "<id>_1" en un batch.
async function crear(uid, socioId, extra = {}, { items = [], bitacora = {}, sinBitacora = false } = {}) {
  const d = db(uid);
  const b = writeBatch(d);
  const ref = doc(collection(d, "gastos"));
  const datos = gasto(socioId, { createdBy: uid, updatedBy: uid, version: 1,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), itemsCount: items.length, ...extra });
  b.set(ref, datos);
  for (const it of items) b.set(doc(collection(ref, "items")), it);
  if (!sinBitacora) {
    b.set(doc(d, "bitacora", `${ref.id}_1`), { accion: "crear", coleccion: "gastos", docId: ref.id, socioId: uid,
      fecha: serverTimestamp(), antes: null, despues: { concepto: datos.concepto, montoCentavos: datos.montoCentavos }, ...bitacora });
  }
  return { commit: () => b.commit(), ref };
}

// Edición/anulación: versión + 1 y bitácora "<id>_<version>".
async function editar(uid, gastoId, cambios, { accion = "editar", version, bitacora = {}, sinBitacora = false, idBitacora } = {}) {
  let actual;
  await env.withSecurityRulesDisabled(async (ctx) => { actual = (await getDoc(doc(ctx.firestore(), "gastos", gastoId))).data(); });
  const v = version ?? (actual.version || 0) + 1;
  const d = db(uid);
  const b = writeBatch(d);
  b.update(doc(d, "gastos", gastoId), { ...cambios, version: v, updatedBy: uid, updatedAt: serverTimestamp() });
  if (!sinBitacora) {
    const antes = Object.fromEntries(Object.keys(cambios).filter((k) => k !== "updatedBy").map((k) => [k, actual[k] ?? null]));
    const despues = Object.fromEntries(Object.keys(cambios).filter((k) => k !== "updatedBy").map((k) => [k, cambios[k]]));
    b.set(doc(d, "bitacora", idBitacora ?? `${gastoId}_${v}`), { accion, coleccion: "gastos", docId: gastoId, socioId: uid,
      fecha: serverTimestamp(), antes, despues, ...bitacora });
  }
  return b.commit();
}

const alta = async (...a) => (await crear(...a)).commit();

// ---------- Acceso general ----------
test("sin sesión no lee nada", async () => {
  await assertFails(getDoc(doc(db(null), "gastos/g-ana")));
});

test("usuario autenticado que no es socio no lee gastos", async () => {
  await assertFails(getDoc(doc(db("intruso"), "gastos/g-ana")));
});

test("socio inactivo no lee gastos", async () => {
  await assertFails(getDoc(doc(db("beto"), "gastos/g-ana")));
});

test("socio activo lee todos los gastos (transparencia)", async () => {
  await assertSucceeds(getDoc(doc(db("efren"), "gastos/g-ana")));
});

// ---------- Crear gastos ----------
test("socio crea gasto a su nombre (con bitácora)", async () => {
  await assertSucceeds(alta("ana", "ana"));
});

test("crear gasto SIN bitácora se rechaza", async () => {
  await assertFails(alta("ana", "ana", {}, { sinBitacora: true }));
});

test("socio NO crea gasto a nombre de otro", async () => {
  await assertFails(alta("ana", "efren"));
});

test("admin crea gasto a nombre de otro socio", async () => {
  await assertSucceeds(alta("efren", "ana"));
});

test("monto con decimales (no centavos enteros) se rechaza", async () => {
  await assertFails(alta("ana", "ana", { montoCentavos: 250.5 }));
});

test("monto cero o negativo se rechaza", async () => {
  await assertFails(alta("ana", "ana", { montoCentavos: 0 }));
});

test("campo desconocido se rechaza", async () => {
  await assertFails(alta("ana", "ana", { rol: "admin" }));
});

test("no se puede crear un gasto ya anulado", async () => {
  await assertFails(alta("ana", "ana", { anulado: true }));
});

test("gasto para un socio que no existe se rechaza", async () => {
  await assertFails(alta("efren", "fantasma"));
});

test("socio inactivo no crea gastos", async () => {
  await assertFails(alta("beto", "beto"));
});

test("categoría o proveedor inexistente se rechaza; proveedor vacío se acepta", async () => {
  await assertFails(alta("ana", "ana", { categoriaId: "no-existe" }));
  await assertFails(alta("ana", "ana", { proveedorId: "no-existe" }));
  await assertSucceeds(alta("ana", "ana", { proveedorId: "p1" }));
  await assertSucceeds(alta("ana", "ana", { proveedorId: "" }));
});

test("fecha imposible se rechaza", async () => {
  await assertFails(alta("ana", "ana", { fechaGasto: "9999-99-99" }));
  await assertFails(alta("ana", "ana", { fechaGasto: "2026-13-01" }));
  await assertFails(alta("ana", "ana", { fechaVencimiento: "2026-12-32" }));
});

test("sin createdAt/updatedAt o con fecha inventada se rechaza", async () => {
  const fechaFalsa = Timestamp.fromDate(new Date("2020-01-01"));
  await assertFails(alta("ana", "ana", { createdAt: fechaFalsa }));
  const d = db("ana");
  const b = writeBatch(d);
  const ref = doc(collection(d, "gastos"));
  b.set(ref, gasto("ana", { version: 1 })); // sin marcas de tiempo
  b.set(doc(d, "bitacora", `${ref.id}_1`), { accion: "crear", coleccion: "gastos", docId: ref.id, socioId: "ana", fecha: serverTimestamp(), antes: null, despues: {} });
  await assertFails(b.commit());
});

// ---------- Editar / anular ----------
test("socio edita su gasto (con bitácora)", async () => {
  await assertSucceeds(editar("ana", "g-ana", { concepto: "Gasas" }));
});

test("editar SIN bitácora se rechaza", async () => {
  await assertFails(editar("ana", "g-ana", { montoCentavos: 99999900 }, { sinBitacora: true }));
});

test("editar sin subir la versión, o saltándola, se rechaza", async () => {
  await assertFails(editar("ana", "g-ana", { concepto: "x" }, { version: 1 }));
  await assertFails(editar("ana", "g-ana", { concepto: "x" }, { version: 5 }));
});

test("socio anula su gasto", async () => {
  await assertSucceeds(editar("ana", "g-ana", { anulado: true, motivoAnulacion: "duplicado" }, { accion: "anular" }));
});

test("socio NO reasigna su gasto a otro socio", async () => {
  await assertFails(editar("ana", "g-ana", { socioId: "efren" }));
});

test("socio NO des-anula un gasto", async () => {
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "gastos/g-ana"), { anulado: true }));
  await assertFails(editar("ana", "g-ana", { anulado: false }));
});

test("otro socio NO edita gasto ajeno", async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "socios/carlos"), { nombre: "Carlos", rol: "socio", activo: true }));
  await assertFails(editar("carlos", "g-ana", { concepto: "x" }));
});

test("admin edita/anula gasto ajeno", async () => {
  await assertSucceeds(editar("efren", "g-ana", { anulado: true, motivoAnulacion: "error" }, { accion: "anular" }));
});

test("updatedBy falso se rechaza", async () => {
  const d = db("ana");
  const b = writeBatch(d);
  b.update(doc(d, "gastos/g-ana"), { concepto: "x", version: 2, updatedBy: "efren", updatedAt: serverTimestamp() });
  b.set(doc(d, "bitacora/g-ana_2"), { accion: "editar", coleccion: "gastos", docId: "g-ana", socioId: "ana", fecha: serverTimestamp(), antes: {}, despues: {} });
  await assertFails(b.commit());
});

test("nadie borra gastos, ni el admin", async () => {
  await assertFails(deleteDoc(doc(db("efren"), "gastos/g-ana")));
  await assertFails(deleteDoc(doc(db("ana"), "gastos/g-ana")));
});

// ---------- Items (qué se compró) ----------
const item = (extra = {}) => ({ descripcion: "Caja de guantes", cantidad: 2, precioUnitarioCentavos: 12525, subtotalCentavos: 25050, ...extra });

test("socio crea gasto + artículos + bitácora en un mismo batch", async () => {
  await assertSucceeds(alta("ana", "ana", {}, { items: [item(), item({ descripcion: "Gasas" })] }));
});

test("artículos fuera de rango se rechazan", async () => {
  await assertFails(alta("ana", "ana", {}, { items: [item({ subtotalCentavos: 999999999 })] }));
  await assertFails(alta("ana", "ana", {}, { items: [item({ cantidad: 1e9 })] }));
});

test("NO se agregan ni cambian artículos después de crear el gasto", async () => {
  await assertFails(addDoc(collection(db("ana"), "gastos/g-ana/items"), item()));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "gastos/g-ana/items/i1"), item()));
  await assertFails(setDoc(doc(db("ana"), "gastos/g-ana/items/i1"), item({ subtotalCentavos: 1 })));
  await assertFails(deleteDoc(doc(db("ana"), "gastos/g-ana/items/i1")));
});

test("otro socio NO agrega artículos al gasto ajeno", async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "socios/carlos"), { nombre: "Carlos", rol: "socio", activo: true }));
  await assertFails(addDoc(collection(db("carlos"), "gastos/g-ana/items"), item()));
});

// ---------- Socios ----------
test("socio NO se sube a admin a sí mismo", async () => {
  await assertFails(updateDoc(doc(db("ana"), "socios/ana"), { rol: "admin" }));
});

test("usuario nuevo NO se registra como socio", async () => {
  await assertFails(setDoc(doc(db("intruso"), "socios/intruso"), { nombre: "X", rol: "admin", activo: true }));
});

test("usuario lee solo SU perfil de socio aunque no esté activo", async () => {
  await assertSucceeds(getDoc(doc(db("intruso"), "socios/intruso")));
  await assertSucceeds(getDoc(doc(db("beto"), "socios/beto")));
  await assertFails(getDoc(doc(db("beto"), "socios/ana")));
  await assertFails(getDoc(doc(db("intruso"), "socios/ana")));
});

test("admin da de alta socio", async () => {
  await assertSucceeds(setDoc(doc(db("efren"), "socios/carlos"), { nombre: "Carlos", rol: "socio", activo: true, participacionPct: null }));
});

// ---------- Catálogos ----------
test("solo admin crea categorías", async () => {
  await assertFails(setDoc(doc(db("ana"), "categorias/renta"), { nombre: "Renta", activo: true }));
  await assertSucceeds(setDoc(doc(db("efren"), "categorias/renta"), { nombre: "Renta", activo: true }));
});

test("socio crea proveedor pero no lo edita", async () => {
  await assertSucceeds(setDoc(doc(db("ana"), "proveedores/p2"), { nombre: "Farmacia X", activo: true }));
  await assertFails(updateDoc(doc(db("ana"), "proveedores/p2"), { activo: false }));
  await assertSucceeds(updateDoc(doc(db("efren"), "proveedores/p2"), { activo: false }));
});

// ---------- Bitácora ----------
test("bitácora: socio no la lee; admin sí; nadie la cambia", async () => {
  await assertSucceeds(editar("ana", "g-ana", { concepto: "Gasas" }));
  await assertFails(getDoc(doc(db("ana"), "bitacora/g-ana_2")));
  await assertSucceeds(getDoc(doc(db("efren"), "bitacora/g-ana_2")));
  await assertFails(updateDoc(doc(db("efren"), "bitacora/g-ana_2"), { accion: "anular" }));
  await assertFails(deleteDoc(doc(db("efren"), "bitacora/g-ana_2")));
});

test("bitácora: entrada suelta (sin cambiar el gasto) se rechaza", async () => {
  await assertFails(setDoc(doc(db("ana"), "bitacora/g-ana_2"), { accion: "editar", coleccion: "gastos", docId: "g-ana", socioId: "ana", fecha: serverTimestamp(), antes: {}, despues: {} }));
  await assertFails(setDoc(doc(db("ana"), "bitacora/x_1"), { accion: "crear", coleccion: "gastos", docId: "no-existe", socioId: "ana", fecha: serverTimestamp(), antes: null, despues: {} }));
});

test("bitácora: a nombre de otro o con id que no es <gasto>_<version> se rechaza", async () => {
  await assertFails(editar("ana", "g-ana", { concepto: "x" }, { bitacora: { socioId: "efren" } }));
  await assertFails(editar("ana", "g-ana", { concepto: "x" }, { idBitacora: "otro-id" }));
});

test("bitácora: 'despues' o 'antes' falsos se rechazan", async () => {
  await assertFails(editar("ana", "g-ana", { montoCentavos: 99999900 }, { bitacora: { despues: { montoCentavos: 100 } } }));
  await assertFails(editar("ana", "g-ana", { montoCentavos: 99999900 }, { bitacora: { antes: { montoCentavos: 1 } } }));
});

test("bitácora: acción equivocada se rechaza ('crear' en edición, 'anular' sin anular)", async () => {
  await assertFails(editar("ana", "g-ana", { concepto: "x" }, { accion: "crear" }));
  await assertFails(editar("ana", "g-ana", { concepto: "x" }, { accion: "anular" }));
});

test("bitácora: fecha inventada se rechaza", async () => {
  await assertFails(editar("ana", "g-ana", { concepto: "x" }, { bitacora: { fecha: Timestamp.fromDate(new Date("2020-01-01")) } }));
});

// ---------- Errores ----------
test("errores: socio reporta libremente; no-socio solo 1 con id = su uid; solo admin lee", async () => {
  await assertSucceeds(setDoc(doc(db("ana"), "errores/e1"), { uid: "ana", mensaje: "falló algo", origen: "window.onerror" }));
  await assertSucceeds(addDoc(collection(db("ana"), "errores"), { uid: "ana", mensaje: "otro" }));
  await assertSucceeds(setDoc(doc(db("intruso"), "errores/intruso"), { uid: "intruso", mensaje: "sin perfil" }));
  await assertFails(setDoc(doc(db("intruso"), "errores/intruso"), { uid: "intruso", mensaje: "otra vez" }));
  await assertFails(addDoc(collection(db("intruso"), "errores"), { uid: "intruso", mensaje: "spam" }));
  await assertFails(setDoc(doc(db(null), "errores/e2"), { uid: "x", mensaje: "x" }));
  await assertFails(getDoc(doc(db("ana"), "errores/e1")));
  await assertSucceeds(getDoc(doc(db("efren"), "errores/e1")));
});

test("errores: campos con tope y fecha del servidor", async () => {
  await assertSucceeds(setDoc(doc(db("ana"), "errores/e3"), { uid: "ana", mensaje: "x", url: "http://a", fecha: serverTimestamp() }));
  await assertFails(setDoc(doc(db("ana"), "errores/e4"), { uid: "ana", mensaje: "x", userAgent: "x".repeat(301) }));
  await assertFails(setDoc(doc(db("ana"), "errores/e5"), { uid: "ana", mensaje: "x", fecha: Timestamp.fromDate(new Date("2020-01-01")) }));
});

// ---------- Otros límites ----------
test("gasto: textos opcionales con tope de tamaño", async () => {
  await assertFails(alta("ana", "ana", { motivoAnulacion: "x".repeat(301) }));
  await assertFails(alta("ana", "ana", { proveedorId: 123 }));
  await assertFails(alta("ana", "ana", { itemsCount: 1.5 }));
});

test("socio: color solo como #RRGGBB", async () => {
  await assertSucceeds(setDoc(doc(db("efren"), "socios/carlos"), { nombre: "Carlos", rol: "socio", activo: true, color: "#4FC3F7" }));
  await assertFails(setDoc(doc(db("efren"), "socios/dani"), { nombre: "Dani", rol: "socio", activo: true, color: "red;background:url(x)" }));
});

// ---------- Colecciones aún bloqueadas ----------
test("ingresos y liquidaciones siguen cerradas", async () => {
  await assertFails(setDoc(doc(db("efren"), "ingresos/i1"), { montoCentavos: 100 }));
  await assertFails(setDoc(doc(db("efren"), "liquidaciones/l1"), { montoCentavos: 100 }));
});
