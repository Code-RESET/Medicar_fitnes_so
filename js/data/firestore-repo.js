// ============================================================
// data/firestore-repo.js
// Acceso a datos real vía Firestore — versión NEGOCIO COMPARTIDO.
//
// Antes (Medicar v1, una sola persona):  users/{uid}/ingresos
// Ahora (3 socios, mismos datos):        negocios/{negocioId}/ingresos
//
// Analogía del taller: antes cada socio tenía su propio cajón con
// llave; ahora hay UN solo cajón del negocio y la lista `miembros`
// del documento negocios/{negocioId} dice quién tiene copia de la
// llave. Las reglas (firestore.rules) revisan esa lista en el
// servidor, no aquí.
//
// Además, cada registro nuevo se "firma" con quién lo capturó
// (capturadoPor = uid, capturadoPorNombre = nombre visible), para
// que en la lista se vea qué socio lo metió.
// ============================================================

import { db } from "../firebase-config.js";
import {
  collection,
  doc,
  addDoc,
  onSnapshot,
  query,
  where,
  getDocsFromServer,
  getDocsFromCache,
  getDoc,
  writeBatch,
  orderBy,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { reportError } from "../utils/errors.js";
import { anotarEnBatch, escucharHistorial } from "./historial.js";
import { escucharCierre, cerrarMes, reabrirMes } from "./cierres.js";
import { enviar } from "./cola-offline.js";

// Busca el negocio al que pertenece este usuario. Devuelve
// { id, nombre, nombres } o null si no es miembro de ninguno.
// Las reglas solo dejan leer negocios donde el usuario está en
// `miembros`, por eso la consulta DEBE llevar el mismo filtro
// (Firestore rechaza consultas que podrían traer docs prohibidos).
export async function findNegocioForUser(uid) {
  const q = query(collection(db, "negocios"), where("miembros", "array-contains", uid));
  // FromServer: sin red, getDocs() puede responder "vacío" desde caché y
  // la app concluiría que no es socio (y le cerraría la sesión).
  // v17: sin red se usa la copia del teléfono SOLO si trae el negocio
  // (ya entró antes en este teléfono). Si la copia está vacía se lanza el
  // error original y app.js ofrece "Reintentar" (nunca cierra sesión).
  let snap;
  try {
    snap = await getDocsFromServer(q);
  } catch (err) {
    if (err?.code === "permission-denied") throw err;
    const copia = await getDocsFromCache(q).catch(() => null);
    if (!copia || copia.empty) throw err;
    snap = copia;
  }
  if (snap.empty) return null;
  const d = snap.docs[0];
  const data = d.data();
  return { id: d.id, nombre: data.nombre || "", miembros: data.miembros || [], nombres: data.nombres || {} };
}

// Nombre que se muestra para un socio: el del mapa `nombres` del
// negocio, o la parte del correo antes de la @ si no está.
export function displayName(negocio, user) {
  return (negocio?.nombres && negocio.nombres[user.uid]) || (user.email || "").split("@")[0] || "Socio";
}

function snapshotToRecords(snapshot) {
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Sin un callback de error, onSnapshot falla en silencio: la lista se
// queda vacía y se ve idéntica a "no hay registros". Con esto se avisa.
function onSnapshotError(err) {
  if (err && typeof err === "object") err.yaReportado = true; // evita doble aviso en reportes
  reportError(err, "firestore.onSnapshot", "No se pudieron cargar los datos. Revisa tu conexión.");
}

// Lee una consulta UNA vez, directo del servidor (datos completos).
// Sin red, usa la copia del teléfono y lo marca con completo: false para
// que quien la pidió avise que el resultado puede estar incompleto.
async function leerUnaVez(q) {
  try {
    const snap = await getDocsFromServer(q);
    return { registros: snapshotToRecords(snap), completo: true };
  } catch (err) {
    if (err?.code === "permission-denied") throw err;
    const snap = await getDocsFromCache(q);
    return { registros: snapshotToRecords(snap), completo: false };
  }
}

export function createFirestoreRepo(negocio, user) {
  const negocioId = negocio.id;
  const firma = () => ({
    capturadoPor: user.uid,
    capturadoPorNombre: displayName(negocio, user),
    creadoEn: serverTimestamp(),
  });
  const colRef = (name) => collection(db, "negocios", negocioId, name);
  const docRef = (name, id) => doc(db, "negocios", negocioId, name, id);
  // Consultas de ingresos/egresos; rango opcional { desde, hasta }.
  const qIngresos = (rango) => rango
    ? query(colRef("ingresos"), where("fechaPercepcion", ">=", rango.desde), where("fechaPercepcion", "<", rango.hasta), orderBy("fechaPercepcion", "desc"))
    : query(colRef("ingresos"), orderBy("fechaPercepcion", "desc"));
  const qEgresos = (rango) => rango
    ? query(colRef("egresos"), where("fechaVencimiento", ">=", rango.desde), where("fechaVencimiento", "<", rango.hasta), orderBy("fechaVencimiento", "asc"))
    : query(colRef("egresos"), orderBy("fechaVencimiento", "asc"));
  const fotoDoc = (imagen) => ({ imagen, subidoPor: user.uid, subidoEn: serverTimestamp() });
  // Quién hace el cambio (para el historial y los cierres).
  const quien = { negocioId, uid: user.uid, nombre: displayName(negocio, user) };
  // Anota el historial en el batch y lo envía con cola-offline.js.
  // Regresa "subido" o "en-cola" (sin señal: se sube al regresar).
  const anotarYEnviar = (batch, accion, coleccion, docId, registro) => {
    const descripcion = registro?.gasto || registro?.concepto || "";
    const historialId = anotarEnBatch(batch, quien, { accion, coleccion, docId, descripcion, monto: registro?.monto });
    return enviar(batch, { historialId, accion, descripcion });
  };

  return {
    isDemo: false,
    negocioId,

    // onError opcional: quien necesite enterarse de la falla (ej. los
    // reportes de Excel, para soltar el botón) la recibe además del aviso.
    // rango opcional { desde, hasta }: solo trae documentos de esas fechas
    // (ver utils/month-sub.js). Sin rango trae todo (solo el respaldo).
    subscribeIngresos(callback, onError, rango) {
      return onSnapshot(qIngresos(rango), (snap) => callback(snapshotToRecords(snap)), (err) => {
        onSnapshotError(err);
        onError?.(err);
      });
    },

    subscribeEgresos(callback, onError, rango) {
      return onSnapshot(qEgresos(rango), (snap) => callback(snapshotToRecords(snap)), (err) => {
        onSnapshotError(err);
        onError?.(err);
      });
    },

    // v18.1 (auditoría): lectura de UNA vez para los Excel. Antes se usaba
    // el primer aviso de onSnapshot, pero con la caché del teléfono ese
    // primer aviso puede traer solo lo que ya estaba guardado localmente
    // (p. ej. los meses que ese socio abrió) y el "Respaldo completo"
    // salía incompleto sin avisar. Ver leerUnaVez() abajo.
    leerIngresos: (rango) => leerUnaVez(qIngresos(rango)),
    leerEgresos: (rango) => leerUnaVez(qEgresos(rango)),

    // Alta: se agrega la firma de quién capturó.
    // Edición: NO se toca la firma (las reglas impiden cambiarla).
    // Cada cambio va en un writeBatch junto con su renglón de historial.
    async addIngreso(data) {
      const ref = doc(colRef("ingresos"));
      const batch = writeBatch(db);
      batch.set(ref, { ...data, ...firma() });
      return anotarYEnviar(batch, "crear", "ingresos", ref.id, data);
    },
    async updateIngreso(id, data) {
      const batch = writeBatch(db);
      batch.update(docRef("ingresos", id), data);
      return anotarYEnviar(batch, "editar", "ingresos", id, data);
    },
    async deleteIngreso(id, registro) {
      const batch = writeBatch(db);
      batch.delete(docRef("ingresos", id));
      return anotarYEnviar(batch, "borrar", "ingresos", id, registro);
    },

    // "¿Quién pagó?": "caja" = dinero del negocio; si no, uid del socio.
    nombrePagador(pagadoPor) {
      if (!pagadoPor) return "";
      if (pagadoPor === "caja") return "Caja del negocio";
      return negocio.nombres[pagadoPor] || "Socio";
    },

    // Lista de socios para el selector "¿Quién pagó?".
    socios() {
      return negocio.miembros.map((uid) => ({
        uid,
        nombre: negocio.nombres[uid] || "Socio",
      }));
    },

    // Egresos + comprobante: la foto vive en OTRO documento
    // (negocios/{id}/comprobantes/{egresoId}) para que la lista de
    // egresos no descargue todas las fotos cada vez que se abre.
    // Se guardan en un writeBatch: o se guardan los dos, o ninguno
    // (nunca queda un gasto marcado "con comprobante" sin foto).
    async addEgreso(data, fotoDataUrl = null) {
      const ref = doc(colRef("egresos"));
      const batch = writeBatch(db);
      batch.set(ref, { ...data, tieneComprobante: Boolean(fotoDataUrl), ...firma() });
      if (fotoDataUrl) batch.set(docRef("comprobantes", ref.id), fotoDoc(fotoDataUrl));
      return anotarYEnviar(batch, "crear", "egresos", ref.id, data);
    },
    async updateEgreso(id, data, fotoDataUrl = null) {
      const batch = writeBatch(db);
      batch.update(docRef("egresos", id), fotoDataUrl ? { ...data, tieneComprobante: true } : data);
      if (fotoDataUrl) batch.set(docRef("comprobantes", id), fotoDoc(fotoDataUrl));
      return anotarYEnviar(batch, "editar", "egresos", id, data);
    },
    async deleteEgreso(id, registro) {
      const batch = writeBatch(db);
      batch.delete(docRef("egresos", id));
      batch.delete(docRef("comprobantes", id));
      return anotarYEnviar(batch, "borrar", "egresos", id, registro);
    },
    // ----- Cierre de mes e historial (archivos propios en data/) -----
    escucharCierre: (mes, cb, onErr) => escucharCierre(negocioId, mes, cb, onErr || onSnapshotError),
    cerrarMes: (mes) => cerrarMes(quien, mes),
    reabrirMes: (mes) => reabrirMes(quien, mes),
    escucharHistorial: (cuantos, cb, onErr) => escucharHistorial(negocioId, cuantos, cb, onErr || onSnapshotError),

    async getComprobante(egresoId) {
      const snap = await getDoc(docRef("comprobantes", egresoId));
      return snap.exists() ? snap.data().imagen : null;
    },
  };
}

// Guarda un reporte del aviso de errores silenciosos (utils/errors.js)
// en negocios/{negocioId}/errores. Las reglas solo permiten CREAR
// (nadie los edita ni borra desde la app) y exigen que uid sea el tuyo.
export async function saveErrorRecord(negocioId, uid, registro) {
  await addDoc(collection(db, "negocios", negocioId, "errores"), { ...registro, uid, fecha: serverTimestamp() });
}
