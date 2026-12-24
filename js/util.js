// Utilidades comunes · Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import { SALT } from './config.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
export const soloDigitos = s => String(s ?? '').replace(/\D/g, '');
export const fmtDni = d => { d = soloDigitos(d); return d.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
export const limpiaNombre = s => String(s || '').replace(/\s+/g, ' ').trim();

export const hora = d => d ? d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
export const fecha = d => d ? d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
export const fechaHora = d => d ? fecha(d) + ' ' + hora(d) : '';

export const TIPOS = ['Incendio', 'Búsqueda', 'Rescate', 'Accidente', 'Evento masivo', 'Inundación', 'Otro'];

// Bases operativas de ETAC
export const BASES_ETAC = ['Punilla', 'Capilla del Monte', 'Norte', 'Sierras Chicas', 'Traslasierras', 'Río de los Sauces', 'Alta Gracia', 'Yacanto'];

// Roles · los "globales" ven y operan todas las bases
export const ROLES = {
  admin: 'Administrador', director: 'Director', subdirector: 'Sub Director',
  jefe_base: 'Jefe de Base', subjefe_base: 'Sub Jefe de Base', jefe_guardia: 'Jefe de Guardia',
};
export const ROLES_GLOBALES = ['admin', 'director', 'subdirector'];
export const rolNombre = r => ROLES[r === 'jefe' ? 'jefe_base' : r] || r || '';

// Guardias 24 x 48 · el turno va de 08:00 a 08:00 del día siguiente
export const GUARDIAS = ['A', 'B', 'C'];
export function diaTurno(d = new Date()) { const x = new Date(d.getTime() - 8 * 3600000); return new Date(x.getFullYear(), x.getMonth(), x.getDate()); }
export function isoDia(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
// ref = {fecha:'AAAA-MM-DD', guardia:'A'}: ese día, desde las 08:00, estaba de turno esa guardia
// Referencia de fábrica: 30/11/2026 (08 hs) entró la Guardia B. Se puede cambiar en Administración.
export const TURNO_REF_INICIAL = { fecha: '2026-11-30', guardia: 'B' };
export function guardiaDeTurno(ref, d = new Date()) {
  if (!ref?.fecha || !GUARDIAS.includes(ref.guardia)) ref = TURNO_REF_INICIAL;
  const [y, m, dd] = ref.fecha.split('-').map(Number);
  const dif = Math.round((diaTurno(d) - new Date(y, m - 1, dd)) / 86400000);
  return GUARDIAS[(((GUARDIAS.indexOf(ref.guardia) + dif) % 3) + 3) % 3];
}

// Reportes de campo
export const TIPOS_REPORTE = [
  { id: 'atencion', t: 'Atención de paciente', c: '#3b82f6' },
  { id: 'novedad', t: 'Novedad / situación', c: '#a855f7' },
  { id: 'recursos', t: 'Pedido de recursos', c: '#f59e0b' },
  { id: 'urgente', t: 'URGENTE', c: '#ff3b30' },
];
export const TRIAGE = [
  { id: 'rojo', t: 'Rojo', c: '#ef4444' }, { id: 'amarillo', t: 'Amarillo', c: '#eab308' },
  { id: 'verde', t: 'Verde', c: '#22c55e' }, { id: 'negro', t: 'Negro', c: '#52525b' },
];
// Frases rápidas por tipo de reporte: un toque y listo (se pueden marcar varias)
export const FRASES_REPORTE = {
  urgente: ['Necesito ayuda YA', 'Estoy herido', 'Compañero herido', 'Atrapados / rodeados por el fuego', 'Fuego fuera de control', 'Desorientado / perdido', 'Hay que evacuar', 'Accidente vehicular', 'Paciente grave'],
  atencion: ['Quemadura', 'Inhalación de humo', 'Golpe / traumatismo', 'Posible fractura', 'Golpe de calor / deshidratación', 'Corte / herida', 'Descompensación', 'Consciente', 'Inconsciente', 'Solicito traslado', 'Atendido en el lugar'],
  recursos: ['Agua / hidratación', 'Comida', 'Mochilas de agua', 'Herramientas', 'Combustible', 'Más personal', 'Ambulancia', 'Móvil / camioneta', 'Linternas / baterías'],
  novedad: ['Foco controlado', 'Foco reactivado', 'Cambio de viento', 'Camino cortado', 'Llegamos al punto', 'Zona despejada', 'Nos replegamos', 'Sin novedad'],
};
export const tipoRep = id => TIPOS_REPORTE.find(t => t.id === id) || TIPOS_REPORTE[1];
export const triageDe = id => TRIAGE.find(t => t.id === id);

// Aviso sonoro corto (reportes urgentes)
export function beep(veces = 2) {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < veces; i++) {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = 880;
      o.connect(g); g.connect(ac.destination); const t = ac.currentTime + i * .28;
      g.gain.setValueAtTime(.15, t); g.gain.exponentialRampToValueAtTime(.001, t + .22); o.start(t); o.stop(t + .23);
    }
  } catch {}
}

// ID interno de un efectivo a partir de su DNI (evita duplicados y permite buscar por DNI)
export async function personaId(dni) {
  const data = new TextEncoder().encode(SALT + '|' + soloDigitos(dni));
  const buf = await crypto.subtle.digest('SHA-256', data);
  return 'p' + [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

// Coincidencia de búsqueda: todas las palabras deben estar en el nombre
export function coincide(nombreBusq, q) {
  const t = norm(q).split(' ').filter(Boolean);
  if (!t.length) return false;
  return t.every(x => nombreBusq.includes(x));
}

export const PALETA = ['#E3241B', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#14b8a6', '#ec4899', '#94a3b8', '#eab308', '#06b6d4', '#f97316', '#84cc16'];
export function colorBase(bases, id) {
  const i = bases.findIndex(b => b.id === id);
  return i < 0 ? '#6b6b74' : PALETA[i % PALETA.length];
}
export function iniciales(n) {
  n = String(n || '').trim();
  if (n.includes(',')) { const [ap, no] = n.split(',').map(s => s.trim()); return ((no || '')[0] || '') + ((ap || '')[0] || '') || '?'; }
  const w = n.split(/\s+/); return ((w[0] || '')[0] || '?') + ((w[1] || '')[0] || '');
}
export function avatar(nombre, color) {
  return `<div class="av" style="background:${color}22;color:${color};border:1px solid ${color}55">${esc(iniciales(nombre).toUpperCase())}</div>`;
}

export const ic = {
  fire: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="#ff3b30"><path d="M12 2s5 4.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 1-3.5S9 11 10.5 11C10.5 7 12 2 12 2z"/></svg>`,
  search: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="#9a9aa3" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  check: (c = '#fff', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
  users: (s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 14.6c2.5.2 4.3 1.9 5 5"/></svg>`,
  share: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/></svg>`,
  dl: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/></svg>`,
  up: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 20V9m-5 5 5-5 5 5M5 4h14"/></svg>`,
  qr: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM18 18h3v3h-3z"/></svg>`,
  print: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 9V3h10v6M7 17H4v-7h16v7h-3"/><rect x="7" y="14" width="10" height="7"/></svg>`,
  plus: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
  x: (s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>`,
  trash: (s = 17) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>`,
  edit: (s = 17) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>`,
  copy: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>`,
  back: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg>`,
  full: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>`,
  clock: (s = 15) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  msg: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>`,
  pin: (s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>`,
  wifi: (s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1" fill="currentColor"/></svg>`,
};

export function credit() {
  return `<div class="credit"><span>Desarrollado por</span><img src="assets/jmm.png" alt="JMM"><b>JMM Gestiones y Tecnologías</b><span>· Maldonado Jorge Matias</span></div>`;
}

export function toast(msg, tipo = 'ok', ms = 4200) {
  let c = document.getElementById('toasts');
  if (!c) { c = document.createElement('div'); c.id = 'toasts'; document.body.appendChild(c); }
  const t = document.createElement('div');
  t.className = 'toast ' + (tipo === 'ok' ? '' : tipo);
  const icon = tipo === 'ok' ? ic.check('#22c55e', 22) : tipo === 'err' ? ic.x(22) : '';
  t.innerHTML = icon + `<div>${msg}</div>`;
  c.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 320); }, ms);
}

// Modal simple. Devuelve {el, close}
export function modal(html, { wide = false, onClose } = {}) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal card ${wide ? 'wide' : ''}"><button class="iconbtn x" data-x>${ic.x()}</button>${html}</div>`;
  document.body.appendChild(bg);
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  bg.addEventListener('mousedown', e => { if (e.target === bg) close(); });
  bg.querySelector('[data-x]').onclick = close;
  return { el: bg.querySelector('.modal'), close };
}

export function confirmar(texto, { ok = 'Confirmar', peligro = false } = {}) {
  return new Promise(res => {
    const m = modal(`<h2>${texto}</h2><div class="row mt24" style="justify-content:flex-end"><button class="btn ghost" data-no>Cancelar</button><button class="btn ${peligro ? 'red' : 'green'}" data-ok>${ok}</button></div>`, { onClose: () => res(false) });
    m.el.querySelector('[data-no]').onclick = () => m.close();
    m.el.querySelector('[data-ok]').onclick = () => { res(true); m.close(); };
  });
}

// Carga un script externo una sola vez (QR, Excel)
const cargados = {};
export function cargarScript(src) {
  if (!cargados[src]) cargados[src] = new Promise((ok, err) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete cargados[src]; err(new Error('No se pudo cargar ' + src)); };
    document.head.appendChild(s);
  });
  return cargados[src];
}
export const LIB_XLSX = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';

// QR generado en el propio navegador (funciona sin internet)
export async function dibujarQR(el, texto, size = 512) {
  const { canvasQR } = await import('./qr.js');
  el.innerHTML = '';
  el.appendChild(canvasQR(texto, size, 0));
}

export function linkRegistro(eid) {
  const base = location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
  return base + 'registro.html?e=' + encodeURIComponent(eid);
}

export function errorMsg(e) {
  const c = e?.code || '';
  if (c.includes('permission-denied')) return 'No tenés permiso para esta acción.';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found') || c.includes('invalid-login')) return 'Email o contraseña incorrectos.';
  if (c.includes('email-already-in-use')) return 'Ese email ya tiene un usuario.';
  if (c.includes('weak-password')) return 'La contraseña debe tener al menos 6 caracteres.';
  if (c.includes('invalid-email')) return 'El email no es válido.';
  if (c.includes('too-many-requests')) return 'Demasiados intentos. Esperá unos minutos.';
  if (c.includes('unavailable') || c.includes('network')) return 'Sin conexión. Revisá la señal.';
  return e?.message || 'Ocurrió un error.';
}

/* ---------- WhatsApp ---------- */
// Normaliza un celular argentino a formato internacional para wa.me (549 + área + número)
export function normalizarWA(n) {
  let d = soloDigitos(n);
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('54')) { d = d.slice(2); if (d.startsWith('9')) d = d.slice(1); }
  if (d.startsWith('0')) d = d.slice(1);
  // quitar el "15" después del código de área (2 a 4 dígitos)
  if (d.length === 12) for (const a of [2, 3, 4]) if (d.slice(a, a + 2) === '15') { d = d.slice(0, a) + d.slice(a + 2); break; }
  return d.length === 10 ? '549' + d : '';
}
export const fmtWA = n => { const d = normalizarWA(n); return d ? `+54 9 ${d.slice(3, 7)} ${d.slice(7)}` : ''; };
export const waLink = (numero, texto) => `https://wa.me/${normalizarWA(numero)}?text=${encodeURIComponent(texto)}`;

/* ---------- App instalable ---------- */
let promptInstalar = null;
const avisosInstalar = new Set();
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptInstalar = e; avisosInstalar.forEach(f => f()); });
window.addEventListener('appinstalled', () => { promptInstalar = null; avisosInstalar.forEach(f => f()); toast('App instalada en el celular'); });
export const esStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export const puedeInstalar = () => !esStandalone() && (!!promptInstalar || esIOS());
export function alCambiarInstalable(fn) { avisosInstalar.add(fn); }
export async function instalarApp() {
  if (promptInstalar) { promptInstalar.prompt(); await promptInstalar.userChoice.catch(() => {}); promptInstalar = null; avisosInstalar.forEach(f => f()); return; }
  if (esIOS()) modal(`<h2>Instalar en iPhone</h2><div class="mt16" style="line-height:1.7">1. Tocá el botón <b>Compartir</b> de Safari (el cuadrado con la flecha).<br>2. Elegí <b>“Agregar a inicio”</b>.<br>3. Tocá <b>Agregar</b>. Queda el ícono de ETAC en la pantalla.</div>`);
}
export function registrarSW() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
}

/* ---------- Sectores y tareas ---------- */
export const SECTORES_NUM = [1, 2, 3, 4, 5, 6];
export const SUBSECTORES = ['A', 'B', 'C'];
export const PARTES_INCENDIO = ['Cabeza', 'Cola', 'Flanco izquierdo', 'Flanco derecho', 'Flanco izquierdo/cola', 'Flanco derecho/cola'];
export const CARDINALES = ['N', 'S', 'E', 'O', 'NE', 'NO', 'SE', 'SO'];
export const TAREAS = ['Línea de ataque', 'Liquidación', 'Guardia de cenizas', 'Vigilancia', 'Sanidad', 'Logística', 'Abastecimiento de agua', 'Comunicaciones', 'Chofer', 'Reserva'];
// det = {s, sub, parte, card, propio} → "Sector 2B · Flanco izquierdo · NO"
export function etiquetaSector(det = {}) {
  const p = [];
  if (det.s) p.push('Sector ' + det.s + (det.sub || ''));
  if (det.propio) p.push(det.propio);
  if (det.parte) p.push(det.parte);
  if (det.card) p.push(det.card);
  return p.join(' · ');
}
// color estable por texto (para chips y mapa)
export function colorTexto(t) {
  let h = 0; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETA[h % PALETA.length];
}

/* ---------- Despliegues (en representación de ETAC, varios días) ---------- */
export const BASE_ETAC = { id: 'etac', nombre: 'ETAC · Dirección' };
const diaMs = iso => { const [y, m, d] = String(iso).split('-').map(Number); return Date.UTC(y, m - 1, d); };
// Días contados desde que sale de la base hasta que regresa (ambos días incluidos)
export const diasEntre = (salida, regreso) => salida && regreso ? Math.max(1, Math.round((diaMs(regreso) - diaMs(salida)) / 86400000) + 1) : 0;
export const fmtDia = iso => iso ? iso.split('-').reverse().join('/') : '';
// Períodos de un efectivo: los guardados o, si no hay, desde el día en que se registró
export function periodosDe(reg, estadia) {
  const e = estadia?.[reg.id];
  if (e?.periodos?.length) return e.periodos;
  return [{ salida: reg.hora ? isoDia(reg.hora) : null, regreso: null }];
}
// ¿Sigue en el despliegue? (su último período no tiene regreso)
export const enDespliegue = (reg, estadia) => { const p = periodosDe(reg, estadia); return !p[p.length - 1].regreso; };
// Días de un efectivo; los períodos abiertos cuentan hasta "hasta" (hoy o el cierre)
export const diasDe = (reg, estadia, hasta) => periodosDe(reg, estadia).reduce((s, p) => s + diasEntre(p.salida, p.regreso || isoDia(hasta || new Date())), 0);
// Relevo al que pertenece: 1 + recambios hechos antes de que se registrara
export const relevoDe = (reg, ev) => 1 + (ev?.recambios || []).filter(r => reg.hora && r.hora <= reg.hora.getTime()).length;

/* ---------- Personal de otras instituciones ---------- */
export const INSTITUCIONES = ['Bomberos Voluntarios', 'PPMF', 'Defensa Civil', 'Policía', 'Salud'];
export const BASE_EXT = { id: 'ext', nombre: 'Otras instituciones' };
// Texto corto: "Bomberos Voluntarios · BBVV Bialet Massé"
export const etiquetaInst = r => [r?.institucion, r?.dependencia].filter(Boolean).join(' · ');

/* ---------- Punto de trabajo en el mapa ---------- */
// Acepta "-31.41, -64.18", "-31.41 -64.18" o un link de Google Maps (@lat,lng · q=lat,lng · ll=lat,lng)
export function leerCoordenadas(t) {
  const s = String(t || '').trim(); if (!s) return null;
  const m = s.match(/(?:@|[?&](?:q|ll|query|destination)=)(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/) || s.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 } : null;
}
export const linkComoLlegar = p => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
export const linkMapa = p => `https://www.google.com/maps?q=${p.lat},${p.lng}`;
export const fmtCoord = p => `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;

/* ---------- Móviles corregidos por la Mesa durante el operativo ---------- */
// movEst[mid] puede traer { nombre, baseId, tipo, dotacion:[pid], chofer, orden }.
// Devuelve los registros con el móvil y el chofer que valen (lo que cargó el efectivo queda guardado igual).
export function aplicarMoviles(regs, movEst = {}) {
  const asig = {}; const choferDe = {};
  Object.entries(movEst).filter(([, m]) => Array.isArray(m?.dotacion)).sort((a, b) => (a[1].orden || 0) - (b[1].orden || 0))
    .forEach(([mid, m]) => { m.dotacion.forEach(pid => { asig[pid] = mid; }); });
  Object.entries(movEst).forEach(([mid, m]) => { if (m && 'chofer' in m) choferDe[mid] = m.chofer || ''; });
  return regs.map(r => {
    const mid = asig[r.id];
    // La Mesa lo dejó sin móvil (por ejemplo, en un recambio de dotación)
    if (mid === '-') return { ...r, movilId: '', movilNombre: '', movilTipo: '', chofer: false };
    if (mid) { const m = movEst[mid]; return { ...r, movilId: mid, movilNombre: m.nombre || r.movilNombre || 'Móvil', movilTipo: m.tipo || r.movilTipo || '', chofer: (choferDe[mid] || '') === r.id, movilMesa: true }; }
    if (r.movilId && r.movilId in choferDe) return { ...r, chofer: choferDe[r.movilId] === r.id };
    return r;
  });
}

/* ---------- Operativos por turnos: ingreso y salida de cada efectivo ---------- */
// estadia[pid].turnos = [{desde: ms, hasta: ms|null}] (lo carga la Mesa)
// estadia[pid].ingresos = [ms] (reingresos que hizo el efectivo con el QR)
export function turnosDe(reg, estadia) {
  const e = estadia?.[reg.id] || {};
  const t = (e.turnos?.length ? e.turnos : [{ desde: +reg.hora || Date.now(), hasta: null }]).map(x => ({ ...x }));
  for (const h of (e.ingresos || []).slice().sort((a, b) => a - b)) {
    const u = t[t.length - 1];
    if (u.hasta && h > u.hasta) t.push({ desde: h, hasta: null });
    else if (!u.hasta && h - u.desde >= REINGRESO_MIN) { u.hasta = u.desde; u.falta = true; t.push({ desde: h, hasta: null }); }
  }
  return t;
}
// Volver otro día sin que le hayan dado salida: se permite pasadas 8 horas del último ingreso
export const REINGRESO_MIN = 8 * 3600000;
export const faltaSalida = (reg, estadia) => turnosDe(reg, estadia).some(x => x.falta);
// ¿Puede registrar un nuevo ingreso? (tiene salida, o ingresó hace más de 8 h)
export function puedeReingresar(reg, estadia, ahora = Date.now()) { const u = turnosDe(reg, estadia).at(-1); return !!u.hasta || ahora - u.desde >= REINGRESO_MIN; }
// Hora sugerida de salida de un turno: las 06:00 siguientes al ingreso (sin pasar el tope)
export function salidaSugerida(desde, tope = Date.now()) { const d = new Date(desde); d.setHours(6, 0, 0, 0); if (+d <= desde) d.setDate(d.getDate() + 1); return Math.min(+d, tope - 60000); }
export const presente = (reg, estadia) => { const t = turnosDe(reg, estadia); return !t[t.length - 1].hasta; };
export const horasDe = (reg, estadia, fin) => turnosDe(reg, estadia).reduce((s, x) => s + Math.max(0, (x.hasta || fin) - x.desde) / 3600000, 0);
export const conSalidas = estadia => Object.values(estadia || {}).some(e => e?.turnos?.some(x => x.hasta) || e?.ingresos?.length);
// Junta lo que guardó la Mesa con los reingresos de los efectivos
export function conIngresos(estadia, ingresos) {
  const out = {}; Object.entries(estadia || {}).forEach(([k, v]) => out[k] = { ...v });
  Object.entries(ingresos || {}).forEach(([k, v]) => { out[k] = { ...(out[k] || {}), ingresos: v }; });
  return out;
}
export const fmtHoras = h => String(Math.round(h * 10) / 10).replace('.', ',');

/* ---------- Tramos de cada móvil (recambio de dotación en el lugar) ----------
   movEst[mid].tramos = [{ ini, fin, dot: [pid], chofer, kmIni, kmFin }]
   El primer tramo (la ida) se arma con la dotación que tenía el móvil antes del primer cambio. */
export const dotacionDe = (regsRaw, movEst, mid) => aplicarMoviles(regsRaw, movEst).filter(r => r.movilId === mid);
export function tramosDe(mid, movEst, regsRaw) {
  const t = (movEst?.[mid]?.tramos || []).map(x => ({ ...x }));
  if (t.length) return t;
  const d = dotacionDe(regsRaw, movEst, mid); if (!d.length) return [];
  return [{ ini: Math.min(...d.map(r => +r.hora || Date.now())), fin: null, dot: d.map(r => r.id), chofer: d.find(r => r.chofer)?.id || '', implicito: true }];
}
// Cierra el tramo abierto y abre otro con la dotación nueva (si queda alguien)
export function nuevoTramo(tramos, hora, dotNueva, choferNuevo, km) {
  const t = tramos.map(x => ({ ...x })); const ult = t.at(-1);
  if (ult && !ult.fin) { ult.fin = hora; if (km) ult.kmFin = km; delete ult.implicito; }
  if (dotNueva.length) t.push({ ini: hora, fin: null, dot: dotNueva, chofer: choferNuevo || '', ...(km ? { kmIni: km } : {}) });
  return t;
}
