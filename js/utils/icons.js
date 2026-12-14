// ============================================================
// utils/icons.js
// Iconografía mínima en SVG inline (sin librerías de iconos).
// Todos usan stroke="currentColor" para heredar el color del
// contenedor y funcionar igual en light/dark.
// ============================================================

const wrap = (paths, viewBox = "0 0 24 24") =>
  `<svg viewBox="${viewBox}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">${paths}</svg>`;

export const icons = {
  dashboard: wrap(`<path d="M4 13h6V4H4v9Z"/><path d="M14 20h6v-9h-6v9Z"/><path d="M4 20h6v-4H4v4Z"/><path d="M14 9h6V4h-6v5Z"/>`),
  income: wrap(`<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8.5 12.5 12 16l3.5-3.5"/>`),
  expense: wrap(`<circle cx="12" cy="12" r="9"/><path d="M12 16V8M8.5 11.5 12 8l3.5 3.5"/>`),
  logout: wrap(`<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>`),
  chevronRight: wrap(`<path d="m9 18 6-6-6-6"/>`),
  chevronLeft: wrap(`<path d="m15 18-6-6 6-6"/>`),
  plus: wrap(`<path d="M12 5v14M5 12h14"/>`),
  edit: wrap(`<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>`),
  trash: wrap(`<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>`),
  close: wrap(`<path d="M18 6 6 18M6 6l12 12"/>`),
  wallet: wrap(`<path d="M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v3"/><path d="M3 7v11a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-5a1 1 0 0 0-1-1h-4a2.5 2.5 0 0 1 0-5h4a1 1 0 0 0 1-1"/><circle cx="16.5" cy="13.5" r="0.6" fill="currentColor" stroke="none"/>`),
  clock: wrap(`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`),
  scale: wrap(`<path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7 3 12a2.5 2.5 0 0 0 5 0L6 7"/><path d="M19 7l-2 5a2.5 2.5 0 0 0 5 0l-2-5"/>`),
  layers: wrap(`<path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>`),
  shield: wrap(`<path d="M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/>`),
  smartphone: wrap(`<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>`),
  bolt: wrap(`<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/>`),
  x: wrap(`<path d="M18 6 6 18M6 6l12 12"/>`),
  check: wrap(`<path d="M20 6 9 17l-5-5"/>`),
  arrowRight: wrap(`<path d="M5 12h14M12 5l7 7-7 7"/>`),
  arrowLeft: wrap(`<path d="M19 12H5M12 19l-7-7 7-7"/>`),
  download: wrap(`<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>`),
  sun: wrap(`<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7"/>`),
  moon: wrap(`<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.6 6.6 0 0 0 10.5 10.5Z"/>`),
  copy: wrap(`<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>`),
  lock: wrap(`<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>`),
  history: wrap(`<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>`),
  bell: wrap(`<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>`),
  handshake: wrap(`<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/>`),
  menu: wrap(`<path d="M4 7h16M4 12h16M4 17h16"/>`),
  sheet: wrap(`<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>`),
  receipt: wrap(`<path d="M6 2h12v20l-3-2-3 2-3-2-3 2V2Z"/><path d="M9 7h6M9 11h6M9 15h4"/>`),
  camera: wrap(`<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.5"/>`),
  users: wrap(`<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>`),
  refresh: wrap(`<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>`),
  cloudOff: wrap(`<path d="M2 2l20 20"/><path d="M5.8 5.8A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.9-.4"/><path d="M21.5 14.5A4.5 4.5 0 0 0 17.5 10h-1.3A7 7 0 0 0 9.3 5.1"/>`),
};

export function icon(name) {
  return icons[name] || "";
}
