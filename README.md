# Medicar Socios — Control de gastos por socio

PWA para los 3 socios del consultorio Medicar: quién gastó, en qué, a quién le
compró, qué falta por pagar y cuánto se deben entre sí.

HTML + CSS + JS puro (módulos ES6, sin build step), Firebase (Auth + Firestore),
publicada en GitHub Pages. Construida sobre `code-reset-boilerplate` y con el
sistema de diseño de la app v1 de Efrén (`Efren-Lpz-ingresos-egresos`).

**Versión actual: 0.1.0 (fase 1 — shell, login, permisos, aviso de errores).**

---

## 1. Firebase: primero el proyecto de PRUEBA

Nunca configurar ni probar reglas directo en el proyecto del cliente.

1. [console.firebase.google.com](https://console.firebase.google.com) → **Agregar proyecto** →
   `medicar-socios-test`. (Después, uno igual para producción: `medicar-socios`.)
   **No** usar `medicarappv1` (es la app v1 mono-usuario).
2. **Authentication → Sign-in method** → habilita **Correo electrónico/contraseña**.
3. **Authentication → Users → Agregar usuario**: crea la cuenta de cada socio
   (no hay pantalla de registro). Copia el **UID** de cada uno.
4. **Firestore Database → Crear base de datos** → modo producción → región cercana.
5. **Firestore → Reglas** → pega [`firestore.rules`](firestore.rules) → **Publicar**.
6. **Firestore → Datos** → crea la colección `socios`. Un documento por socio,
   con **ID del documento = UID del paso 3**:

   | Campo | Tipo | Ejemplo |
   |---|---|---|
   | `nombre` | string | `Efrén López` |
   | `correo` | string | `efren@...` |
   | `rol` | string | `admin` (solo uno) o `socio` |
   | `participacionPct` | number | `34` |
   | `activo` | boolean | `true` |
   | `color` | string (opcional) | `#0a84ff` |

   Sin este documento, la persona puede iniciar sesión pero ve **"Sin acceso"**.
7. **Configuración del proyecto → Tus apps → Web (`</>`)** → copia `firebaseConfig`
   y pégalo en [`js/firebase-config.js`](js/firebase-config.js).

## 2. Probar las reglas en el Simulador (Firestore → Reglas → Simulador)

| Prueba | Usuario simulado | Esperado |
|---|---|---|
| `get /socios/{uidX}` | UID de un socio activo | ✅ Permitido |
| `get /socios/{uidX}` | UID sin documento en `socios` | ❌ Denegado |
| `get /socios/{uidX}` | Sin autenticar | ❌ Denegado |
| `update /socios/{uidX}` | UID del admin | ❌ Denegado (fase 1: solo consola) |
| `get /errores/{id}` | UID de socio (no admin) | ❌ Denegado |
| `get /errores/{id}` | UID del admin | ✅ Permitido |
| `delete /errores/{id}` | UID del admin | ❌ Denegado |

## 3. Probar en local

```bash
python3 -m http.server 8080
```
Abre `http://localhost:8080` (no funciona con doble clic por `type="module"`).

## 4. Publicar en GitHub Pages

1. **Settings → Pages** → Deploy from a branch → `main` / `(root)` → Save.
2. Firebase → **Authentication → Settings → Authorized domains** → agrega
   `code-reset.github.io`.
3. Cada vez que cambies un archivo del shell, sube **juntos**
   `CACHE_VERSION` en `service-worker.js` y `APP_VERSION` en `js/utils/version.js`.

## Estructura

```
index.html                Landing + login + "Sin acceso" + shell
css/                      tokens/base/components/... (de la v1) + socios.css (nuevo)
js/
  app.js                  Arranque: pantallas, login, logout, inactividad, badge de errores
  auth.js                 Solo autenticación
  router.js               Router por hash; registro MODULES (tab, adminOnly)
  state.js                Estado compartido (usuario, perfil, mes activo)
  firebase-config.js      Config de Firebase — EDITAR
  core/
    errores.js            Aviso de errores silenciosos → colección `errores`
    sesion.js             Cierre de sesión tras 15 min sin actividad
    permisos.js           esAdmin()/puedeEditar() — SOLO interfaz; la seguridad es firestore.rules
  data/perfil.js          Lee socios/{uid}; sin perfil activo no se entra
  modules/                Un archivo por módulo (11 + "Más")
  utils/                  format (centavos), icons, modal, toast, theme, html (escape), socio-ui
firestore.rules           Reglas (fase 1: socios + errores)
```

## Cómo agregar un módulo

1. Copia `js/modules/dashboard.js` y renómbralo.
2. Escribe su `render(container, ctx)` (`ctx = { user, perfil, modules }`).
   Puede devolver una función de limpieza.
3. Regístralo en `MODULES` de `js/router.js` y agrégalo a `CORE_ASSETS` del service worker.

## Reglas del proyecto

- Montos en **centavos** (enteros). Usa `pesosACentavos()` / `formatCentavos()`.
- **Nada se borra**: se marca `anulado: true`.
- Todo texto de Firestore se inserta con `escapeHTML()`.
- No se guardan datos de pacientes (LFPDPPP).
