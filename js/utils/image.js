// ============================================================
// utils/image.js
// Comprime la foto del comprobante (ticket/factura) ANTES de subirla.
//
// Por qué: una foto de celular pesa 3-6 MB y un documento de
// Firestore aguanta máximo 1 MB. Reducida a 1280 px y en JPEG queda
// en ~100-250 KB: el texto del ticket se sigue leyendo bien.
//
// Por qué no Firebase Storage: desde 2024 Storage exige el plan de
// pago (Blaze). Guardar la foto comprimida en Firestore mantiene el
// proyecto en el plan gratuito.
// ============================================================

const MAX_LADO = 1280;          // px del lado más largo
const MAX_CHARS = 700_000;      // ~520 KB en base64; las reglas permiten hasta 900 000

function cargarImagen(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("No se pudo leer la imagen")); };
    img.src = url;
  });
}

/** Devuelve un dataURL JPEG comprimido, o lanza error si no cabe. */
export async function comprimirFoto(file) {
  const img = await cargarImagen(file);
  let lado = MAX_LADO;
  for (let intento = 0; intento < 4; intento++) {
    const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * escala);
    canvas.height = Math.round(img.naturalHeight * escala);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const calidad of [0.7, 0.55, 0.4]) {
      const dataUrl = canvas.toDataURL("image/jpeg", calidad);
      if (dataUrl.length <= MAX_CHARS) return dataUrl;
    }
    lado = Math.round(lado * 0.75); // aún muy grande: achicar y reintentar
  }
  throw new Error("La foto es demasiado grande incluso comprimida");
}
