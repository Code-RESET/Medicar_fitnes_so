# Control de gastos por socio (consultorio de Efrén)

PWA en HTML/JS puro (ES6 modules), sin build, con Firebase Auth + Firestore, publicada en GitHub Pages. Desarrollada por Code-Reset.

**Versión actual: 0.2.0** (ver `js/version.js`).

## Qué hace hoy (v0.2.0)

| Sección | Qué incluye |
|---|---|
| **Inicio** | Gasto del mes y variación contra el mes anterior, pagado vs pendiente, gasto por socio (con su color), últimos 6 meses, top categorías. El admin ve un aviso si hubo errores en los últimos 7 días. |
| **Gastos** | Alta rápida (monto, concepto, categoría, fecha), artículos comprados opcionales, proveedor (se puede dar de alta al capturar), forma de pago, estado, vencimiento, notas. Filtros por mes, socio, categoría, proveedor y estado. Editar y anular (nunca borrar). |
| **Mis gastos** | Resumen de un socio: mes y acumulado del año, pagado/pendiente, en qué gasta, qué compra más, a quién le compra, pendientes por pagar. |
| **Catálogos** (solo admin) | Categorías (botón para cargar las 10 sugeridas) y proveedores. Se desactivan, no se borran. |

### Pendiente por respuestas de Efrén (dudas 1 a 4 de los requerimientos)

- **Logo y paleta** (dudas 1 y 2): se usa la identidad Code-Reset del boilerplate. Al tener el logo/capturas de la v1 se cambian `assets/` y las variables de `:root` en `css/styles.css`.
- **Saldos entre socios** (duda 3): el gasto ya guarda `pagadoPor` ("caja_comun" o "socio"), así que cuando se defina el módulo se pueden calcular saldos con lo ya capturado. Las colecciones `liquidaciones` e `ingresos` siguen cerradas en las reglas.
- **% de participación** (duda 4): el campo `participacionPct` existe en `socios` pero es opcional; la comparativa gasto vs participación no se construyó.

## Estructura

```
index.html            shell + login
firestore.rules       reglas de seguridad (probadas en emulador)
firebase.json         config de emuladores (solo para pruebas)
js/version.js         número de versión visible
js/firebase-config.js config de Firebase + modo emulador en localhost
js/auth.js            login/logout; exige documento en /socios con activo == true
js/router.js          router por hash; registro de módulos (MODULES)
js/utils/             errores (aviso de errores silenciosos), dinero, fechas, html, agrupar
js/data/              acceso a Firestore: socios, catalogos, gastos
js/modules/           vistas: dashboard, gastos, mis-gastos, catalogos
tests/                pruebas de reglas (npm solo aquí; la app no lo necesita)
```

## Modelo de datos

- `socios/{uid}`: `nombre`, `rol` ("admin" | "socio"), `activo`, `color` (opcional), `participacionPct` (opcional).
- `gastos/{id}`: `socioId`, `concepto`, `categoriaId`, `proveedorId?`, `montoCentavos` (entero), `fechaGasto` ("AAAA-MM-DD"), `fechaVencimiento?`, `formaPago`, `pagadoPor`, `estado`, `notas`, `anulado`, `motivoAnulacion?`, `itemsCount`, `createdBy`, `updatedBy`, `createdAt`, `updatedAt`.
- `gastos/{id}/items/{id}`: `descripcion`, `cantidad`, `precioUnitarioCentavos`, `subtotalCentavos`.
- `categorias`, `proveedores`: `nombre`, `activo`.
- `bitacora`: `accion` (crear/editar/anular), `coleccion`, `docId`, `socioId`, `fecha`, `antes`, `despues`.
- `errores`: `uid`, `mensaje`, `origen`, `stack`, `url`, `userAgent`, `appVersion`, `fecha`.

## Reglas de seguridad (resumen)

- Todo cerrado por defecto. Solo usa la app quien tiene `/socios/{uid}` con `activo: true`.
- Todos los socios ven todos los gastos (transparencia, propuesta pendiente de confirmar en la duda 5).
- Un socio crea gastos solo a su nombre, edita/anula solo los suyos y no puede reasignarlos ni des-anularlos. El admin puede todo, menos borrar.
- Montos solo como centavos enteros > 0; campos desconocidos se rechazan.
- Bitácora y errores: solo se agregan; solo el admin los lee.

## Probar en local (sin tocar ningún proyecto real)

Requiere Node 20+ y Java 21+ (solo para el emulador).

```bash
cd tests
npm install
npm test            # corre las 48 pruebas de reglas en el emulador
npm run emulador    # deja corriendo Auth + Firestore locales
```

En otra terminal, desde la raíz: `python3 -m http.server 8080` y abre `http://localhost:8080/?emulador=1`. Para tener usuarios de prueba corre `bash tests/sembrar-emulador.sh` (crea `admin@demo.test` y `socio@demo.test`, contraseña `demo1234`). El modo emulador solo se activa en `localhost` con `?emulador=1`.

## Desplegar (primero proyecto de PRUEBA, luego el del cliente)

1. Crea un proyecto Firebase de prueba (ej. `medicar-pruebas`). Activa Auth (correo/contraseña) y Firestore.
2. Pon su config en `DEFAULT_FB_CONFIG` de `js/firebase-config.js`.
3. Publica reglas: pégalas en Consola → Firestore → Reglas, o desde `tests/`: `npx firebase deploy --config ../firebase.json --only firestore:rules --project <id-de-prueba>`.
4. **Cierra el registro público:** en Auth → Settings → User actions, desactiva "Enable create (sign-up)" (si tu proyecto no muestra esa opción, las reglas igual impiden que un desconocido lea datos o llene `errores`). Agrega el dominio de GitHub Pages (`code-reset.github.io`) en Auth → Settings → Authorized domains.
5. Crea los usuarios en Auth y, **desde la consola**, el documento `socios/{uid}` del primer admin (`nombre`, `rol: "admin"`, `activo: true`). Las reglas no permiten que nadie se dé de alta solo.
6. Recorre el checklist del PR en el proyecto de prueba. Solo entonces repite los pasos 1 a 5 en el proyecto del cliente.
7. GitHub Pages: Settings → Pages → rama `main`, carpeta `/root`.
8. Cada vez que cambies archivos, sube `APP_VERSION` en `js/version.js` y `CACHE_VERSION` en `service-worker.js`.

## Cómo agregar un módulo nuevo

1. Crea `js/modules/<nombre>.js` con `export async function render<Nombre>(container, sesion)`; `sesion` trae `{ user, perfil }`.
2. Regístralo en `MODULES` de `js/router.js` (con `soloAdmin: true` si aplica; esto es solo visual, la protección real va en `firestore.rules`).
3. Agrégalo a `CORE_ASSETS` del service worker y sube `CACHE_VERSION`.

## Historial

- **0.2.3**: bitácora obligatoria y verificada en cada cambio de gasto (campo `version` + id `<gasto>_<version>`, edición por transacción); artículos solo al crear el gasto; fechas, categorías y proveedores validados en reglas; montos con coma ambigua ("12,50") rechazados; Salir limpia el formulario y avisa si hay cambios sin guardar; app abre sin red (service worker solo cachea el propio sitio y salta la caché HTTP); validación de mes en Firefox/Safari; reportes de no-socios limitados a uno; manifest con nombre propio (48 pruebas).
- **0.2.2**: la bitácora solo acepta entradas que acompañan un cambio real al gasto en el mismo batch (no se pueden inventar); un gasto Pagado ya no guarda fecha de vencimiento (+2 pruebas).
- **0.2.1**: sin red ya no hay fallas silenciosas (lecturas desde servidor con tiempo límite, aviso al guardar sin conexión, bloqueo de cerrar con cambios pendientes), cola de reportes de error, doble clic en Catálogos/Anular, editar gasto de socio inactivo ya no lo reasigna, reglas más estrictas (+5 pruebas), mejoras táctiles en móvil.
- **0.2.0**: reglas de Firestore + pruebas, aviso de errores silenciosos, módulos Gastos, Mis gastos, Inicio y Catálogos, bitácora, modo emulador.
- **0.1.0**: boilerplate Code-Reset.
