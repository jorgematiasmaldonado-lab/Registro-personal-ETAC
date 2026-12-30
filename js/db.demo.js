// MODO DEMO · misma interfaz que db.firebase.js, con datos FICTICIOS guardados en este navegador.
// Sirve para mostrar la app sin configurar Firebase. Ningún dato real del personal va acá.
import { norm, personaId, soloDigitos, BASES_ETAC, GUARDIAS, isoDia, diaTurno , conIngresos } from './util.js';

export const demo = true;
const KEY = 'etac_demo_v6', SES = 'etac_demo_sesion', ANON = 'etac_demo_anon';
let S = null;
const subs = new Set();

const AP = ['GONZÁLEZ', 'RODRÍGUEZ', 'FERNÁNDEZ', 'LÓPEZ', 'MARTÍNEZ', 'SOSA', 'ROMERO', 'DÍAZ', 'ÁLVAREZ', 'TORRES', 'RUIZ', 'RAMÍREZ', 'FLORES', 'ACOSTA', 'BENÍTEZ', 'MEDINA', 'HERRERA', 'SUÁREZ', 'AGUIRRE', 'GIMÉNEZ', 'MOLINA', 'CASTRO', 'ORTIZ', 'SILVA', 'LUNA', 'JUÁREZ', 'CABRERA', 'RÍOS', 'FERREYRA', 'GODOY', 'MORALES', 'DOMÍNGUEZ', 'MORENO', 'PERALTA', 'VEGA', 'CARRIZO', 'QUIROGA', 'LEDESMA', 'PONCE', 'VERA', 'PÉREZ', 'GÓMEZ'];
const NO = ['JUAN', 'MARÍA', 'LUCAS', 'CARLA', 'DIEGO', 'ROMINA', 'PABLO', 'GABRIELA', 'MARTÍN', 'NATALIA', 'SERGIO', 'LAURA', 'FEDERICO', 'VALERIA', 'GUSTAVO', 'SILVINA', 'HERNÁN', 'PAOLA', 'RAMIRO', 'CECILIA', 'MATÍAS', 'ANDREA', 'LEANDRO', 'FLORENCIA'];

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];
// Identificadores con el generador seguro del navegador (no Math.random)
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 10);

async function sembrar() {
  const s = { config: {}, moviles: {}, movilEstado: {}, bitacora: {}, bases: [], usuarios: [], previstos: [], padron: {}, padronDni: {}, eventos: {}, registros: {}, reportes: {} };
  BASES_ETAC.forEach((n, i) => s.bases.push({ id: 'b' + (i + 1), nombre: n }));
  const u = (id, email, nombre, rol, baseId = null, guardia = null) => s.usuarios.push({ id, email, pass: 'demo', nombre, rol, baseId, guardia, activo: true });
  u('u0', 'admin@demo.com', 'Administrador del sistema', 'admin');
  u('u1', 'director@demo.com', 'Director ETAC (demo)', 'director');
  u('u2', 'jefe@demo.com', 'Jefe Base Punilla (demo)', 'jefe_base', 'b1');
  u('u3', 'guardia@demo.com', 'Jefe Guardia A (demo)', 'jefe_guardia', 'b1', 'A');
  const vistos = new Set();
  const cant = [36, 18, 14, 14, 12, 10, 8, 8];
  const cargos = ['OPERATIVO', 'OPERATIVO', 'OPERATIVO', 'OPERATIVO', 'OPERATIVO', 'ADMINISTRATIVO', 'CHOFER'];
  for (let bi = 0; bi < 8; bi++) for (let k = 0; k < cant[bi]; k++) {
    let nombre; do { nombre = pick(AP) + ' ' + pick(NO); } while (vistos.has(nombre)); vistos.add(nombre);
    const dni = String(20000000 + Math.floor(rnd() * 22000000));
    const id = await personaId(dni);
    const guardia = GUARDIAS[k % 3];
    s.padron[id] = { nombre, nombreBusq: norm(nombre), baseId: s.bases[bi].id, guardia, cargo: k < 3 ? 'JEFE DE GUARDIA' : pick(cargos), dniFin: dni.slice(-3), activo: true };
    s.padronDni[id] = dni;
    // datos de salud ficticios (a algunos les falta, para probar el aviso)
    if (rnd() < .8) (s.padronSalud = s.padronSalud || {})[id] = { gs: pick(['0+', '0+', 'A+', 'A+', 'B+', '0-', 'AB+', 'A-']), alergias: rnd() < .12 ? pick(['Penicilina', 'Amoxicilina - Penicilina', 'Picadura de abeja']) : 'NO', baseId: s.bases[bi].id };
  }
  // persona fija para probar: PÉREZ JUAN CARLOS · DNI 30418456
  const idj = await personaId('30418456');
  s.padron[idj] = { nombre: 'PÉREZ JUAN CARLOS', nombreBusq: norm('PÉREZ JUAN CARLOS'), baseId: 'b1', guardia: 'A', cargo: 'OPERATIVO', dniFin: '456', activo: true };
  s.padronDni[idj] = '30418456';
  const ahora = Date.now();
  // móviles ficticios: 3 a 5 por base
  s.bases.forEach((b, bi) => { for (let k = 0; k < 3 + (bi % 3); k++) { const id = 'm' + bi + k; s.moviles[id] = { nombre: 'Móvil ' + (100 * (bi + 1) + 10 + k), baseId: b.id, tipo: k % 2 ? 'Kit' : 'Simple', patente: '', estado: k === 2 ? 'fuera_servicio' : 'en_servicio' }; } });
  const movilesDe = bid => Object.entries(s.moviles).filter(([, m]) => m.baseId === bid && m.estado === 'en_servicio');
  s.eventos['LC7K2Q'] = { tipo: 'Incendio', nombre: 'Incendio forestal Los Cocos – Cerro Uritorco', baseId: 'b2', baseNombre: 'Capilla del Monte', creadoPor: 'Jefe Base Capilla (demo)', whatsapp: '3541000000', estado: 'abierto', inicio: new Date(ahora - 95 * 60000).toISOString(), cierre: null };
  s.eventos['BQ9M4T'] = { tipo: 'Búsqueda', nombre: 'Búsqueda de persona – Los Gigantes', baseId: 'b1', baseNombre: 'Punilla', creadoPor: 'Director ETAC (demo)', estado: 'cerrado', inicio: new Date(ahora - 3 * 86400000).toISOString(), cierre: new Date(ahora - 3 * 86400000 + 7 * 3600000).toISOString() };
  const ids = Object.keys(s.padron).filter(i => i !== idj);
  for (const [eid, n, t0] of [['LC7K2Q', 31, ahora - 80 * 60000], ['BQ9M4T', 24, ahora - 3 * 86400000]]) {
    s.registros[eid] = {};
    ids.slice().sort(() => rnd() - .5).slice(0, n).forEach((pid, i) => {
      const p = s.padron[pid]; const solo = rnd() < .55;
      const ms = movilesDe(p.baseId); const m = ms.length && rnd() < .8 ? ms[Math.floor(rnd() * ms.length)] : null;
      s.registros[eid][pid] = { nombre: p.nombre, baseId: p.baseId, baseNombre: s.bases.find(b => b.id === p.baseId).nombre, hora: new Date(t0 + i * 2.3 * 60000).toISOString(), porId: solo ? pid : null, porNombre: solo ? p.nombre : 'Compañero', movilId: m ? m[0] : '', movilNombre: m ? m[1].nombre : '', chofer: false };
    });
    // un chofer por móvil
    const vistos = new Set(); Object.values(s.registros[eid]).forEach(r => { if (r.movilId && !vistos.has(r.movilId)) { vistos.add(r.movilId); r.chofer = true; } });
  }
  // Despliegue en curso (en representación de ETAC) con un recambio hecho
  const dia = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const DAY = 86400000; s.estadia = {};
  const mkDesp = (eid, nombre, iniMs, nPrim, nSeg, recMs, finMs) => {
    const elegidos = ids.slice().sort(() => rnd() - .5).slice(0, nPrim + nSeg);
    const resp = elegidos[0];
    s.eventos[eid] = { categoria: 'despliegue', tipo: 'Incendio', nombre, baseId: 'etac', baseNombre: 'ETAC · Dirección', creadoPor: 'Director ETAC (demo)', whatsapp: '3541000000', convoca: 'Servicio Nacional de Manejo del Fuego', responsable: { pid: resp, nombre: s.padron[resp].nombre }, responsableUid: 'u3', salida: dia(iniMs), regresoEst: dia(iniMs + 7 * DAY), relevo: recMs ? 2 : 1, recambios: recMs ? [{ n: 2, hora: recMs, dia: dia(recMs), regresan: nPrim - 2 }] : [], estado: finMs ? 'cerrado' : 'abierto', inicio: new Date(iniMs).toISOString(), cierre: finMs ? new Date(finMs).toISOString() : null };
    s.registros[eid] = {}; s.reportes[eid] = {}; s.estadia[eid] = {};
    elegidos.forEach((pid, i) => {
      const p = s.padron[pid]; const seg = i >= nPrim; const t = seg ? recMs + 30 * 60000 + i * 60000 : iniMs + i * 90000;
      const ms = movilesDe(p.baseId); const m = ms.length ? ms[i % ms.length] : null;
      s.registros[eid][pid] = { nombre: p.nombre, baseId: p.baseId, baseNombre: s.bases.find(b => b.id === p.baseId).nombre, hora: new Date(t).toISOString(), porId: pid, porNombre: p.nombre, movilId: m ? m[0] : '', movilNombre: m ? m[1].nombre : '', chofer: i % 4 === 0 };
      // los del primer grupo (salvo el responsable y uno más) vuelven en el recambio
      if (recMs && !seg && i >= 2) s.estadia[eid][pid] = { periodos: [{ salida: dia(iniMs), regreso: dia(recMs) }], por: 'demo', hora: new Date(recMs).toISOString() };
    });
  };
  mkDesp('DSP4R7', 'Incendio forestal El Bolsón – Río Negro', ahora - 5 * DAY, 12, 8, ahora - 2 * DAY, null);
  mkDesp('H0DSP1', 'Incendios en Corrientes – Esteros del Iberá', ahora - 45 * DAY, 10, 0, null, ahora - 38 * DAY);

  // historial ficticio para estadísticas: operativos y capacitaciones de los últimos meses
  const TIP = ['Incendio', 'Búsqueda', 'Rescate', 'Accidente', 'Incendio', 'Evento masivo', 'Incendio'];
  for (let k = 0; k < 14; k++) {
    const eid = 'H' + String(k).padStart(5, '0'); const bi = k % 8; const ini = ahora - (8 + k * 9) * 86400000 - k * 3600000;
    const cap = k % 5 === 4; const dur = cap ? 3 : 4 + (k % 5) * 2;
    s.eventos[eid] = cap ? { categoria: 'capacitacion', tipo: 'Capacitación', nombre: ['RCP y primeros auxilios', 'Manejo de herramientas forestales', 'Triage START'][k % 3], instructor: 'Instructor (demo)', lugar: 'Base ' + s.bases[bi].nombre, horas: 3, baseId: s.bases[bi].id, baseNombre: s.bases[bi].nombre, creadoPor: 'demo', estado: 'cerrado', inicio: new Date(ini).toISOString(), cierre: new Date(ini + dur * 3600000).toISOString() }
      : { categoria: 'operativo', tipo: TIP[k % 7], nombre: TIP[k % 7] + ' · ' + ['Los Cocos', 'Tanti', 'La Cumbre', 'Cosquín', 'Mina Clavero', 'Villa Gral. Belgrano', 'Río Ceballos'][k % 7], baseId: s.bases[bi].id, baseNombre: s.bases[bi].nombre, creadoPor: 'demo', estado: 'cerrado', inicio: new Date(ini).toISOString(), cierre: new Date(ini + dur * 3600000).toISOString() };
    s.registros[eid] = {}; s.reportes[eid] = {};
    ids.slice().sort(() => rnd() - .5).slice(0, 10 + Math.floor(rnd() * 25)).forEach((pid, i) => { const p = s.padron[pid]; const ms = cap ? [] : movilesDe(p.baseId); const m = ms.length ? ms[i % ms.length] : null; s.registros[eid][pid] = { nombre: p.nombre, baseId: p.baseId, baseNombre: s.bases.find(b => b.id === p.baseId).nombre, hora: new Date(ini + i * 4 * 60000).toISOString(), porId: pid, porNombre: p.nombre, movilId: m ? m[0] : '', movilNombre: m ? m[1].nombre : '', chofer: false }; });
    if (!cap) for (let j = 0; j < (k % 4); j++) { const rid = Object.keys(s.registros[eid])[j]; const pp = s.padron[rid]; s.reportes[eid]['r' + j] = { uid: 'otro', autorId: rid, autorNombre: pp.nombre, autorBaseId: pp.baseId, tipo: ['atencion', 'recursos', 'novedad'][j % 3], triage: j % 3 === 0 ? ['verde', 'amarillo', 'rojo'][k % 3] : '', pacientes: j % 3 === 0 ? 1 + (k % 2) : null, texto: 'Reporte de prueba', lugar: '', geo: null, hora: new Date(ini + 3600000).toISOString(), estado: 'resuelto', respuesta: '', respPor: '', respHora: null }; }
  }
  const regIds = Object.keys(s.registros.LC7K2Q);
  s.asignaciones = { LC7K2Q: {} };
  regIds.slice(0, 18).forEach((pid, i) => {
    const op = [['Sector 1A · Cabeza', 'Línea de ataque', { s: 1, sub: 'A', parte: 'Cabeza' }], ['Sector 2 · Flanco izquierdo', 'Línea de ataque', { s: 2, parte: 'Flanco izquierdo' }], ['Sector 3 · NO', 'Vigilancia', { s: 3, card: 'NO' }], ['Puesto sanitario', 'Sanidad', { propio: 'Puesto sanitario' }]][i % 4];
    s.asignaciones.LC7K2Q[pid] = { sector: op[0], tarea: op[1], det: op[2], por: 'Jefe Base Capilla (demo)', hora: new Date(ahora - (40 - i) * 60000).toISOString() };
  });
  s.eventos.LC7K2Q.sectores = ['Puesto sanitario'];
  const rep = (i, min, tipo, triage, pacientes, texto, lugar, estado, respuesta) => {
    const pid = regIds[i]; const p = s.padron[pid];
    s.reportes.LC7K2Q['r' + i] = { uid: 'otro', autorId: pid, autorNombre: p.nombre, autorBaseId: p.baseId, tipo, triage, pacientes, texto, lugar, geo: { lat: -30.8578 + (i % 5) * .004 - .008, lng: -64.5281 + (i % 3) * .006 - .006, acc: 25 }, hora: new Date(ahora - min * 60000).toISOString(), estado, respuesta: respuesta || '', respPor: respuesta ? 'Mesa de Comando' : '', respHora: respuesta ? new Date(ahora - (min - 3) * 60000).toISOString() : null };
  };
  s.reportes.LC7K2Q = {};
  rep(2, 52, 'atencion', 'verde', 1, 'Brigadista con quemadura leve en mano derecha. Curación en el lugar, sigue operativo.', 'Sector norte, camino al Uritorco', 'resuelto', 'Recibido. Registrar en planilla al finalizar.');
  rep(5, 31, 'recursos', '', null, 'Necesitamos 2 mochilas de agua y reposición de hidratación para 8 personas.', 'Puesto 3 – Los Terrones', 'visto', 'En camino con la camioneta 14.');
  rep(9, 6, 'atencion', 'amarillo', 2, 'Dos vecinos con inhalación de humo, conscientes, saturación 92%. Solicito traslado.', 'Barrio El Zapato, calle Las Palmas', 'nuevo');
  return s;
}

async function cargar() {
  if (S) return;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S) { S = await sembrar(); guardar(); }
}
function guardar() { localStorage.setItem(KEY, JSON.stringify(S)); }
function emitir() { for (const s of subs) s(); }
window.addEventListener('storage', e => { if (e.key === KEY) { S = JSON.parse(e.newValue || 'null'); if (!S) location.reload(); else emitir(); } if (e.key === SES) emitir(); });
const listo = cargar();

function sub(fn) {
  let vivo = true;
  const run = () => { if (vivo) fn(); };
  listo.then(() => { subs.add(run); run(); });
  return () => { vivo = false; subs.delete(run); };
}
const cambio = () => { guardar(); emitir(); };
const fecha = v => v ? new Date(v) : null;
const demora = (ms = 150) => new Promise(r => setTimeout(r, ms));
const errorCodigo = (code, msg) => Object.assign(new Error(msg || code), { code });
const anonId = () => { let a = localStorage.getItem(ANON); if (!a) { a = 'anon-' + uid(); localStorage.setItem(ANON, a); } return a; };

/* ---------- sesión ---------- */
function perfilActual() {
  const id = localStorage.getItem(SES);
  const u = S.usuarios.find(x => x.id === id);
  if (!u) return null;
  if (!u.activo) return { sinPerfil: true, email: u.email };
  const { pass, ...rest } = u; return { uid: u.id, ...rest };
}
export function onAuth(cb) { return sub(() => cb(perfilActual())); }
export async function login(email, pass) {
  await listo; await demora(300);
  const u = S.usuarios.find(x => x.email.toLowerCase() === email.trim().toLowerCase());
  if (!u || u.pass !== pass) throw errorCodigo('auth/invalid-credential');
  localStorage.setItem(SES, u.id); emitir();
}
export async function logout() { localStorage.removeItem(SES); emitir(); }
export async function recuperar() { await demora(); }
export async function ensureAnon() { await listo; return { uid: anonId() }; }
export const PRUEBA = (() => { try { const q = new URLSearchParams(location.search); if (q.get('prueba') === '1') sessionStorage.setItem('etac_prueba', '1'); return sessionStorage.getItem('etac_prueba') === '1'; } catch { return false; } })();
export const ES_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent || '');
export async function reiniciarSesion() { return true; }
export const diag = { cache: 'demo', sesion: 'demo', token: '' };
export const hayUsuario = () => true;
export async function reiniciarDemo() { localStorage.removeItem(KEY); S = null; await cargar(); emitir(); }

/* ---------- config ---------- */
export const watchConfig = cb => sub(() => cb({ ...(S.config || {}) }));
export async function saveConfig(d) { S.config = { ...(S.config || {}), ...d }; cambio(); }

/* ---------- bases ---------- */
export const watchBases = cb => sub(() => cb(S.bases.slice().sort((a, b) => a.nombre.localeCompare(b.nombre))));
export async function saveBase({ id, nombre }) {
  if (id) S.bases.find(b => b.id === id).nombre = nombre;
  else { id = 'b' + uid(); S.bases.push({ id, nombre }); }
  cambio(); return id;
}
export async function deleteBase(id) { S.bases = S.bases.filter(b => b.id !== id); cambio(); }

/* ---------- usuarios ---------- */
export const watchUsuarios = cb => sub(() => cb(S.usuarios.map(({ pass, ...u }) => u)));
export async function crearUsuario({ email, pass, nombre, rol, baseId, guardia, permisos }) {
  await demora();
  if (S.usuarios.some(u => u.email.toLowerCase() === email.trim().toLowerCase())) throw errorCodigo('auth/email-already-in-use');
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw errorCodigo('auth/invalid-email');
  if (String(pass).length < 6) throw errorCodigo('auth/weak-password');
  S.usuarios.push({ id: 'u' + uid(), email: email.trim(), pass, nombre, rol, baseId: baseId || null, guardia: guardia || null, activo: true, ...(permisos ? { permisos } : {}) }); cambio();
}
export async function registrarBorrado(x) { (S.borrados = S.borrados || []).push({ ...x, hora: Date.now() }); cambio(); }
export async function updateUsuario(id, data) { Object.assign(S.usuarios.find(u => u.id === id), data); cambio(); }

/* ---------- previstos ---------- */
export const watchPrevistos = cb => sub(() => cb((S.previstos || []).slice()));
export async function importarPrevistos(items) { S.previstos = [...(S.previstos || []), ...items.map(i => ({ id: 'pv' + uid(), ...i }))]; cambio(); }
export async function deletePrevisto(id) { S.previstos = S.previstos.filter(p => p.id !== id); cambio(); }

/* ---------- padrón ---------- */
export const watchPadron = cb => sub(() => cb(Object.entries(S.padron).map(([id, p]) => ({ id, ...p }))));
export const watchPadronPublico = (cb, onErr) => watchPadron(cb, onErr);
export async function reconstruirPublico() {}
export const watchPadronDni = cb => sub(() => cb({ ...S.padronDni }));
export const watchPadronSalud = cb => sub(() => cb({ ...(S.padronSalud || {}) }));
const datosSalud = (x, por) => ({ gs: String(x.gs || '').slice(0, 4), alergias: String(x.alergias || '').slice(0, 120), baseId: x.baseId, por: por || '', act: Date.now() });
export async function saveSalud(pid, x, por) { S.padronSalud = S.padronSalud || {}; S.padronSalud[pid] = datosSalud(x, por); cambio(); }
export async function importarSalud(l, por) { S.padronSalud = S.padronSalud || {}; l.forEach(x => S.padronSalud[x.id] = datosSalud(x, por)); cambio(); }
export async function deleteSalud(pid) { if (S.padronSalud) delete S.padronSalud[pid]; cambio(); }
const datos = (p, dni) => ({ nombre: p.nombre, nombreBusq: norm(p.nombre), baseId: p.baseId, guardia: p.guardia || '', cargo: p.cargo || '', dniFin: dni.slice(-3), activo: true });
export async function savePersona(p, idAnterior) {
  const dni = soloDigitos(p.dni); const id = await personaId(dni);
  if (idAnterior && idAnterior !== id) { delete S.padron[idAnterior]; delete S.padronDni[idAnterior]; }
  S.padron[id] = datos(p, dni); S.padronDni[id] = dni; cambio(); return id;
}
export async function importarPadron(personas, progreso) {
  for (const p of personas) { const dni = soloDigitos(p.dni); const id = p.id || await personaId(dni); S.padron[id] = datos(p, dni); S.padronDni[id] = dni; }
  cambio(); progreso && progreso(personas.length);
}
export async function deletePersona(id) { delete S.padron[id]; delete S.padronDni[id]; cambio(); }

/* ---------- eventos ---------- */
const fixEv = (id, e) => ({ id, ...e, inicio: fecha(e.inicio), cierre: fecha(e.cierre), citacion: e.citacion ? new Date(e.citacion) : null });
export const watchEventos = cb => sub(() => cb(Object.entries(S.eventos).map(([id, e]) => fixEv(id, e)).sort((a, b) => b.inicio - a.inicio)));
// Para probar la pantalla de reconexión: localStorage etac_demo_falla = cantidad de fallas de permisos a simular
export const watchEvento = (id, cb, onErr) => {
  let n = 0; try { n = +localStorage.getItem('etac_demo_falla') || 0; } catch {}
  if (n > 0) { try { localStorage.setItem('etac_demo_falla', String(n - 1)); } catch {} setTimeout(() => onErr && onErr({ code: 'permission-denied', message: 'Missing or insufficient permissions.' }), 50); return () => {}; }
  return sub(() => cb(S.eventos[id] ? fixEv(id, S.eventos[id]) : null));
};
export async function crearEvento(d) {
  await demora();
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => ABC[b % ABC.length]).join('');
  S.eventos[id] = { categoria: d.categoria || 'operativo', tipo: d.tipo, nombre: d.nombre, baseId: d.baseId, baseNombre: d.baseNombre, creadoPor: d.creadoPor, whatsapp: d.whatsapp || '', instructor: d.instructor || '', lugar: d.lugar || '', horas: d.horas || null, estado: 'abierto', inicio: new Date().toISOString(), cierre: null, ...(JSON.parse(JSON.stringify(d.extra || {}))) };
  S.registros[id] = {}; S.reportes[id] = {}; cambio(); return id;
}
export async function setWhatsappEvento(id, whatsapp) { S.eventos[id].whatsapp = whatsapp; cambio(); }
export async function borrarEvento(eid) { delete S.eventos[eid]; delete S.registros[eid]; delete S.reportes[eid]; if (S.asignaciones) delete S.asignaciones[eid]; if (S.movilEstado) delete S.movilEstado[eid]; if (S.bitacora) delete S.bitacora[eid]; if (S.estadia) delete S.estadia[eid]; if (S.capas) delete S.capas[eid]; if (S.ingresos) delete S.ingresos[eid]; if (S.equipo) delete S.equipo[eid]; cambio(); }
export async function setEstadoEvento(id, estado, resumen) { Object.assign(S.eventos[id], { estado, cierre: estado === 'cerrado' ? new Date().toISOString() : null }, resumen ? { resumen } : {}); cambio(); }
export async function setResumenEvento(id, resumen) { S.eventos[id].resumen = resumen; cambio(); }
export async function editarEvento(id, data) { Object.assign(S.eventos[id], data); cambio(); }
export async function leerEventoCompleto(eid) {
  await demora(50);
  const conH = ([id, x]) => ({ id, ...x, hora: fecha(x.hora), respHora: fecha(x.respHora) });
  return { regs: Object.entries(S.registros[eid] || {}).map(conH), reps: Object.entries(S.reportes[eid] || {}).map(conH), asig: { ...((S.asignaciones || {})[eid] || {}) }, movEst: { ...((S.movilEstado || {})[eid] || {}) }, estadia: conIngresos(JSON.parse(JSON.stringify((S.estadia || {})[eid] || {})), ingresosDemo(eid)) };
}

/* ---------- registros ---------- */
export const watchRegistros = (eid, cb) => sub(() => cb(Object.entries(S.registros[eid] || {}).map(([id, r]) => ({ id, ...r, hora: fecha(r.hora) }))));
export async function registrar(eid, personas, por, extra = {}) {
  await demora(500);
  const ev = S.eventos[eid];
  S.registros[eid] = S.registros[eid] || {};
  const out = personas.map(p => {
    if (!ev || ev.estado !== 'abierto') return { id: p.id, ok: false, error: 'Evento cerrado' };
    if (S.registros[eid][p.id]) return { id: p.id, ok: false, duplicado: true };
    S.registros[eid][p.id] = { nombre: p.nombre, baseId: p.baseId, baseNombre: p.baseNombre || '', hora: new Date().toISOString(), porId: por?.id || null, porNombre: por?.nombre || null, movilId: extra.movilId || '', movilNombre: extra.movilNombre || '', chofer: !!extra.choferId && extra.choferId === p.id, ...(p.sinPadron ? { sinPadron: true } : {}), ...(p.externo ? { externo: true, institucion: p.institucion || '', dependencia: p.dependencia || '', cargo: p.cargo || '' } : {}), ...(p.cargo && !p.externo ? { cargo: String(p.cargo).slice(0, 60) } : {}), ...(p.conInstitucion ? { conInstitucion: true, institucion: p.institucion || '', dependencia: p.dependencia || '' } : {}), ...(extra.movilTipo ? { movilTipo: extra.movilTipo } : {}) };
    if ((p.sinPadron || p.externo) && p.dni) { S.sinPadron = S.sinPadron || {}; (S.sinPadron[eid] = S.sinPadron[eid] || {})[p.id] = { dni: String(p.dni).replace(/\D/g, ''), nombre: p.nombre, baseId: p.baseId, guardia: p.guardia || '', ...(p.externo ? { externo: true, institucion: p.institucion || '', dependencia: p.dependencia || '', cargo: p.cargo || '' } : {}) }; }
    return { id: p.id, ok: true };
  });
  cambio(); return out;
}
export async function borrarRegistro(eid, pid) { delete S.registros[eid][pid]; cambio(); }
export const watchSinPadron = (eid, cb) => sub(() => cb(JSON.parse(JSON.stringify((S.sinPadron || {})[eid] || {}))));

/* ---------- sectores y tareas ---------- */
export const watchAsignaciones = (eid, cb) => sub(() => cb(Object.entries((S.asignaciones || {})[eid] || {}).map(([id, a]) => ({ id, ...a, hora: fecha(a.hora) }))));
export async function asignar(eid, pids, a, por) {
  S.asignaciones = S.asignaciones || {}; const m = S.asignaciones[eid] = S.asignaciones[eid] || {};
  pids.forEach(pid => { if (!a.sector && !a.tarea && !a.punto) delete m[pid]; else m[pid] = { sector: a.sector || '', tarea: a.tarea || '', det: a.det || {}, punto: a.punto || null, por: por || '', hora: new Date().toISOString() }; });
  cambio();
}
export async function setSectoresEvento(eid, sectores) { S.eventos[eid].sectores = sectores; cambio(); }

/* ---------- reportes ---------- */
const fixRep = (id, r) => ({ id, ...r, hora: fecha(r.hora), respHora: fecha(r.respHora) });
export const watchReportes = (eid, cb) => sub(() => cb(Object.entries(S.reportes[eid] || {}).map(([id, r]) => fixRep(id, r))));
export const watchMisReportes = (eid, cb) => sub(() => cb(Object.entries(S.reportes[eid] || {}).filter(([, r]) => r.uid === anonId()).map(([id, r]) => fixRep(id, r))));
export async function enviarReporte(eid, r) {
  await demora(400);
  if (S.eventos[eid]?.estado !== 'abierto') throw errorCodigo('permission-denied', 'Evento cerrado');
  if (!S.registros[eid]?.[r.autorId]) throw errorCodigo('permission-denied', 'No estás registrado en el evento');
  (S.reportes[eid] = S.reportes[eid] || {})['r' + uid()] = { uid: anonId(), ...r, triage: r.triage || '', pacientes: r.pacientes ?? null, hora: new Date().toISOString(), estado: 'nuevo', respuesta: '', respPor: '', respHora: null };
  cambio(); return { ok: true };
}
export async function borrarReporte(eid, rid) { delete S.reportes[eid][rid]; cambio(); }
export async function actualizarReporte(eid, rid, data) { Object.assign(S.reportes[eid][rid], data, { respHora: new Date().toISOString() }); cambio(); }

/* ---------- sólo demo: simulaciones ---------- */
export async function simularLlegada(eid) {
  const reg = S.registros[eid] || (S.registros[eid] = {});
  const libres = Object.keys(S.padron).filter(id => !reg[id]);
  if (!libres.length) return;
  const lider = libres[Math.floor(Math.random() * libres.length)];
  const base = S.padron[lider].baseId;
  const grupo = [lider, ...libres.filter(id => id !== lider && S.padron[id].baseId === base).sort(() => Math.random() - .5).slice(0, Math.floor(Math.random() * 4))];
  const L = S.padron[lider];
  grupo.forEach(id => { const p = S.padron[id]; reg[id] = { nombre: p.nombre, baseId: p.baseId, baseNombre: S.bases.find(b => b.id === p.baseId)?.nombre || '', hora: new Date().toISOString(), porId: lider, porNombre: L.nombre }; });
  cambio();
}
export async function simularReporte(eid) {
  const ids = Object.keys(S.registros[eid] || {}); if (!ids.length) return;
  const pid = ids[Math.floor(Math.random() * ids.length)]; const p = S.padron[pid];
  const ej = [
    ['urgente', '', null, 'Se reactivó el foco en la ladera oeste, viento fuerte. Necesitamos apoyo YA.', 'Ladera oeste'],
    ['atencion', 'rojo', 1, 'Brigadista caído en terreno, posible fractura de tibia, consciente.', 'Quebrada del arroyo'],
    ['novedad', '', null, 'Camino cortado por árbol caído, desviamos por ruta alternativa.', 'Acceso sur'],
  ][Math.floor(Math.random() * 3)];
  (S.reportes[eid] = S.reportes[eid] || {})['r' + uid()] = { uid: 'otro', autorId: pid, autorNombre: p.nombre, autorBaseId: p.baseId, tipo: ej[0], triage: ej[1], pacientes: ej[2], texto: ej[3], lugar: ej[4], geo: { lat: -30.85 - Math.random() * .015, lng: -64.52 - Math.random() * .015, acc: 30 }, hora: new Date().toISOString(), estado: 'nuevo', respuesta: '', respPor: '', respHora: null };
  cambio();
}

/* ---------- móviles ---------- */
export const watchMoviles = cb => sub(() => cb(Object.entries(S.moviles || {}).map(([id, m]) => ({ id, ...m }))));
export async function saveMovil(m) { S.moviles = S.moviles || {}; const id = m.id || 'm' + uid(); S.moviles[id] = { nombre: m.nombre, baseId: m.baseId, tipo: m.tipo || '', patente: m.patente || '', modelo: m.modelo || '', estado: m.estado || 'en_servicio' }; cambio(); return id; }
export async function deleteMovil(id) { delete S.moviles[id]; cambio(); }
export async function importarMoviles(l) { S.moviles = S.moviles || {}; l.forEach(m => { S.moviles[m.id || 'm' + uid()] = { nombre: m.nombre, baseId: m.baseId, tipo: m.tipo || '', patente: m.patente || '', modelo: m.modelo || '', estado: m.estado || 'en_servicio' }; }); cambio(); }
export const watchMovilEstado = (eid, cb) => sub(() => cb({ ...((S.movilEstado || {})[eid] || {}) }));
export async function setMovilEstado(eid, mid, estado, por) { S.movilEstado = S.movilEstado || {}; const m = (S.movilEstado[eid] = S.movilEstado[eid] || {}); m[mid] = { ...(m[mid] || {}), estado, por: por || '', hora: new Date().toISOString() }; cambio(); }
export async function setMovilesMesa(eid, cambios, por) { await demora(); S.movilEstado = S.movilEstado || {}; const m = (S.movilEstado[eid] = S.movilEstado[eid] || {}); cambios.forEach(c => { m[c.mid] = { ...(m[c.mid] || {}), ...JSON.parse(JSON.stringify(c.data)), por: por || '', hora: new Date().toISOString() }; }); cambio(); }
/* ---------- bitácora ---------- */
export const watchBitacora = (eid, cb) => sub(() => cb(Object.entries((S.bitacora || {})[eid] || {}).map(([id, b]) => ({ id, ...b, hora: fecha(b.hora) }))));
export async function addBitacora(eid, e) { S.bitacora = S.bitacora || {}; (S.bitacora[eid] = S.bitacora[eid] || {})['b' + uid()] = { tipo: e.tipo, texto: String(e.texto || '').slice(0, 500), por: e.por || '', hora: new Date().toISOString() }; cambio(); return 'ok'; }
export async function borrarBitacora(eid, id) { delete S.bitacora[eid][id]; cambio(); }

/* ---------- despliegues: días de cada efectivo ---------- */
export const watchEstadia = (eid, cb) => sub(() => cb(JSON.parse(JSON.stringify((S.estadia || {})[eid] || {}))));
export async function setEstadias(eid, lista, por) {
  await demora(); S.estadia = S.estadia || {}; const m = S.estadia[eid] = S.estadia[eid] || {};
  lista.forEach(x => { m[x.pid] = { periodos: x.periodos, por: por || '', hora: new Date().toISOString() }; }); cambio();
}

/* ---------- operativos por turnos ---------- */
export async function setTurnos(eid, lista, por) {
  await demora(); S.estadia = S.estadia || {}; const m = S.estadia[eid] = S.estadia[eid] || {};
  lista.forEach(x => { m[x.pid] = { turnos: x.turnos, por: por || '', hora: new Date().toISOString() }; }); cambio();
}
const ingresosDemo = eid => { const m = {}; Object.values((S.ingresos || {})[eid] || {}).forEach(x => (m[x.pid] = m[x.pid] || []).push(x.hora)); return m; };
export const watchIngresos = (eid, cb) => sub(() => cb(ingresosDemo(eid)));
export async function reingresar(eid, pid, por) { await demora(); S.ingresos = S.ingresos || {}; (S.ingresos[eid] = S.ingresos[eid] || {})['i' + uid()] = { pid, hora: Date.now(), porId: por?.id || null, porNombre: por?.nombre || null }; cambio(); return 'ok'; }

/* ---------- capas del mapa ---------- */
export const watchCapas = (eid, cb) => sub(() => cb(Object.entries((S.capas || {})[eid] || {}).map(([id, c]) => ({ id, ...c, hora: fecha(c.hora) }))));
export async function addCapa(eid, c) { await demora(); S.capas = S.capas || {}; (S.capas[eid] = S.capas[eid] || {})['c' + uid()] = { ...JSON.parse(JSON.stringify(c)), hora: new Date().toISOString() }; cambio(); }
export async function borrarCapa(eid, id) { delete S.capas[eid][id]; cambio(); }

/* ---------- equipamiento por operativo ---------- */
export const watchCatalogo = cb => sub(() => cb(JSON.parse(JSON.stringify(S.equipos || {}))));
export async function setCatalogo(baseId, items) { await demora(); S.equipos = S.equipos || {}; S.equipos[baseId] = items; cambio(); }
export const watchEquipo = (eid, cb) => sub(() => cb(Object.entries((S.equipo || {})[eid] || {}).map(([id, x]) => ({ id, ...x }))));
const eqDe = eid => { S.equipo = S.equipo || {}; return (S.equipo[eid] = S.equipo[eid] || {}); };
export async function addEquipo(eid, lista, por) { await demora(); const m = eqDe(eid); lista.forEach(x => { m['q' + uid()] = { pid: x.pid, efNombre: x.efNombre, baseId: x.baseId || '', tipo: x.tipo, detalle: x.detalle || '', estado: 'entregado', hora: Date.now(), devuelto: null, por: por || '' }; }); cambio(); }
export async function declararEquipo(eid, ef, lista) { await demora(); const m = eqDe(eid); lista.forEach(x => { m['q' + uid()] = { pid: ef.pid, efNombre: ef.nombre, baseId: ef.baseId || '', tipo: x.tipo, detalle: x.detalle || '', estado: 'declarado', hora: Date.now() }; }); cambio(); return 'ok'; }
export async function updEquipo(eid, id, data) { const m = eqDe(eid); if (m[id]) Object.assign(m[id], data); cambio(); }
export async function borrarEquipo(eid, id) { delete eqDe(eid)[id]; cambio(); }
export const watchNominas = (eid, cb) => sub(() => cb(Object.entries((S.nominas || {})[eid] || {}).map(([id, n]) => ({ id, ...n, creado: n.creado ? new Date(n.creado) : null, act: n.act ? new Date(n.act) : null }))));
export async function saveNomina(eid, n, por) {
  const { id, creado, act, ...datos } = n; S.nominas = S.nominas || {}; const l = S.nominas[eid] = S.nominas[eid] || {};
  const k = id || 'n' + uid(); l[k] = { ...(l[k] || {}), ...datos, por: por || '', creado: l[k]?.creado || Date.now(), act: Date.now() }; cambio(); return k;
}
export async function borrarNomina(eid, id) { if (S.nominas?.[eid]) delete S.nominas[eid][id]; cambio(); }
export async function addRespaldo(eid, json, por) { S.respaldos = S.respaldos || {}; (S.respaldos[eid] = S.respaldos[eid] || []).push({ tam: json.length, por, hora: Date.now() }); cambio(); }
