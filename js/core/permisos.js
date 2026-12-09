// ============================================================
// core/permisos.js
// Permisos SOLO para la interfaz: deciden qué botones y menús se
// muestran. NO son seguridad. La seguridad real está en
// firestore.rules (servidor): aunque alguien manipule la página,
// Firestore rechaza lo que las reglas no permiten.
//
// Lección NEXORA: ahí existía puede() pero nunca se llamaba.
// Aquí cada función es de una sola línea y cada pantalla que la
// necesite debe LLAMARLA explícitamente; las reglas equivalentes en
// firestore.rules también se llaman en cada `allow`.
// ============================================================

export function esAdmin(perfil) {
  return perfil?.rol === "admin" && perfil?.activo === true;
}

// Un socio solo edita/anula lo que él registró; el admin, todo.
export function puedeEditar(perfil, registro) {
  return esAdmin(perfil) || (perfil?.activo === true && registro?.socioId === perfil?.uid);
}
