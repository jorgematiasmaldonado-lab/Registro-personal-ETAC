// Capa de datos con Firebase (Auth + Firestore)
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import { firebaseConfig } from './config.js';
import { norm, personaId, soloDigitos , conIngresos } from './util.js';
import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, signInAnonymously, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, collection, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, orderBy, serverTimestamp, writeBatch, deleteField, getDocs } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// Marca de versión de prueba (?prueba=1): sólo muestra la etiqueta; las correcciones de iPhone ya son oficiales
const _q = new URLSearchParams(location.search);
try { if (_q.get('prueba') === '1') sessionStorage.setItem('etac_prueba', '1'); if (_q.get('prueba') === '0') sessionStorage.removeItem('etac_prueba'); } catch {}
export const PRUEBA = (() => { try { return sessionStorage.getItem('etac_prueba') === '1'; } catch { return false; } })();
const _ua = navigator.userAgent || '';
export const ES_IOS = /iPad|iPhone|iPod/.test(_ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ES_SAFARI_WEBKIT = ES_IOS || (/Safari/.test(_ua) && !/Chrome|Chromium|CriOS|Android/.test(_ua));

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// En iPhone/Safari la caché compartida entre pestañas tiene fallas conocidas (consultas sin sesión → "sin permiso"): ahí se usa caché en memoria
const MODO_CACHE = ES_SAFARI_WEBKIT ? 'memoria' : 'persistente';
const fs = initializeFirestore(app, { localCache: MODO_CACHE === 'memoria' ? memoryLocalCache() : persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

export const demo = false;
const lista = s => s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
const fecha = v => v?.toDate ? v.toDate() : (v instanceof Date ? v : null);
const logErr = (onErr) => e => { console.error(e); onErr && onErr(e); };
const espera = ms => new Promise(r => setTimeout(() => r('pendiente'), ms));
// Escritura que no se queda "colgada" sin señal: Firestore la guarda y la envía al volver la conexión
const escribir = p => Promise.race([p.then(() => 'ok', e => e), espera(navigator.onLine ? 15000 : 2500)]);

/* ---------- sesión ---------- */
export function onAuth(cb) {
  let unPerfil = null;
  return onAuthStateChanged(auth, u => {
    if (unPerfil) { unPerfil(); unPerfil = null; }
    if (!u || u.isAnonymous) { cb(null); return; }
    unPerfil = onSnapshot(doc(fs, 'usuarios', u.uid), s => {
      const d = s.exists() ? s.data() : null;
      if (!d || d.activo === false) cb({ sinPerfil: true, uid: u.uid, email: u.email });
      else cb({ uid: u.uid, email: u.email, ...d, rol: d.rol === 'jefe' ? 'jefe_base' : d.rol });
    }, e => cb({ sinPerfil: true, uid: u.uid, email: u.email, error: e.message }));
  });
}
export const login = (email, pass) => signInWithEmailAndPassword(auth, email.trim(), pass);
export const logout = () => signOut(auth);
export const recuperar = email => sendPasswordResetEmail(auth, email.trim());
export async function ensureAnon() {
  await auth.authStateReady();
  if (!auth.currentUser) { await signInAnonymously(auth); diag.sesion = 'nueva'; }
  else diag.sesion = auth.currentUser.isAnonymous ? 'guardada' : 'mesa';
  {
    // Pide un token nuevo antes de leer; si la sesión anónima guardada está rota, crea otra
    try { await auth.currentUser.getIdToken(true); diag.token = 'ok'; }
    catch (e) {
      diag.token = 'error ' + (e?.code || '');
      if (auth.currentUser?.isAnonymous) { await signOut(auth); await signInAnonymously(auth); await auth.currentUser.getIdToken(true); diag.token = 'renovado'; diag.sesion = 'nueva'; }
    }
  }
  return auth.currentUser;
}
// Sesión anónima nueva (sólo anónimos: nunca cierra la sesión de un usuario de la Mesa)
export async function reiniciarSesion() {
  await auth.authStateReady();
  if (auth.currentUser && !auth.currentUser.isAnonymous) return false;
  if (auth.currentUser) await signOut(auth);
  await signInAnonymously(auth); await auth.currentUser.getIdToken(true);
  return true;
}
// Datos para el código de diagnóstico que se muestra en pantalla
export const diag = { cache: MODO_CACHE, sesion: '', token: '' };
export const hayUsuario = () => !!auth.currentUser;

/* ---------- configuración general (guardia de turno) ---------- */
export const watchConfig = (cb, onErr) => onSnapshot(doc(fs, 'config', 'general'), s => cb(s.exists() ? s.data() : {}), logErr(onErr));
export const saveConfig = data => setDoc(doc(fs, 'config', 'general'), data, { merge: true });

/* ---------- bases ---------- */
export const watchBases = (cb, onErr) => onSnapshot(query(collection(fs, 'bases'), orderBy('nombre')), s => cb(lista(s)), logErr(onErr));
export async function saveBase({ id, nombre }) {
  if (id) return updateDoc(doc(fs, 'bases', id), { nombre });
  const ref = doc(collection(fs, 'bases'));
  await setDoc(ref, { nombre });
  return ref.id;
}
export const deleteBase = id => deleteDoc(doc(fs, 'bases', id));

/* ---------- usuarios (sólo administrador) ---------- */
export const watchUsuarios = (cb, onErr) => onSnapshot(collection(fs, 'usuarios'), s => cb(lista(s)), logErr(onErr));
export async function crearUsuario({ email, pass, nombre, rol, baseId, guardia, permisos }) {
  // Instancia secundaria: crear la cuenta sin cerrar la sesión del administrador
  const sec = initializeApp(firebaseConfig, 'sec-' + Date.now());
  try {
    const a2 = getAuth(sec);
    const c = await createUserWithEmailAndPassword(a2, email.trim(), pass);
    await setDoc(doc(fs, 'usuarios', c.user.uid), { email: email.trim(), nombre, rol, baseId: baseId || null, guardia: guardia || null, activo: true, ...(permisos ? { permisos } : {}), creado: serverTimestamp() });
    await signOut(a2);
  } finally { await deleteApp(sec); }
}
export const updateUsuario = (uid, data) => updateDoc(doc(fs, 'usuarios', uid), data);

/* ---------- autoridades a dar de alta (lista de trabajo del administrador) ---------- */
export const watchPrevistos = (cb, onErr) => onSnapshot(collection(fs, 'previstos'), s => cb(lista(s)), logErr(onErr));
export async function importarPrevistos(items) {
  const b = writeBatch(fs);
  items.forEach(it => b.set(doc(collection(fs, 'previstos')), it));
  await b.commit();
}
export const deletePrevisto = id => deleteDoc(doc(fs, 'previstos', id));

/* ---------- padrón ---------- */
export const watchPadron = (cb, onErr) => onSnapshot(collection(fs, 'padron'), s => cb(lista(s)), logErr(onErr));
// Datos de salud del padrón (grupo y factor, alergias): colección aparte que sólo ve la Mesa
export const watchPadronSalud = (cb, onErr) => onSnapshot(collection(fs, 'padronSalud'), s => cb(Object.fromEntries(s.docs.map(d => [d.id, d.data()]))), logErr(onErr));
const datosSalud = (x, por) => ({ gs: String(x.gs || '').slice(0, 4), alergias: String(x.alergias || '').slice(0, 120), baseId: x.baseId, por: por || '', act: serverTimestamp() });
export const saveSalud = (pid, x, por) => setDoc(doc(fs, 'padronSalud', pid), datosSalud(x, por));
export async function importarSalud(lista_, por) {
  for (let i = 0; i < lista_.length; i += 400) {
    const b = writeBatch(fs);
    lista_.slice(i, i + 400).forEach(x => b.set(doc(fs, 'padronSalud', x.id), datosSalud(x, por)));
    await b.commit();
  }
}
export const deleteSalud = pid => deleteDoc(doc(fs, 'padronSalud', pid));
export const watchPadronDni = (cb, onErr) => onSnapshot(collection(fs, 'padronDni'), s => { const m = {}; s.docs.forEach(d => m[d.id] = d.data().dni); cb(m); }, logErr(onErr));

// Copia liviana en UN documento: el celular del efectivo lee 1 documento en vez de cientos
const pubRef = () => doc(fs, 'publico', 'padron');
const entradaPub = (p, dni) => [p.nombre, p.baseId, dni.slice(-3), p.guardia || ''];
export const watchPadronPublico = (cb, onErr) => onSnapshot(pubRef(), s => {
  const l = s.exists() ? (s.data().lista || {}) : {};
  cb(Object.entries(l).map(([id, [nombre, baseId, dniFin, guardia]]) => ({ id, nombre, nombreBusq: norm(nombre), baseId, dniFin, guardia: guardia || '', activo: true })));
}, logErr(onErr));
export async function reconstruirPublico(padron) {
  const l = {}; padron.filter(p => p.activo !== false).forEach(p => l[p.id] = [p.nombre, p.baseId, p.dniFin, p.guardia || '']);
  await setDoc(pubRef(), { lista: l, act: serverTimestamp() });
}

function datosPersona({ dni, nombre, baseId, guardia, cargo }) {
  return { nombre, nombreBusq: norm(nombre), baseId, guardia: guardia || '', cargo: cargo || '', dniFin: soloDigitos(dni).slice(-3), activo: true, act: serverTimestamp() };
}
export async function savePersona(p, idAnterior) {
  const dni = soloDigitos(p.dni);
  const id = await personaId(dni);
  const b = writeBatch(fs);
  if (idAnterior && idAnterior !== id) { b.delete(doc(fs, 'padron', idAnterior)); b.delete(doc(fs, 'padronDni', idAnterior)); }
  b.set(doc(fs, 'padron', id), datosPersona({ ...p, dni }));
  b.set(doc(fs, 'padronDni', id), { dni });
  const l = { [id]: entradaPub(p, dni) };
  if (idAnterior && idAnterior !== id) l[idAnterior] = deleteField();
  b.set(pubRef(), { lista: l }, { merge: true });
  await b.commit();
  return id;
}
export async function importarPadron(personas, progreso) {
  for (let i = 0; i < personas.length; i += 200) {
    const b = writeBatch(fs); const l = {};
    for (const p of personas.slice(i, i + 200)) {
      const dni = soloDigitos(p.dni); const id = p.id || await personaId(dni);
      b.set(doc(fs, 'padron', id), datosPersona({ ...p, dni }));
      b.set(doc(fs, 'padronDni', id), { dni });
      l[id] = entradaPub(p, dni);
    }
    b.set(pubRef(), { lista: l }, { merge: true });
    await b.commit();
    progreso && progreso(Math.min(personas.length, i + 200));
  }
}
export async function deletePersona(id) {
  const b = writeBatch(fs);
  b.delete(doc(fs, 'padron', id)); b.delete(doc(fs, 'padronDni', id));
  b.set(pubRef(), { lista: { [id]: deleteField() } }, { merge: true });
  await b.commit();
}

/* ---------- eventos ---------- */
const fixEv = e => ({ ...e, inicio: fecha(e.inicio) || new Date(), cierre: fecha(e.cierre), citacion: e.citacion ? new Date(e.citacion) : null });
export const watchEventos = (cb, onErr) => onSnapshot(query(collection(fs, 'eventos'), orderBy('inicio', 'desc')), s => cb(lista(s).map(fixEv)), logErr(onErr));
export const watchEvento = (id, cb, onErr) => onSnapshot(doc(fs, 'eventos', id), s => cb(s.exists() ? fixEv({ id: s.id, ...s.data({ serverTimestamps: 'estimate' }) }) : null), logErr(onErr));
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codigo = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), x => ABC[x % ABC.length]).join('');
export async function crearEvento(d) {
  for (let i = 0; i < 6; i++) {
    const ref = doc(fs, 'eventos', codigo());
    if ((await getDoc(ref)).exists()) continue;
    await setDoc(ref, { categoria: d.categoria || 'operativo', tipo: d.tipo, nombre: d.nombre, baseId: d.baseId, baseNombre: d.baseNombre, creadoPor: d.creadoPor, whatsapp: d.whatsapp || '',
      instructor: d.instructor || '', lugar: d.lugar || '', horas: d.horas || null, estado: 'abierto', inicio: serverTimestamp(), cierre: null, ...(d.extra || {}) });
    return ref.id;
  }
  throw new Error('No se pudo generar el código del evento');
}
export const setWhatsappEvento = (id, whatsapp) => updateDoc(doc(fs, 'eventos', id), { whatsapp });
// Borra el evento con todos sus registros, reportes y asignaciones (sólo Administrador)
export async function borrarEvento(eid, progreso) {
  let total = 0;
  for (const sub of ['registros', 'reportes', 'asignaciones', 'movilEstado', 'bitacora', 'estadia', 'sinPadron', 'capas', 'ingresos', 'equipo', 'respaldos', 'nominas']) {
    const snap = await getDocs(collection(fs, 'eventos', eid, sub));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const b = writeBatch(fs);
      snap.docs.slice(i, i + 400).forEach(d => b.delete(d.ref));
      await b.commit(); total += Math.min(400, snap.docs.length - i); progreso && progreso(total);
    }
  }
  await deleteDoc(doc(fs, 'eventos', eid));
}
// Deja constancia de quién borró un evento (lo lee el Administrador)
export const registrarBorrado = (x, uid) => setDoc(doc(collection(fs, 'borrados')), { ...x, uid, hora: serverTimestamp() });
export const setEstadoEvento = (id, estado, resumen) => updateDoc(doc(fs, 'eventos', id), { estado, cierre: estado === 'cerrado' ? serverTimestamp() : null, ...(resumen ? { resumen } : {}) });
export const setResumenEvento = (id, resumen) => updateDoc(doc(fs, 'eventos', id), { resumen });
/* ---------- operativos por turnos: salida que da la Mesa y reingreso del efectivo ---------- */
export async function setTurnos(eid, lista, por) {
  for (let i = 0; i < lista.length; i += 400) {
    const b = writeBatch(fs);
    lista.slice(i, i + 400).forEach(x => b.set(doc(fs, 'eventos', eid, 'estadia', x.pid), { turnos: x.turnos, por: por || '', hora: serverTimestamp() }));
    await b.commit();
  }
}
const ingresosDe = docs => { const m = {}; docs.forEach(d => { const x = d.data({ serverTimestamps: 'estimate' }); const h = fecha(x.hora)?.getTime() || Date.now(); (m[x.pid] = m[x.pid] || []).push(h); }); return m; };
export const watchIngresos = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'ingresos'), s => cb(ingresosDe(s.docs)), logErr(onErr));
export const reingresar = (eid, pid, por) => escribir(setDoc(doc(collection(fs, 'eventos', eid, 'ingresos')), { pid, hora: serverTimestamp(), porId: por?.id || null, porNombre: por?.nombre || null }));

export const editarEvento = (id, data) => updateDoc(doc(fs, 'eventos', id), data);
// Lee todo un evento de una vez (para recalcular estadísticas de eventos viejos)
export async function leerEventoCompleto(eid) {
  const [r, p, a, m, e, ing] = await Promise.all(['registros', 'reportes', 'asignaciones', 'movilEstado', 'estadia', 'ingresos'].map(c => getDocs(collection(fs, 'eventos', eid, c)).catch(() => ({ docs: [] }))));
  const conHora = d => { const x = d.data(); return { id: d.id, ...x, hora: fecha(x.hora) || new Date(), respHora: fecha(x.respHora) }; };
  return { regs: r.docs.map(conHora), reps: p.docs.map(conHora), asig: Object.fromEntries(a.docs.map(d => [d.id, d.data()])), movEst: Object.fromEntries(m.docs.map(d => [d.id, d.data()])), estadia: conIngresos(Object.fromEntries(e.docs.map(d => [d.id, d.data()])), ingresosDe(ing.docs)) };
}

/* ---------- registros ---------- */
export const watchRegistros = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'registros'), { includeMetadataChanges: true }, s => {
  cb(s.docs.map(d => { const r = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, ...r, hora: fecha(r.hora) || new Date(), pendiente: d.metadata.hasPendingWrites }; }));
}, logErr(onErr));

// personas: [{id,nombre,baseId,baseNombre}] · por: {id,nombre}
// extra = {movilId, movilNombre, choferId}
export async function registrar(eid, personas, por, extra = {}) {
  const res = await Promise.all(personas.map(p => escribir(setDoc(doc(fs, 'eventos', eid, 'registros', p.id), {
    nombre: p.nombre, baseId: p.baseId, baseNombre: p.baseNombre || '',
    movilId: extra.movilId || '', movilNombre: extra.movilNombre || '', chofer: !!extra.choferId && extra.choferId === p.id,
    hora: serverTimestamp(), porId: por?.id || null, porNombre: por?.nombre || null,
    ...(p.sinPadron ? { sinPadron: true } : {}),
    ...(p.externo ? { externo: true, institucion: p.institucion || '', dependencia: p.dependencia || '', cargo: p.cargo || '' } : {}),
    ...(p.cargo && !p.externo ? { cargo: String(p.cargo).slice(0, 60) } : {}),
    ...(p.conInstitucion ? { conInstitucion: true, institucion: p.institucion || '', dependencia: p.dependencia || '' } : {}),
    ...(extra.movilTipo ? { movilTipo: extra.movilTipo } : {}),
  }))));
  // Quien no figura en el padrón: su DNI queda aparte, sólo visible para la Mesa
  await Promise.all(personas.filter((p, i) => (p.sinPadron || p.externo) && p.dni && res[i] !== 'error' && !res[i]?.code).map(p => escribir(setDoc(doc(fs, 'eventos', eid, 'sinPadron', p.id), {
    dni: soloDigitos(p.dni), nombre: p.nombre, baseId: p.baseId, guardia: p.guardia || '', hora: serverTimestamp(),
    ...(p.externo ? { externo: true, institucion: p.institucion || '', dependencia: p.dependencia || '', cargo: p.cargo || '' } : {}),
  }))));
  return personas.map((p, i) => {
    const r = res[i];
    if (r === 'ok') return { id: p.id, ok: true };
    if (r === 'pendiente') return { id: p.id, ok: true, pendiente: true };
    return { id: p.id, ok: false, duplicado: String(r?.code || '').includes('permission-denied'), error: r?.message };
  });
}
export const borrarRegistro = (eid, pid) => deleteDoc(doc(fs, 'eventos', eid, 'registros', pid));
// Datos (con DNI) de los que se registraron sin estar en el padrón · sólo la Mesa
export const watchSinPadron = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'sinPadron'), s => cb(Object.fromEntries(s.docs.map(d => [d.id, d.data()]))), logErr(onErr));

/* ---------- sectores y tareas ---------- */
export const watchAsignaciones = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'asignaciones'), s => cb(s.docs.map(d => { const r = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, ...r, hora: fecha(r.hora) || new Date() }; })), logErr(onErr));
// a = {sector, tarea, det} · si sector y tarea vienen vacíos se quita la asignación
export async function asignar(eid, pids, a, por) {
  const b = writeBatch(fs); const quitar = !a.sector && !a.tarea && !a.punto;
  pids.forEach(pid => { const ref = doc(fs, 'eventos', eid, 'asignaciones', pid); quitar ? b.delete(ref) : b.set(ref, { sector: a.sector || '', tarea: a.tarea || '', det: a.det || {}, punto: a.punto || null, por: por || '', hora: serverTimestamp() }); });
  await escribir(b.commit());
}
export const setSectoresEvento = (eid, sectores) => updateDoc(doc(fs, 'eventos', eid), { sectores });

/* ---------- reportes de campo ---------- */
const fixRep = d => { const r = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, ...r, hora: fecha(r.hora) || new Date(), respHora: fecha(r.respHora), pendiente: d.metadata.hasPendingWrites }; };
export const watchReportes = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'reportes'), { includeMetadataChanges: true }, s => cb(s.docs.map(fixRep)), logErr(onErr));
export function watchMisReportes(eid, cb, onErr) {
  const uid = auth.currentUser?.uid; if (!uid) { cb([]); return () => {}; }
  return onSnapshot(query(collection(fs, 'eventos', eid, 'reportes'), where('uid', '==', uid)), { includeMetadataChanges: true }, s => cb(s.docs.map(fixRep)), logErr(onErr));
}
// r: {autorId, autorNombre, autorBaseId, tipo, triage, pacientes, texto, lugar, geo}
export async function enviarReporte(eid, r) {
  const res = await escribir(setDoc(doc(collection(fs, 'eventos', eid, 'reportes')), {
    uid: auth.currentUser.uid, autorId: r.autorId, autorNombre: r.autorNombre, autorBaseId: r.autorBaseId || '',
    tipo: r.tipo, triage: r.triage || '', pacientes: r.pacientes ?? null, texto: r.texto || '', lugar: r.lugar || '', geo: r.geo || null,
    hora: serverTimestamp(), estado: 'nuevo',
  }));
  if (res === 'ok') return { ok: true };
  if (res === 'pendiente') return { ok: true, pendiente: true };
  throw res;
}
// Borrar un reporte (sólo Administrador, Director y Sub Director, según las reglas)
export const borrarReporte = (eid, rid) => deleteDoc(doc(fs, 'eventos', eid, 'reportes', rid));
export const actualizarReporte = (eid, rid, data) => updateDoc(doc(fs, 'eventos', eid, 'reportes', rid), { ...data, ...(data.respuesta !== undefined || data.estado ? { respHora: serverTimestamp() } : {}) });

/* ---------- móviles (padrón por base) ---------- */
export const watchMoviles = (cb, onErr) => onSnapshot(collection(fs, 'moviles'), s => cb(lista(s)), logErr(onErr));
export async function saveMovil(m) {
  const data = { nombre: m.nombre, baseId: m.baseId, tipo: m.tipo || '', patente: m.patente || '', modelo: m.modelo || '', estado: m.estado || 'en_servicio' };
  if (m.id) { await updateDoc(doc(fs, 'moviles', m.id), data); return m.id; }
  const ref = doc(collection(fs, 'moviles')); await setDoc(ref, data); return ref.id;
}
export const deleteMovil = id => deleteDoc(doc(fs, 'moviles', id));
export async function importarMoviles(lista_) {
  const b = writeBatch(fs);
  lista_.forEach(m => b.set(m.id ? doc(fs, 'moviles', m.id) : doc(collection(fs, 'moviles')), { nombre: m.nombre, baseId: m.baseId, tipo: m.tipo || '', patente: m.patente || '', modelo: m.modelo || '', estado: m.estado || 'en_servicio' }));
  await b.commit();
}
/* estado de cada móvil dentro de un evento (operativo / fuera de servicio / en base) */
export const watchMovilEstado = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'movilEstado'), s => cb(Object.fromEntries(s.docs.map(d => [d.id, d.data()]))), logErr(onErr));
export const setMovilEstado = (eid, mid, estado, por) => setDoc(doc(fs, 'eventos', eid, 'movilEstado', mid), { estado, por: por || '', hora: serverTimestamp() }, { merge: true });
// La Mesa arma dotaciones: [{ mid, data: { nombre, baseId, tipo, dotacion: [pid], chofer, orden } }] (se combina con lo que había)
export async function setMovilesMesa(eid, cambios, por) {
  const b = writeBatch(fs);
  cambios.forEach(c => b.set(doc(fs, 'eventos', eid, 'movilEstado', c.mid), { ...c.data, por: por || '', hora: serverTimestamp() }, { merge: true }));
  await b.commit();
}

/* ---------- bitácora (notas y acciones de la Mesa) ---------- */
export const watchBitacora = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'bitacora'), s => cb(s.docs.map(d => { const r = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, ...r, hora: fecha(r.hora) || new Date() }; })), logErr(onErr));
export const addBitacora = (eid, e) => escribir(setDoc(doc(collection(fs, 'eventos', eid, 'bitacora')), { tipo: e.tipo, texto: String(e.texto || '').slice(0, 500), por: e.por || '', hora: serverTimestamp() }));
export const borrarBitacora = (eid, id) => deleteDoc(doc(fs, 'eventos', eid, 'bitacora', id));

/* ---------- despliegues: días de cada efectivo (salida y regreso) ---------- */
// eventos/{eid}/estadia/{pid} = { periodos: [{salida:'AAAA-MM-DD', regreso:'AAAA-MM-DD'|null}], por, hora }
export const watchEstadia = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'estadia'), s => cb(Object.fromEntries(s.docs.map(d => [d.id, d.data()]))), logErr(onErr));
export async function setEstadias(eid, lista, por) {
  for (let i = 0; i < lista.length; i += 400) {
    const b = writeBatch(fs);
    lista.slice(i, i + 400).forEach(x => b.set(doc(fs, 'eventos', eid, 'estadia', x.pid), { periodos: x.periodos, por: por || '', hora: serverTimestamp() }));
    await b.commit();
  }
}

/* ---------- capas del mapa (recorridos KML/GPX y ubicaciones) · sólo la Mesa ---------- */
export const watchCapas = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'capas'), s => cb(s.docs.map(d => { const r = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, ...r, hora: fecha(r.hora) || new Date() }; })), logErr(onErr));
export const addCapa = (eid, c) => setDoc(doc(collection(fs, 'eventos', eid, 'capas')), { ...c, hora: serverTimestamp() });
export const borrarCapa = (eid, id) => deleteDoc(doc(fs, 'eventos', eid, 'capas', id));

/* ---------- equipamiento por operativo ---------- */
export const watchCatalogo = (cb, onErr) => onSnapshot(collection(fs, 'equipos'), s => cb(Object.fromEntries(s.docs.map(d => [d.id, d.data().items || []]))), logErr(onErr));
export const setCatalogo = (baseId, items, por) => setDoc(doc(fs, 'equipos', baseId), { items, por: por || '', hora: serverTimestamp() });
export const watchEquipo = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'equipo'), s => cb(s.docs.map(d => { const x = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, ...x, hora: fecha(x.hora)?.getTime() || Date.now() }; })), logErr(onErr));
export async function addEquipo(eid, lista, por) {
  const b = writeBatch(fs);
  lista.forEach(x => b.set(doc(collection(fs, 'eventos', eid, 'equipo')), { pid: x.pid, efNombre: x.efNombre, baseId: x.baseId || '', tipo: x.tipo, detalle: x.detalle || '', estado: 'entregado', hora: serverTimestamp(), devuelto: null, por: por || '' }));
  await b.commit();
}
// El efectivo declara lo que lleva (la Mesa lo valida)
export async function declararEquipo(eid, ef, lista) {
  let res = 'ok';
  for (const x of lista) { const r = await escribir(setDoc(doc(collection(fs, 'eventos', eid, 'equipo')), { pid: ef.pid, efNombre: ef.nombre, baseId: ef.baseId || '', tipo: x.tipo, detalle: x.detalle || '', estado: 'declarado', hora: serverTimestamp() })); if (r && r !== 'ok' && r.code) res = r; }
  return res;
}
export const updEquipo = (eid, id, data) => updateDoc(doc(fs, 'eventos', eid, 'equipo', id), data);
export const borrarEquipo = (eid, id) => deleteDoc(doc(fs, 'eventos', eid, 'equipo', id));
/* ---------- respaldo fijo al cerrar ---------- */
/* ---------- nóminas para autoridades (despliegues, una por relevo) ---------- */
export const watchNominas = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'nominas'), s => cb(s.docs.map(d => ({ id: d.id, ...d.data(), creado: fecha(d.data().creado), act: fecha(d.data().act) }))), logErr(onErr));
export async function saveNomina(eid, n, por) {
  const { id, creado, act, ...datos } = n;
  if (id) { await updateDoc(doc(fs, 'eventos', eid, 'nominas', id), { ...datos, por: por || '', act: serverTimestamp() }); return id; }
  const ref = doc(collection(fs, 'eventos', eid, 'nominas')); await setDoc(ref, { ...datos, por: por || '', creado: serverTimestamp(), act: serverTimestamp() }); return ref.id;
}
export const borrarNomina = (eid, id) => deleteDoc(doc(fs, 'eventos', eid, 'nominas', id));
export const addRespaldo = (eid, json, por) => setDoc(doc(collection(fs, 'eventos', eid, 'respaldos')), { json, tam: json.length, por: por || '', hora: serverTimestamp() });
