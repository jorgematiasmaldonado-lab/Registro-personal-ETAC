// MODO DEMO · misma interfaz que db.firebase.js, con datos guardados en este navegador.
// Sirve para mostrar la app sin configurar Firebase.
import { norm, personaId, soloDigitos } from './util.js';

export const demo = true;
const KEY = 'etac_demo_v1', SES = 'etac_demo_sesion';
let S = null;
const subs = new Set();

const BASES = ['Capilla del Monte', 'Cosquín', 'La Falda', 'Villa Carlos Paz', 'Punilla Centro', 'Calamuchita', 'Traslasierra', 'Córdoba Capital'];
const AP = ['González', 'Rodríguez', 'Fernández', 'López', 'Martínez', 'Sosa', 'Romero', 'Díaz', 'Álvarez', 'Torres', 'Ruiz', 'Ramírez', 'Flores', 'Acosta', 'Benítez', 'Medina', 'Herrera', 'Suárez', 'Aguirre', 'Giménez', 'Molina', 'Castro', 'Ortiz', 'Silva', 'Luna', 'Juárez', 'Cabrera', 'Ríos', 'Ferreyra', 'Godoy', 'Morales', 'Domínguez', 'Moreno', 'Peralta', 'Vega', 'Carrizo', 'Quiroga', 'Ledesma', 'Ponce', 'Vera', 'Pérez', 'Gómez'];
const NO = ['Juan', 'María', 'Lucas', 'Carla', 'Diego', 'Romina', 'Pablo', 'Gabriela', 'Martín', 'Natalia', 'Sergio', 'Laura', 'Federico', 'Valeria', 'Gustavo', 'Silvina', 'Hernán', 'Paola', 'Ramiro', 'Cecilia', 'Matías', 'Andrea', 'Leandro', 'Florencia'];

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];
const uid = () => Math.random().toString(36).slice(2, 10);

async function sembrar() {
  const s = { bases: [], usuarios: [], padron: {}, padronDni: {}, eventos: {}, registros: {} };
  BASES.forEach((n, i) => s.bases.push({ id: 'b' + (i + 1), nombre: n }));
  s.usuarios.push({ id: 'u1', email: 'director@demo.com', pass: 'demo', nombre: 'Director ETAC', rol: 'director', baseId: null, activo: true });
  s.usuarios.push({ id: 'u2', email: 'jefe@demo.com', pass: 'demo', nombre: 'Jefe Base Capilla', rol: 'jefe', baseId: 'b1', activo: true });
  const vistos = new Set();
  const cant = [22, 16, 14, 14, 12, 10, 8, 8];
  for (let bi = 0; bi < 8; bi++) for (let k = 0; k < cant[bi]; k++) {
    let nombre; do { nombre = pick(AP).toUpperCase() + ', ' + pick(NO); } while (vistos.has(nombre)); vistos.add(nombre);
    const dni = String(20000000 + Math.floor(rnd() * 22000000));
    const id = await personaId(dni);
    s.padron[id] = { nombre, nombreBusq: norm(nombre), baseId: s.bases[bi].id, dniFin: dni.slice(-3), activo: true };
    s.padronDni[id] = dni;
  }
  // persona fija para probar: PÉREZ, Juan Carlos · DNI 30418456
  const idj = await personaId('30418456');
  s.padron[idj] = { nombre: 'PÉREZ, Juan Carlos', nombreBusq: norm('PÉREZ, Juan Carlos'), baseId: 'b1', dniFin: '456', activo: true };
  s.padronDni[idj] = '30418456';
  const ahora = Date.now();
  s.eventos['LC7K2Q'] = { tipo: 'Incendio', nombre: 'Incendio forestal Los Cocos – Cerro Uritorco', baseId: 'b1', baseNombre: 'Capilla del Monte', creadoPor: 'Jefe Base Capilla', estado: 'abierto', inicio: new Date(ahora - 95 * 60000).toISOString(), cierre: null };
  s.eventos['BQ9M4T'] = { tipo: 'Búsqueda', nombre: 'Búsqueda de persona – Los Gigantes', baseId: 'b4', baseNombre: 'Villa Carlos Paz', creadoPor: 'Director ETAC', estado: 'cerrado', inicio: new Date(ahora - 3 * 86400000).toISOString(), cierre: new Date(ahora - 3 * 86400000 + 7 * 3600000).toISOString() };
  const ids = Object.keys(s.padron).filter(i => i !== idj);
  for (const [eid, n, t0] of [['LC7K2Q', 31, ahora - 80 * 60000], ['BQ9M4T', 24, ahora - 3 * 86400000]]) {
    s.registros[eid] = {};
    const usados = ids.slice().sort(() => rnd() - .5).slice(0, n);
    usados.forEach((pid, i) => {
      const p = s.padron[pid];
      const solo = rnd() < .55;
      s.registros[eid][pid] = { nombre: p.nombre, baseId: p.baseId, baseNombre: s.bases.find(b => b.id === p.baseId).nombre, hora: new Date(t0 + i * 2.3 * 60000).toISOString(), porId: solo ? pid : null, porNombre: solo ? p.nombre : 'Compañero' };
    });
  }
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
export async function ensureAnon() { await listo; return { uid: 'anon' }; }
export async function reiniciarDemo() { localStorage.removeItem(KEY); S = null; await cargar(); emitir(); }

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
export async function crearUsuario({ email, pass, nombre, rol, baseId }) {
  await demora();
  if (S.usuarios.some(u => u.email.toLowerCase() === email.trim().toLowerCase())) throw errorCodigo('auth/email-already-in-use');
  if (String(pass).length < 6) throw errorCodigo('auth/weak-password');
  S.usuarios.push({ id: 'u' + uid(), email: email.trim(), pass, nombre, rol, baseId: baseId || null, activo: true }); cambio();
}
export async function updateUsuario(id, data) { Object.assign(S.usuarios.find(u => u.id === id), data); cambio(); }

/* ---------- padrón ---------- */
export const watchPadron = cb => sub(() => cb(Object.entries(S.padron).map(([id, p]) => ({ id, ...p }))));
export const watchPadronPublico = (cb, onErr) => watchPadron(cb, onErr);
export async function reconstruirPublico() {}
export const watchPadronDni = cb => sub(() => cb({ ...S.padronDni }));
export async function savePersona(p, idAnterior) {
  const dni = soloDigitos(p.dni); const id = await personaId(dni);
  if (idAnterior && idAnterior !== id) { delete S.padron[idAnterior]; delete S.padronDni[idAnterior]; }
  S.padron[id] = { nombre: p.nombre, nombreBusq: norm(p.nombre), baseId: p.baseId, dniFin: dni.slice(-3), activo: true };
  S.padronDni[id] = dni; cambio(); return id;
}
export async function importarPadron(personas, progreso) {
  for (const p of personas) {
    const dni = soloDigitos(p.dni); const id = p.id || await personaId(dni);
    S.padron[id] = { nombre: p.nombre, nombreBusq: norm(p.nombre), baseId: p.baseId, dniFin: dni.slice(-3), activo: true };
    S.padronDni[id] = dni;
  }
  cambio(); progreso && progreso(personas.length);
}
export async function deletePersona(id) { delete S.padron[id]; delete S.padronDni[id]; cambio(); }

/* ---------- eventos ---------- */
const fixEv = (id, e) => ({ id, ...e, inicio: fecha(e.inicio), cierre: fecha(e.cierre) });
export const watchEventos = cb => sub(() => cb(Object.entries(S.eventos).map(([id, e]) => fixEv(id, e)).sort((a, b) => b.inicio - a.inicio)));
export const watchEvento = (id, cb) => sub(() => cb(S.eventos[id] ? fixEv(id, S.eventos[id]) : null));
export async function crearEvento(d) {
  await demora();
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const id = Array.from({ length: 6 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
  S.eventos[id] = { tipo: d.tipo, nombre: d.nombre, baseId: d.baseId, baseNombre: d.baseNombre, creadoPor: d.creadoPor, estado: 'abierto', inicio: new Date().toISOString(), cierre: null };
  S.registros[id] = {}; cambio(); return id;
}
export async function setEstadoEvento(id, estado) { Object.assign(S.eventos[id], { estado, cierre: estado === 'cerrado' ? new Date().toISOString() : null }); cambio(); }

/* ---------- registros ---------- */
export const watchRegistros = (eid, cb) => sub(() => cb(Object.entries(S.registros[eid] || {}).map(([id, r]) => ({ id, ...r, hora: fecha(r.hora) }))));
export async function registrar(eid, personas, por) {
  await demora(500);
  const ev = S.eventos[eid];
  S.registros[eid] = S.registros[eid] || {};
  const out = personas.map(p => {
    if (!ev || ev.estado !== 'abierto') return { id: p.id, ok: false, error: 'Evento cerrado' };
    if (S.registros[eid][p.id]) return { id: p.id, ok: false, duplicado: true };
    S.registros[eid][p.id] = { nombre: p.nombre, baseId: p.baseId, baseNombre: p.baseNombre || '', hora: new Date().toISOString(), porId: por?.id || null, porNombre: por?.nombre || null };
    return { id: p.id, ok: true };
  });
  cambio(); return out;
}
export async function borrarRegistro(eid, pid) { delete S.registros[eid][pid]; cambio(); }

// Simula la llegada de un grupo (sólo demo)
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
