// ============================================================
// config.js — interruptores de funciones de la app
//
// MOSTRAR_INGRESOS: en v16 la clínica solo usará la app para GASTOS.
// El módulo de ingresos, sus reglas y sus datos siguen intactos; solo
// se ocultan del menú, de Inicio, de Reportes y del Excel del mes.
// Para volver a activarlo basta con cambiar este valor a `true`.
// ============================================================

export const MOSTRAR_INGRESOS = false;

// Cuántos días antes del vencimiento se avisa de un gasto pendiente.
export const DIAS_AVISO_VENCIMIENTO = 5;
