// ============================================================
// data/perfil.js
// Lee el perfil del socio que inició sesión: socios/{uid}.
// Tener cuenta en Firebase Auth NO basta para entrar: además debe
// existir su documento en `socios` y estar activo. Así, si alguien
// crea una cuenta por fuera o se da de baja a un socio, no ve nada.
// Los documentos de `socios` solo los crea el administrador (en la
// fase 1, a mano desde la consola de Firebase; ver README.md).
// ============================================================

import { db } from "../firebase-config.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Devuelve { ok: true, perfil } o { ok: false, motivo, error? }.
// motivo: "sin-perfil" | "inactivo" | "error"
export async function cargarPerfil(uid) {
  try {
    const snap = await getDoc(doc(db, "socios", uid));
    if (!snap.exists()) return { ok: false, motivo: "sin-perfil" };

    const perfil = { uid, ...snap.data() };
    if (perfil.activo !== true) return { ok: false, motivo: "inactivo" };
    return { ok: true, perfil };
  } catch (error) {
    // permission-denied también cae aquí: con las reglas, un usuario
    // sin perfil activo no puede leer `socios`.
    if (error?.code === "permission-denied") return { ok: false, motivo: "sin-perfil" };
    return { ok: false, motivo: "error", error };
  }
}
