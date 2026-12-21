// ============================================================
// tests/rules.test.js — pruebas de firestore.rules en el EMULADOR.
// No toca ningún proyecto real (projectId "demo-*").
// Correr:  cd tests && npm install && npm test
//
// Escenario: negocio "medicar" con 3 socios (karen, miguel, carlos) y un
// intruso con cuenta válida que NO es socio (ivan).
// ============================================================

import { readFileSync } from "node:fs";
import { test, before, after, beforeEach } from "node:test";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import {
  doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, addDoc, collection, query, where, serverTimestamp, writeBatch,
} from "firebase/firestore";

let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-medicar",
    firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
  });
});

after(async () => { await env.cleanup(); });

const SOCIOS = ["karen", "miguel", "carlos"];

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "negocios/medicar"), {
      nombre: "Medicar", miembros: SOCIOS, nombres: { karen: "Karen", miguel: "Miguel", carlos: "Carlos" },
    });
    await setDoc(doc(db, "negocios/otro"), { nombre: "Otro negocio", miembros: ["ivan"], nombres: {} });
    await setDoc(doc(db, "negocios/medicar/ingresos/i1"), ingreso("karen"));
    await setDoc(doc(db, "negocios/medicar/egresos/e1"), egreso("miguel"));
  });
});

const db = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();

function ingreso(uid, extra = {}) {
  return {
    concepto: "Consulta", categoria: "Consultas", monto: 500, fechaPercepcion: new Date("2026-12-10"),
    formaRecepcion: "Efectivo", notas: "", capturadoPor: uid, capturadoPorNombre: uid, ...extra,
  };
}
function egreso(uid, extra = {}) {
  return {
    gasto: "Renta", categoria: "Renta", monto: 8000, diaVencimiento: 5, fechaVencimiento: new Date("2026-12-05"),
    formaPago: "Transferencia", estado: "Pendiente", notas: "", capturadoPor: uid, capturadoPorNombre: uid,
    pagadoPor: uid, tieneComprobante: false, ...extra,
  };
}
const nuevo = (uid, extra) => ({ ...ingreso(uid, extra), creadoEn: serverTimestamp() });

// ---------- Lectura compartida ----------
test("los 3 socios ven los mismos ingresos y egresos", async () => {
  for (const s of SOCIOS) {
    await assertSucceeds(getDocs(collection(db(s), "negocios/medicar/ingresos")));
    await assertSucceeds(getDoc(doc(db(s), "negocios/medicar/egresos/e1")));
  }
});

test("un socio encuentra su negocio con array-contains (lo que hace app.js)", async () => {
  const snap = await assertSucceeds(getDocs(query(collection(db("carlos"), "negocios"), where("miembros", "array-contains", "carlos"))));
  if (snap.size !== 1 || snap.docs[0].id !== "medicar") throw new Error("debió encontrar solo 'medicar'");
});

test("consulta de negocios SIN filtro por mi uid se rechaza", async () => {
  await assertFails(getDocs(collection(db("karen"), "negocios")));
});

test("alguien con cuenta pero que no es socio NO ve nada", async () => {
  await assertFails(getDoc(doc(db("ivan"), "negocios/medicar")));
  await assertFails(getDocs(collection(db("ivan"), "negocios/medicar/ingresos")));
  await assertFails(getDoc(doc(db("ivan"), "negocios/medicar/egresos/e1")));
});

test("sin sesión no se lee nada", async () => {
  await assertFails(getDoc(doc(db(null), "negocios/medicar")));
  await assertFails(getDocs(collection(db(null), "negocios/medicar/ingresos")));
});

test("un socio de Medicar no ve otro negocio", async () => {
  await assertFails(getDoc(doc(db("karen"), "negocios/otro")));
});

// ---------- Alta con firma ----------
test("socio crea ingreso firmado por él mismo", async () => {
  await assertSucceeds(addDoc(collection(db("carlos"), "negocios/medicar/ingresos"), nuevo("carlos")));
  await assertSucceeds(addDoc(collection(db("carlos"), "negocios/medicar/egresos"), { ...egreso("carlos"), creadoEn: serverTimestamp() }));
});

test("no se puede capturar a nombre de otro socio", async () => {
  await assertFails(addDoc(collection(db("carlos"), "negocios/medicar/ingresos"), nuevo("karen")));
});

test("no se puede crear sin firma", async () => {
  const { capturadoPor, ...sinFirma } = ingreso("karen");
  await assertFails(addDoc(collection(db("karen"), "negocios/medicar/ingresos"), sinFirma));
});

test("monto 0, negativo o texto se rechaza en el servidor", async () => {
  for (const monto of [0, -10, "500"]) {
    await assertFails(addDoc(collection(db("karen"), "negocios/medicar/ingresos"), nuevo("karen", { monto })));
  }
});

test("el intruso no puede escribir", async () => {
  await assertFails(addDoc(collection(db("ivan"), "negocios/medicar/ingresos"), nuevo("ivan")));
});

// ---------- Edición / borrado (mismo nivel para los 3) ----------
test("cualquier socio edita y borra registros de otro (acceso igual)", async () => {
  await assertSucceeds(updateDoc(doc(db("carlos"), "negocios/medicar/ingresos/i1"), { monto: 650 }));
  await assertSucceeds(updateDoc(doc(db("karen"), "negocios/medicar/egresos/e1"), { estado: "Pagado" }));
  await assertSucceeds(deleteDoc(doc(db("carlos"), "negocios/medicar/egresos/e1")));
});

test("la firma de quién capturó no se puede cambiar", async () => {
  await assertFails(updateDoc(doc(db("miguel"), "negocios/medicar/ingresos/i1"), { capturadoPor: "miguel" }));
  await assertFails(updateDoc(doc(db("miguel"), "negocios/medicar/ingresos/i1"), { capturadoPorNombre: "Miguel" }));
});

test("editar con monto inválido se rechaza", async () => {
  await assertFails(updateDoc(doc(db("karen"), "negocios/medicar/ingresos/i1"), { monto: 0 }));
});

test("el intruso no edita ni borra", async () => {
  await assertFails(updateDoc(doc(db("ivan"), "negocios/medicar/ingresos/i1"), { monto: 1 }));
  await assertFails(deleteDoc(doc(db("ivan"), "negocios/medicar/ingresos/i1")));
});

// ---------- Documento del negocio ----------
test("nadie puede agregarse como socio desde la app", async () => {
  await assertFails(updateDoc(doc(db("karen"), "negocios/medicar"), { miembros: [...SOCIOS, "ivan"] }));
  await assertFails(updateDoc(doc(db("ivan"), "negocios/medicar"), { miembros: [...SOCIOS, "ivan"] }));
  await assertFails(setDoc(doc(db("ivan"), "negocios/nuevo"), { miembros: ["ivan"] }));
});

test("socio que sale (se quita de miembros) pierde acceso de inmediato", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), "negocios/medicar"), { miembros: ["karen", "miguel"] });
  });
  await assertFails(getDocs(collection(db("carlos"), "negocios/medicar/ingresos")));
  await assertSucceeds(getDocs(collection(db("karen"), "negocios/medicar/ingresos")));
});

// ---------- Aviso de errores ----------
const reporte = (uid, extra = {}) => ({
  origen: "test", mensaje: "falló", codigo: "", version: "11", agente: "node", uid, fecha: serverTimestamp(), ...extra,
});

test("socio guarda reporte de error; no lo edita ni borra", async () => {
  const ref = await assertSucceeds(addDoc(collection(db("karen"), "negocios/medicar/errores"), reporte("karen")));
  await assertFails(updateDoc(doc(db("karen"), ref.path), { mensaje: "x" }));
  await assertFails(deleteDoc(doc(db("karen"), ref.path)));
});

test("reporte de error con uid ajeno, campos extra o de intruso se rechaza", async () => {
  await assertFails(addDoc(collection(db("karen"), "negocios/medicar/errores"), reporte("miguel")));
  await assertFails(addDoc(collection(db("karen"), "negocios/medicar/errores"), reporte("karen", { extra: 1 })));
  await assertFails(addDoc(collection(db("ivan"), "negocios/medicar/errores"), reporte("ivan")));
});

// ---------- Rutas viejas / no previstas ----------
test("la ruta vieja users/{uid} de Medicar v1 queda cerrada", async () => {
  await assertFails(setDoc(doc(db("karen"), "users/karen/ingresos/x"), ingreso("karen")));
  await assertFails(getDoc(doc(db("karen"), "users/karen/ingresos/x")));
});

// ---------- ¿Quién pagó? y comprobantes (v12) ----------
const FOTO = "data:image/jpeg;base64," + "A".repeat(2000);
const nuevoEgreso = (uid, extra) => ({ ...egreso(uid, extra), creadoEn: serverTimestamp() });

// Igual que repo.addEgreso(): egreso + foto en un batch.
function altaConFoto(uid, extra = {}, foto = { imagen: FOTO, subidoPor: uid, subidoEn: serverTimestamp() }) {
  const d = db(uid);
  const ref = doc(collection(d, "negocios/medicar/egresos"));
  const b = writeBatch(d);
  b.set(ref, nuevoEgreso(uid, { tieneComprobante: true, ...extra }));
  b.set(doc(d, "negocios/medicar/comprobantes", ref.id), foto);
  return { commit: () => b.commit(), id: ref.id };
}

test("socio registra gasto pagado de su bolsa, de otro socio o de la caja", async () => {
  await assertSucceeds(addDoc(collection(db("karen"), "negocios/medicar/egresos"), nuevoEgreso("karen", { pagadoPor: "karen" })));
  await assertSucceeds(addDoc(collection(db("karen"), "negocios/medicar/egresos"), nuevoEgreso("karen", { pagadoPor: "miguel" })));
  await assertSucceeds(addDoc(collection(db("karen"), "negocios/medicar/egresos"), nuevoEgreso("karen", { pagadoPor: "caja" })));
});

test("pagador que no es socio, o sin pagador, se rechaza", async () => {
  await assertFails(addDoc(collection(db("karen"), "negocios/medicar/egresos"), nuevoEgreso("karen", { pagadoPor: "ivan" })));
  const { pagadoPor, ...sin } = nuevoEgreso("karen");
  await assertFails(addDoc(collection(db("karen"), "negocios/medicar/egresos"), sin));
  await assertFails(updateDoc(doc(db("karen"), "negocios/medicar/egresos/e1"), { pagadoPor: "ivan" }));
});

test("gasto con comprobante se guarda junto con su foto; todos la pueden ver", async () => {
  const alta = altaConFoto("miguel");
  await assertSucceeds(alta.commit());
  for (const s of SOCIOS) await assertSucceeds(getDoc(doc(db(s), "negocios/medicar/comprobantes", alta.id)));
  await assertFails(getDoc(doc(db("ivan"), "negocios/medicar/comprobantes", alta.id)));
});

test("no se puede marcar 'con comprobante' sin subir la foto", async () => {
  await assertFails(addDoc(collection(db("karen"), "negocios/medicar/egresos"), nuevoEgreso("karen", { tieneComprobante: true })));
  await assertFails(updateDoc(doc(db("karen"), "negocios/medicar/egresos/e1"), { tieneComprobante: true }));
});

test("agregar comprobante después (editar) funciona en batch", async () => {
  const d = db("carlos");
  const b = writeBatch(d);
  b.update(doc(d, "negocios/medicar/egresos/e1"), { tieneComprobante: true });
  b.set(doc(d, "negocios/medicar/comprobantes/e1"), { imagen: FOTO, subidoPor: "carlos", subidoEn: serverTimestamp() });
  await assertSucceeds(b.commit());
});

test("foto que no es JPEG, muy grande, firmada por otro o con campos extra se rechaza", async () => {
  const malos = [
    { imagen: "data:image/png;base64,AAAA", subidoPor: "karen", subidoEn: serverTimestamp() },
    { imagen: "data:image/jpeg;base64," + "A".repeat(900001), subidoPor: "karen", subidoEn: serverTimestamp() },
    { imagen: FOTO, subidoPor: "miguel", subidoEn: serverTimestamp() },
    { imagen: FOTO, subidoPor: "karen", subidoEn: serverTimestamp(), extra: 1 },
  ];
  for (const foto of malos) await assertFails(altaConFoto("karen", {}, foto).commit());
});

test("foto grande pero válida (~700 000 caracteres, el máximo que genera la app) se acepta", async () => {
  const grande = "data:image/jpeg;base64," + "A".repeat(700000);
  await assertSucceeds(altaConFoto("karen", {}, { imagen: grande, subidoPor: "karen", subidoEn: serverTimestamp() }).commit());
});

test("el intruso no sube comprobantes", async () => {
  await assertFails(setDoc(doc(db("ivan"), "negocios/medicar/comprobantes/e1"), { imagen: FOTO, subidoPor: "ivan", subidoEn: serverTimestamp() }));
});

test("no se puede borrar la foto sola si el gasto sigue diciendo 'con comprobante'", async () => {
  const alta = altaConFoto("karen");
  await alta.commit();
  await assertFails(deleteDoc(doc(db("miguel"), "negocios/medicar/comprobantes", alta.id)));
});

test("no se pueden subir fotos huérfanas (sin gasto, o gasto sin marcar)", async () => {
  const foto = { imagen: FOTO, subidoPor: "karen", subidoEn: serverTimestamp() };
  await assertFails(setDoc(doc(db("karen"), "negocios/medicar/comprobantes/no-existe"), foto));
  await assertFails(setDoc(doc(db("karen"), "negocios/medicar/comprobantes/e1"), foto)); // e1 tiene tieneComprobante:false
});

test("reporte de error con mensaje enorme se rechaza", async () => {
  await assertFails(addDoc(collection(db("karen"), "negocios/medicar/errores"), reporte("karen", { mensaje: "x".repeat(1001) })));
});

test("editar un gasto viejo (sin tieneComprobante) funciona si la app manda el campo", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const { tieneComprobante, ...viejo } = egreso("miguel");
    await setDoc(doc(ctx.firestore(), "negocios/medicar/egresos/viejo"), viejo);
  });
  await assertSucceeds(updateDoc(doc(db("karen"), "negocios/medicar/egresos/viejo"), { monto: 10, tieneComprobante: false }));
});

test("borrar gasto borra también su comprobante (batch)", async () => {
  const alta = altaConFoto("karen");
  await alta.commit();
  const d = db("miguel");
  const b = writeBatch(d);
  b.delete(doc(d, "negocios/medicar/egresos", alta.id));
  b.delete(doc(d, "negocios/medicar/comprobantes", alta.id));
  await assertSucceeds(b.commit());
});

// ---------- Cierre de mes e historial (v16) ----------
// Los datos base (i1, e1) tienen fecha de diciembre 2026.
async function cerrar(mes, uid = "karen") {
  await setDoc(doc(db(uid), "negocios/medicar/cierres", mes), { cerradoPor: uid, cerradoPorNombre: "Karen", cerradoEn: serverTimestamp() });
}

test("socio cierra un mes; nadie puede editarlo ni cambiarle la firma", async () => {
  await assertSucceeds(cerrar("2026-12"));
  await assertFails(updateDoc(doc(db("miguel"), "negocios/medicar/cierres/2026-12"), { cerradoPorNombre: "x" }));
  await assertFails(setDoc(doc(db("miguel"), "negocios/medicar/cierres/2026-11"), { cerradoPor: "karen", cerradoPorNombre: "K", cerradoEn: serverTimestamp() }));
  await assertFails(setDoc(doc(db("miguel"), "negocios/medicar/cierres/mal"), { cerradoPor: "miguel", cerradoPorNombre: "M", cerradoEn: serverTimestamp() }));
  await assertFails(cerrar("2026-10", "ivan"));
});

test("con el mes cerrado no se crea, edita ni borra nada de ese mes", async () => {
  await cerrar("2026-12");
  await assertFails(addDoc(collection(db("karen"), "negocios/medicar/egresos"), { ...egreso("karen"), creadoEn: serverTimestamp() }));
  await assertFails(addDoc(collection(db("karen"), "negocios/medicar/ingresos"), nuevo("karen")));
  await assertFails(updateDoc(doc(db("karen"), "negocios/medicar/egresos/e1"), { monto: 1 }));
  await assertFails(updateDoc(doc(db("karen"), "negocios/medicar/ingresos/i1"), { monto: 1 }));
  await assertFails(deleteDoc(doc(db("karen"), "negocios/medicar/egresos/e1")));
  await assertFails(deleteDoc(doc(db("karen"), "negocios/medicar/ingresos/i1")));
});

test("no se puede sacar un gasto de un mes cerrado cambiándole la fecha (ni meterlo)", async () => {
  await cerrar("2026-12");
  await assertFails(updateDoc(doc(db("karen"), "negocios/medicar/egresos/e1"), { fechaVencimiento: new Date("2027-01-10T06:00:00Z") }));
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "negocios/medicar/egresos/enero"), egreso("karen", { fechaVencimiento: new Date("2027-01-10T06:00:00Z") }));
  });
  await assertFails(updateDoc(doc(db("karen"), "negocios/medicar/egresos/enero"), { fechaVencimiento: new Date("2026-12-10T06:00:00Z") }));
  await assertSucceeds(updateDoc(doc(db("karen"), "negocios/medicar/egresos/enero"), { monto: 77 })); // enero sigue abierto
});

test("otro mes sigue abierto y al reabrir se puede editar de nuevo", async () => {
  await cerrar("2026-11");
  await assertSucceeds(updateDoc(doc(db("karen"), "negocios/medicar/egresos/e1"), { monto: 5 }));
  await cerrar("2026-12");
  await assertFails(updateDoc(doc(db("karen"), "negocios/medicar/egresos/e1"), { monto: 6 }));
  await assertSucceeds(deleteDoc(doc(db("miguel"), "negocios/medicar/cierres/2026-12")));
  await assertSucceeds(updateDoc(doc(db("karen"), "negocios/medicar/egresos/e1"), { monto: 6 }));
});

test("fecha que no es fecha (texto) se rechaza", async () => {
  await assertFails(addDoc(collection(db("karen"), "negocios/medicar/egresos"), { ...egreso("karen", { fechaVencimiento: "2026-12-05" }), creadoEn: serverTimestamp() }));
});

test("no se puede cambiar la foto de un gasto de un mes cerrado", async () => {
  const alta = altaConFoto("karen");
  await alta.commit();
  await cerrar("2026-12");
  await assertFails(setDoc(doc(db("karen"), "negocios/medicar/comprobantes", alta.id), { imagen: FOTO, subidoPor: "karen", subidoEn: serverTimestamp() }));
});

const entrada = (uid, extra = {}) => ({
  accion: "crear", coleccion: "egresos", docId: "e1", descripcion: "Agua", monto: 100, uid, nombre: "Karen", fecha: serverTimestamp(), ...extra,
});

test("historial: se agrega junto con el cambio (batch) y todos lo leen", async () => {
  const d = db("karen");
  const b = writeBatch(d);
  const ref = doc(collection(d, "negocios/medicar/egresos"));
  b.set(ref, { ...egreso("karen"), creadoEn: serverTimestamp() });
  b.set(doc(collection(d, "negocios/medicar/historial")), entrada("karen", { docId: ref.id }));
  await assertSucceeds(b.commit());
  for (const s of SOCIOS) await assertSucceeds(getDocs(collection(db(s), "negocios/medicar/historial")));
  await assertFails(getDocs(collection(db("ivan"), "negocios/medicar/historial")));
});

test("historial: nadie lo edita ni lo borra, ni escribe a nombre de otro", async () => {
  const ref = await assertSucceeds(addDoc(collection(db("karen"), "negocios/medicar/historial"), entrada("karen")));
  await assertFails(updateDoc(doc(db("karen"), ref.path), { monto: 0 }));
  await assertFails(deleteDoc(doc(db("karen"), ref.path)));
  await assertFails(addDoc(collection(db("karen"), "negocios/medicar/historial"), entrada("miguel")));
  await assertFails(addDoc(collection(db("karen"), "negocios/medicar/historial"), entrada("karen", { accion: "hackear" })));
  await assertFails(addDoc(collection(db("karen"), "negocios/medicar/historial"), entrada("karen", { fecha: new Date("2020-01-01") })));
  await assertFails(addDoc(collection(db("ivan"), "negocios/medicar/historial"), entrada("ivan")));
});

// ----- v18.1 (auditoría): forma del documento -----
test("v18.1: gasto con campo extra, estado inventado o textos vacíos/enormes se rechaza", async () => {
  const col = collection(db("karen"), "negocios/medicar/egresos");
  await assertSucceeds(addDoc(col, egreso("karen", { creadoEn: serverTimestamp() })));
  await assertFails(addDoc(col, egreso("karen", { esAdmin: true })));
  await assertFails(addDoc(col, egreso("karen", { estado: "Regalado" })));
  await assertFails(addDoc(col, egreso("karen", { gasto: "" })));
  await assertFails(addDoc(col, egreso("karen", { gasto: "x".repeat(121) })));
  await assertFails(addDoc(col, egreso("karen", { notas: "x".repeat(501) })));
  await assertFails(addDoc(col, egreso("karen", { categoria: 5 })));
});

test("v18.1: editar un gasto metiéndole un campo extra se rechaza; editar normal sigue funcionando", async () => {
  const ref = doc(db("carlos"), "negocios/medicar/egresos/e1");
  await assertSucceeds(updateDoc(ref, { estado: "Pagado", notas: "ok" }));
  await assertFails(updateDoc(ref, { basura: "x" }));
  await assertFails(updateDoc(ref, { estado: "Otro" }));
});

test("v18.1: ingreso con campo extra o concepto vacío se rechaza", async () => {
  const col = collection(db("karen"), "negocios/medicar/ingresos");
  await assertSucceeds(addDoc(col, ingreso("karen", { creadoEn: serverTimestamp() })));
  await assertFails(addDoc(col, ingreso("karen", { extra: 1 })));
  await assertFails(addDoc(col, ingreso("karen", { concepto: "" })));
  await assertFails(updateDoc(doc(db("karen"), "negocios/medicar/ingresos/i1"), { notas: "x".repeat(501) }));
});

test("v18.1: fecha guardada a mediodía cae en su mes para el cierre", async () => {
  // 1 de enero 12:00 en México = 18:00 UTC del 1 de enero (antes, a medianoche
  // con un teléfono en UTC+, podía caer en diciembre).
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "negocios/medicar/cierres/2027-01"), { cerradoPor: "karen", cerradoPorNombre: "Karen" });
  });
  const col = collection(db("karen"), "negocios/medicar/egresos");
  await assertFails(addDoc(col, egreso("karen", { fechaVencimiento: new Date("2027-01-01T18:00:00Z") })));
  await assertSucceeds(addDoc(col, egreso("karen", { fechaVencimiento: new Date("2026-12-31T18:00:00Z") })));
});
