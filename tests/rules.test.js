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
    await setDoc(doc(db, "gastos/g-ana"), gasto("ana"));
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
test("socio crea gasto a su nombre", async () => {
  await assertSucceeds(addDoc(collection(db("ana"), "gastos"), gasto("ana")));
});

test("socio NO crea gasto a nombre de otro", async () => {
  await assertFails(addDoc(collection(db("ana"), "gastos"), gasto("efren", { createdBy: "ana", updatedBy: "ana" })));
});

test("admin crea gasto a nombre de otro socio", async () => {
  await assertSucceeds(addDoc(collection(db("efren"), "gastos"), gasto("ana", { createdBy: "efren", updatedBy: "efren" })));
});

test("monto con decimales (no centavos enteros) se rechaza", async () => {
  await assertFails(addDoc(collection(db("ana"), "gastos"), gasto("ana", { montoCentavos: 250.5 })));
});

test("monto cero o negativo se rechaza", async () => {
  await assertFails(addDoc(collection(db("ana"), "gastos"), gasto("ana", { montoCentavos: 0 })));
});

test("campo desconocido se rechaza", async () => {
  await assertFails(addDoc(collection(db("ana"), "gastos"), gasto("ana", { rol: "admin" })));
});

test("no se puede crear un gasto ya anulado", async () => {
  await assertFails(addDoc(collection(db("ana"), "gastos"), gasto("ana", { anulado: true })));
});

test("gasto para un socio que no existe se rechaza", async () => {
  await assertFails(addDoc(collection(db("efren"), "gastos"), gasto("fantasma", { createdBy: "efren", updatedBy: "efren" })));
});

test("socio inactivo no crea gastos", async () => {
  await assertFails(addDoc(collection(db("beto"), "gastos"), gasto("beto")));
});

// ---------- Editar / anular ----------
test("socio edita su gasto", async () => {
  await assertSucceeds(updateDoc(doc(db("ana"), "gastos/g-ana"), { concepto: "Gasas", updatedBy: "ana" }));
});

test("socio anula su gasto", async () => {
  await assertSucceeds(updateDoc(doc(db("ana"), "gastos/g-ana"), { anulado: true, motivoAnulacion: "duplicado", updatedBy: "ana" }));
});

test("socio NO reasigna su gasto a otro socio", async () => {
  await assertFails(updateDoc(doc(db("ana"), "gastos/g-ana"), { socioId: "efren", updatedBy: "ana" }));
});

test("socio NO des-anula un gasto", async () => {
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "gastos/g-ana"), { anulado: true }));
  await assertFails(updateDoc(doc(db("ana"), "gastos/g-ana"), { anulado: false, updatedBy: "ana" }));
});

test("otro socio NO edita gasto ajeno", async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "socios/carlos"), { nombre: "Carlos", rol: "socio", activo: true }));
  await assertFails(updateDoc(doc(db("carlos"), "gastos/g-ana"), { concepto: "x", updatedBy: "carlos" }));
});

test("admin edita/anula gasto ajeno", async () => {
  await assertSucceeds(updateDoc(doc(db("efren"), "gastos/g-ana"), { anulado: true, updatedBy: "efren" }));
});

test("updatedBy falso se rechaza", async () => {
  await assertFails(updateDoc(doc(db("ana"), "gastos/g-ana"), { concepto: "x", updatedBy: "efren" }));
});

test("nadie borra gastos, ni el admin", async () => {
  await assertFails(deleteDoc(doc(db("efren"), "gastos/g-ana")));
  await assertFails(deleteDoc(doc(db("ana"), "gastos/g-ana")));
});

// ---------- Items (qué se compró) ----------
test("socio crea gasto + artículos en un mismo batch", async () => {
  const d = db("ana");
  const b = writeBatch(d);
  const g = doc(collection(d, "gastos"));
  b.set(g, gasto("ana", { itemsCount: 1 }));
  b.set(doc(collection(g, "items")), { descripcion: "Caja de guantes", cantidad: 2, precioUnitarioCentavos: 12525, subtotalCentavos: 25050 });
  await assertSucceeds(b.commit());
});

test("otro socio NO agrega artículos al gasto ajeno", async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "socios/carlos"), { nombre: "Carlos", rol: "socio", activo: true }));
  await assertFails(addDoc(collection(db("carlos"), "gastos/g-ana/items"), { descripcion: "x", cantidad: 1, precioUnitarioCentavos: 1, subtotalCentavos: 1 }));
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
  await assertSucceeds(setDoc(doc(db("ana"), "proveedores/p1"), { nombre: "Farmacia X", activo: true }));
  await assertFails(updateDoc(doc(db("ana"), "proveedores/p1"), { activo: false }));
  await assertSucceeds(updateDoc(doc(db("efren"), "proveedores/p1"), { activo: false }));
});

// ---------- Bitácora y errores ----------
test("bitácora: socio escribe a su nombre, no la lee; admin sí la lee", async () => {
  // Como la app: gasto + bitácora en el mismo batch.
  const dAna = db("ana");
  const b = writeBatch(dAna);
  b.update(doc(dAna, "gastos/g-ana"), { concepto: "Gasas", updatedBy: "ana", updatedAt: serverTimestamp() });
  b.set(doc(dAna, "bitacora/b1"), { accion: "editar", coleccion: "gastos", docId: "g-ana", socioId: "ana", fecha: serverTimestamp() });
  await assertSucceeds(b.commit());
  await assertFails(setDoc(doc(db("ana"), "bitacora/b2"), { accion: "crear", coleccion: "gastos", docId: "g-ana", socioId: "efren", fecha: serverTimestamp() }));
  await assertFails(getDoc(doc(db("ana"), "bitacora/b1")));
  await assertSucceeds(getDoc(doc(db("efren"), "bitacora/b1")));
  await assertFails(updateDoc(doc(db("efren"), "bitacora/b1"), { accion: "anular" }));
});

test("errores: cualquier usuario con sesión reporta, solo admin lee", async () => {
  await assertSucceeds(setDoc(doc(db("intruso"), "errores/e1"), { uid: "intruso", mensaje: "falló algo", origen: "window.onerror" }));
  await assertFails(setDoc(doc(db(null), "errores/e2"), { uid: "x", mensaje: "x" }));
  await assertFails(getDoc(doc(db("ana"), "errores/e1")));
  await assertSucceeds(getDoc(doc(db("efren"), "errores/e1")));
});

// ---------- Colecciones aún bloqueadas ----------
test("ingresos y liquidaciones siguen cerradas", async () => {
  await assertFails(setDoc(doc(db("efren"), "ingresos/i1"), { montoCentavos: 100 }));
  await assertFails(setDoc(doc(db("efren"), "liquidaciones/l1"), { montoCentavos: 100 }));
});

// ---------- v0.2.1: endurecimiento ----------
const fechaFalsa = Timestamp.fromDate(new Date("2020-01-01"));

test("bitácora: entrada suelta (sin cambiar el gasto en el mismo batch) se rechaza", async () => {
  await assertFails(setDoc(doc(db("ana"), "bitacora/b6"), { accion: "crear", coleccion: "gastos", docId: "g-ana", socioId: "ana", fecha: serverTimestamp() }));
  await assertFails(setDoc(doc(db("ana"), "bitacora/b7"), { accion: "crear", coleccion: "gastos", docId: "no-existe", socioId: "ana", fecha: serverTimestamp() }));
});

test("bitácora: crear gasto + artículos + bitácora en un batch (flujo real de la app)", async () => {
  const d = db("ana");
  const b = writeBatch(d);
  const ref = doc(collection(d, "gastos"));
  b.set(ref, gasto("ana", { itemsCount: 1, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  b.set(doc(collection(ref, "items")), { descripcion: "x", cantidad: 1, precioUnitarioCentavos: 100, subtotalCentavos: 100 });
  b.set(doc(collection(d, "bitacora")), { accion: "crear", coleccion: "gastos", docId: ref.id, socioId: "ana", fecha: serverTimestamp(), antes: null, despues: { concepto: "Guantes" } });
  await assertSucceeds(b.commit());
});

test("bitácora: fecha inventada o sin fecha se rechaza", async () => {
  await assertFails(setDoc(doc(db("ana"), "bitacora/b3"), { accion: "crear", coleccion: "gastos", docId: "g-ana", socioId: "ana", fecha: fechaFalsa }));
  await assertFails(setDoc(doc(db("ana"), "bitacora/b4"), { accion: "crear", coleccion: "gastos", docId: "g-ana", socioId: "ana" }));
  await assertFails(setDoc(doc(db("ana"), "bitacora/b5"), { accion: "crear", coleccion: "socios", docId: "ana", socioId: "ana", fecha: serverTimestamp() }));
});

test("gasto: createdAt/updatedAt deben ser hora del servidor", async () => {
  await assertSucceeds(addDoc(collection(db("ana"), "gastos"), gasto("ana", { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })));
  await assertFails(addDoc(collection(db("ana"), "gastos"), gasto("ana", { createdAt: fechaFalsa })));
  await assertFails(updateDoc(doc(db("ana"), "gastos/g-ana"), { concepto: "X", updatedBy: "ana", updatedAt: fechaFalsa }));
  await assertSucceeds(updateDoc(doc(db("ana"), "gastos/g-ana"), { concepto: "X", updatedBy: "ana", updatedAt: serverTimestamp() }));
});

test("gasto: textos opcionales con tope de tamaño", async () => {
  await assertFails(addDoc(collection(db("ana"), "gastos"), gasto("ana", { motivoAnulacion: "x".repeat(301) })));
  await assertFails(addDoc(collection(db("ana"), "gastos"), gasto("ana", { proveedorId: 123 })));
  await assertFails(addDoc(collection(db("ana"), "gastos"), gasto("ana", { itemsCount: 1.5 })));
  await assertSucceeds(addDoc(collection(db("ana"), "gastos"), gasto("ana", { proveedorId: "p1", itemsCount: 2 })));
});

test("socio: color solo como #RRGGBB", async () => {
  await assertSucceeds(setDoc(doc(db("efren"), "socios/carlos"), { nombre: "Carlos", rol: "socio", activo: true, color: "#4FC3F7" }));
  await assertFails(setDoc(doc(db("efren"), "socios/dani"), { nombre: "Dani", rol: "socio", activo: true, color: "red;background:url(x)" }));
});

test("errores: campos con tope y fecha del servidor", async () => {
  await assertSucceeds(setDoc(doc(db("ana"), "errores/e3"), { uid: "ana", mensaje: "x", url: "http://a", fecha: serverTimestamp() }));
  await assertFails(setDoc(doc(db("ana"), "errores/e4"), { uid: "ana", mensaje: "x", userAgent: "x".repeat(301) }));
  await assertFails(setDoc(doc(db("ana"), "errores/e5"), { uid: "ana", mensaje: "x", fecha: fechaFalsa }));
});
