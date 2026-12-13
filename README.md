# Medicar — Control financiero entre socios

PWA de control financiero para **3 socios que comparten los mismos datos**.
Es la misma app Medicar (ingresos, egresos, métricas, respaldo en Excel) con un
cambio "de la piel para adentro": los datos ya no viven en `users/{uid}` (uno por
persona) sino en `negocios/{negocioId}`, y la lista `miembros` de ese documento
dice quién puede entrar. Cada socio tiene su propio correo y contraseña, y cada
registro guarda quién lo capturó.

HTML + CSS + JS puro (sin build step), Firebase (Auth + Firestore), GitHub Pages.

Construida sobre [code-reset-boilerplate](https://github.com/Code-RESET/code-reset-boilerplate).

## 1. Crear el proyecto de Firebase

1. Ve a [console.firebase.google.com](https://console.firebase.google.com) → **Agregar proyecto**.
   Nómbralo, por ejemplo, `medicar-app`.
2. **Authentication** → pestaña **Sign-in method** → habilita **Correo electrónico/contraseña**.
3. **Authentication** → pestaña **Users** → **Agregar usuario** → crea **una cuenta
   por socio** (correo + contraseña). No hay pantalla de registro: el acceso se crea
   aquí, a mano. Copia el **UID** de cada socio (columna "UID de usuario").
4. **Firestore Database** → **Crear base de datos** → modo producción → elige la
   región más cercana (ej. `us-central` o `southamerica-east1`).
5. En **Reglas**, pega el contenido de [`firestore.rules`](firestore.rules) de este
   repo y publica. Sin esto, por defecto Firestore bloquea todo (correcto), pero
   necesitas las reglas explícitas para que los socios sí puedan leer/escribir.
   **Primero en un proyecto Firebase de prueba**, nunca directo en el del cliente.
5b. **Crear el negocio (una sola vez):** Firestore → **Iniciar colección** →
   ID de colección `negocios` → ID de documento, por ejemplo `medicar` → campos:
   - `nombre` (string): `Medicar`
   - `miembros` (array): los 3 UID del paso 3, cada uno como string
   - `nombres` (map): una entrada por socio, clave = UID, valor = nombre visible
     (ej. `Karen`). Es el nombre que aparece en cada registro y en el menú.

   Para **dar de baja** a un socio, quita su UID de `miembros`: pierde el acceso
   de inmediato y sus registros se quedan. Para **agregar** uno, crea su cuenta
   (paso 3) y agrega su UID. Desde la app nadie puede cambiar esta lista.
6. **Configuración del proyecto** (ícono de engrane) → pestaña **Tus apps** →
   **Agregar app → Web (`</>`)** → regístrala (no hace falta Firebase Hosting) →
   copia el objeto `firebaseConfig` que te muestra.

## 2. Pegar la configuración en el código

Abre [`js/firebase-config.js`](js/firebase-config.js) y reemplaza `FIREBASE_CONFIG`
con el objeto que copiaste:

```js
const FIREBASE_CONFIG = {
  apiKey: "...",
  authDomain: "...",
  projectId: "...",
  storageBucket: "...",
  messagingSenderId: "...",
  appId: "...",
};
```

No necesitas nada más: no hay variables de entorno ni build step. Este archivo se
sube tal cual al repo (la clave de Firebase Web es pública por diseño; lo que
protege los datos son las reglas de Firestore del paso anterior).

## 3. Probar en local

Como es HTML/JS puro con módulos ES6, solo necesitas servirlo (no puedes abrir
`index.html` con doble clic por las restricciones de `type="module"` en `file://`):

```bash
python3 -m http.server 8080
# o: npx serve .
```

Abre `http://localhost:8080`.

## 4. Publicar en GitHub Pages

1. Sube el repo a GitHub (o usa este mismo).
2. **Settings → Pages** → Source: **Deploy from a branch** → rama `main`,
   carpeta `/ (root)` → **Save**.
3. En unos minutos queda publicado en `https://<usuario>.github.io/<repo>/`.
4. En Firebase → **Authentication → Settings → Authorized domains**, agrega ese
   dominio de GitHub Pages (si no, el login fallará por CORS/dominio no
   autorizado).

Cada vez que actualices archivos base del shell (`index.html`, `css/*.css` que
afectan a todas las vistas, `js/app.js`, `js/router.js`), sube el número en
`CACHE_VERSION` dentro de [`service-worker.js`](service-worker.js) para que los
teléfonos que ya instalaron la PWA jalen la versión nueva.

## Estructura del proyecto

```
index.html          Landing + login + shell de la app (una sola página)
css/                 Sistema de diseño (tokens, base, componentes) + por vista
js/
  app.js             Arranque: decide pantalla, login, logout
  auth.js             Solo autenticación (se carga de forma dinámica)
  router.js           Router por hash, registro de módulos
  state.js             Estado compartido mínimo (mes activo, repo activo)
  firebase-config.js  Config de Firebase — EDITAR con las credenciales reales
  data/
    firestore-repo.js Acceso real a Firestore (negocios/{id}/ingresos|egresos) + buscar negocio del socio
  modules/
    dashboard.js       Métricas, comparativa mes a mes (Chart.js), desglose
    ingresos.js         Alta/edición/borrado/filtro de ingresos
    egresos.js           Alta/edición/borrado/filtro de egresos, Pagado/Pendiente
  utils/                Formato de moneda/fecha, iconos SVG, toasts, modal
manifest.json        PWA
service-worker.js    Cache del shell (subir CACHE_VERSION al tocar archivos base)
firestore.rules      Reglas de seguridad — pegar en Firebase Console
manual-de-usuario.html  Manual para el cliente (identidad Code-Reset)
```

## Cómo agregar un módulo nuevo

1. Copia `js/modules/dashboard.js` (o `ingresos.js` si el módulo nuevo es una
   lista con alta/edición/borrado) y renómbralo.
2. Escribe su `render(container, ctx)` — recibe el contenedor y
   `{ user, repo }`; puede devolver una función de limpieza.
3. Regístralo en el arreglo `MODULES` de `js/router.js`.
4. Si necesita su propio CSS, agrega el archivo en `css/` y enlázalo en
   `index.html`.

Aparece solo en el menú (sidebar de escritorio + tab bar de móvil) y en el
routing, sin tocar el resto de los módulos.

## Antes de entregar al cliente

- Probar en Chrome, Safari (iOS) y Samsung Internet — sobre todo el formulario
  de login y los modales de alta/edición, que son los flujos más sensibles a
  diferencias de navegador.
- Confirmar que "Agregar a pantalla de inicio" funciona en Android e iOS
  (ícono, nombre y que abra en modo standalone sin la barra del navegador).
- Correr las pruebas de reglas en el emulador (`cd tests && npm install && npm test`,
  29 pruebas) y además probar en el Simulador de Firebase: una cuenta que NO esté
  en `miembros` debe recibir "denegado" al leer o escribir.
- Revisar que `CACHE_VERSION` esté al día si se tocó algo del shell base.

## Probar con 3 socios en el emulador (sin tocar Firebase real)

1. `cd tests && npm install && npm run emulador` (déjalo corriendo).
2. En otra terminal: `bash tests/sembrar-emulador.sh` → crea `karen@`, `miguel@`,
   `carlos@demo.test` (contraseña `demo1234`), el negocio `medicar` y una cuenta
   `intruso@demo.test` que no es socio.
3. Sirve la carpeta (`python3 -m http.server 8080`) y abre
   `http://localhost:8080/?emulador=1` en modo celular de las herramientas de
   desarrollador (la app solo abre en celular).

## Quién pagó y comprobantes (v12)

- Cada egreso guarda `pagadoPor` (`"caja"` o el UID del socio que lo pagó de su bolsa)
  y `tieneComprobante`.
- La foto del ticket se comprime en el teléfono (≈100-500 KB, JPEG) y se guarda en
  `negocios/{id}/comprobantes/{egresoId}`, en el mismo batch que el egreso. No se usa
  Firebase Storage porque exige plan de pago (Blaze); así el proyecto sigue gratis.
- Inicio muestra "¿Quién puso dinero este mes?" y el Excel trae la hoja "Por socio".

## Menú y reportes (v13)

- Encabezado en celular: logo + botón de menú hamburguesa (☰). El menú trae las
  secciones, buscar actualización, tema y cerrar sesión.
- Pestaña **Reportes** (`js/modules/reportes.js`): Excel del mes (Resumen, Ingresos,
  Gastos, Por socio), Excel de gastos de un socio o de la caja, y respaldo completo.

## Aviso de errores silenciosos

`js/utils/errors.js` atrapa errores globales y fallas al guardar/leer, los muestra
en un aviso rojo y los guarda en `negocios/{id}/errores` (solo se pueden crear;
revisarlos en Firebase Console).
