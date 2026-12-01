// Capa de datos con Firebase (Auth + Firestore)
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import { firebaseConfig } from './config.js';
import { norm, personaId, soloDigitos } from './util.js';
import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, signInAnonymously, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, orderBy, serverTimestamp, writeBatch, deleteField, getDocs } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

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
  if (!auth.currentUser) await signInAnonymously(auth);
  return auth.currentUser;
}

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
export async function crearUsuario({ email, pass, nombre, rol, baseId, guardia }) {
  // Instancia secundaria: crear la cuenta sin cerrar la sesión del administrador
  const sec = initializeApp(firebaseConfig, 'sec-' + Date.now());
  try {
    const a2 = getAuth(sec);
    const c = await createUserWithEmailAndPassword(a2, email.trim(), pass);
    await setDoc(doc(fs, 'usuarios', c.user.uid), { email: email.trim(), nombre, rol, baseId: baseId || null, guardia: guardia || null, activo: true, creado: serverTimestamp() });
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
const fixEv = e => ({ ...e, inicio: fecha(e.inicio) || new Date(), cierre: fecha(e.cierre) });
export const watchEventos = (cb, onErr) => onSnapshot(query(collection(fs, 'eventos'), orderBy('inicio', 'desc')), s => cb(lista(s).map(fixEv)), logErr(onErr));
export const watchEvento = (id, cb, onErr) => onSnapshot(doc(fs, 'eventos', id), s => cb(s.exists() ? fixEv({ id: s.id, ...s.data({ serverTimestamps: 'estimate' }) }) : null), logErr(onErr));
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codigo = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), x => ABC[x % ABC.length]).join('');
export async function crearEvento(d) {
  for (let i = 0; i < 6; i++) {
    const ref = doc(fs, 'eventos', codigo());
    if ((await getDoc(ref)).exists()) continue;
    await setDoc(ref, { tipo: d.tipo, nombre: d.nombre, baseId: d.baseId, baseNombre: d.baseNombre, creadoPor: d.creadoPor, whatsapp: d.whatsapp || '', estado: 'abierto', inicio: serverTimestamp(), cierre: null });
    return ref.id;
  }
  throw new Error('No se pudo generar el código del evento');
}
export const setWhatsappEvento = (id, whatsapp) => updateDoc(doc(fs, 'eventos', id), { whatsapp });
// Borra el evento con todos sus registros, reportes y asignaciones (sólo Administrador)
export async function borrarEvento(eid, progreso) {
  let total = 0;
  for (const sub of ['registros', 'reportes', 'asignaciones']) {
    const snap = await getDocs(collection(fs, 'eventos', eid, sub));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const b = writeBatch(fs);
      snap.docs.slice(i, i + 400).forEach(d => b.delete(d.ref));
      await b.commit(); total += Math.min(400, snap.docs.length - i); progreso && progreso(total);
    }
  }
  await deleteDoc(doc(fs, 'eventos', eid));
}
export const setEstadoEvento = (id, estado) => updateDoc(doc(fs, 'eventos', id), { estado, cierre: estado === 'cerrado' ? serverTimestamp() : null });

/* ---------- registros ---------- */
export const watchRegistros = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'registros'), { includeMetadataChanges: true }, s => {
  cb(s.docs.map(d => { const r = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, ...r, hora: fecha(r.hora) || new Date(), pendiente: d.metadata.hasPendingWrites }; }));
}, logErr(onErr));

// personas: [{id,nombre,baseId,baseNombre}] · por: {id,nombre}
export async function registrar(eid, personas, por) {
  const res = await Promise.all(personas.map(p => escribir(setDoc(doc(fs, 'eventos', eid, 'registros', p.id), {
    nombre: p.nombre, baseId: p.baseId, baseNombre: p.baseNombre || '',
    hora: serverTimestamp(), porId: por?.id || null, porNombre: por?.nombre || null,
  }))));
  return personas.map((p, i) => {
    const r = res[i];
    if (r === 'ok') return { id: p.id, ok: true };
    if (r === 'pendiente') return { id: p.id, ok: true, pendiente: true };
    return { id: p.id, ok: false, duplicado: String(r?.code || '').includes('permission-denied'), error: r?.message };
  });
}
export const borrarRegistro = (eid, pid) => deleteDoc(doc(fs, 'eventos', eid, 'registros', pid));

/* ---------- sectores y tareas ---------- */
export const watchAsignaciones = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'asignaciones'), s => cb(s.docs.map(d => { const r = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, ...r, hora: fecha(r.hora) || new Date() }; })), logErr(onErr));
// a = {sector, tarea, det} · si sector y tarea vienen vacíos se quita la asignación
export async function asignar(eid, pids, a, por) {
  const b = writeBatch(fs); const quitar = !a.sector && !a.tarea;
  pids.forEach(pid => { const ref = doc(fs, 'eventos', eid, 'asignaciones', pid); quitar ? b.delete(ref) : b.set(ref, { sector: a.sector || '', tarea: a.tarea || '', det: a.det || {}, por: por || '', hora: serverTimestamp() }); });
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
export const actualizarReporte = (eid, rid, data) => updateDoc(doc(fs, 'eventos', eid, 'reportes', rid), { ...data, ...(data.respuesta !== undefined || data.estado ? { respHora: serverTimestamp() } : {}) });
