// Capa de datos con Firebase (Auth + Firestore)
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import { firebaseConfig } from './config.js';
import { norm, personaId, soloDigitos } from './util.js';
import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, signInAnonymously, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp, writeBatch, deleteField } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

export const demo = false;
const lista = s => s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
const fecha = v => v?.toDate ? v.toDate() : (v instanceof Date ? v : null);
const logErr = (onErr) => e => { console.error(e); onErr && onErr(e); };

/* ---------- sesión ---------- */
export function onAuth(cb) {
  let unPerfil = null;
  return onAuthStateChanged(auth, u => {
    if (unPerfil) { unPerfil(); unPerfil = null; }
    if (!u || u.isAnonymous) { cb(null); return; }
    unPerfil = onSnapshot(doc(fs, 'usuarios', u.uid), s => {
      const d = s.exists() ? s.data() : null;
      if (!d || d.activo === false) cb({ sinPerfil: true, uid: u.uid, email: u.email });
      else cb({ uid: u.uid, email: u.email, ...d });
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

/* ---------- bases ---------- */
export const watchBases = (cb, onErr) => onSnapshot(query(collection(fs, 'bases'), orderBy('nombre')), s => cb(lista(s)), logErr(onErr));
export async function saveBase({ id, nombre }) {
  if (id) return updateDoc(doc(fs, 'bases', id), { nombre });
  const ref = doc(collection(fs, 'bases'));
  await setDoc(ref, { nombre });
  return ref.id;
}
export const deleteBase = id => deleteDoc(doc(fs, 'bases', id));

/* ---------- usuarios (director / jefes) ---------- */
export const watchUsuarios = (cb, onErr) => onSnapshot(collection(fs, 'usuarios'), s => cb(lista(s)), logErr(onErr));
export async function crearUsuario({ email, pass, nombre, rol, baseId }) {
  // Se usa una instancia secundaria para no cerrar la sesión del director
  const sec = initializeApp(firebaseConfig, 'sec-' + Date.now());
  try {
    const a2 = getAuth(sec);
    const c = await createUserWithEmailAndPassword(a2, email.trim(), pass);
    await setDoc(doc(fs, 'usuarios', c.user.uid), { email: email.trim(), nombre, rol, baseId: baseId || null, activo: true, creado: serverTimestamp() });
    await signOut(a2);
  } finally { await deleteApp(sec); }
}
export const updateUsuario = (uid, data) => updateDoc(doc(fs, 'usuarios', uid), data);

/* ---------- padrón ---------- */
export const watchPadron = (cb, onErr) => onSnapshot(collection(fs, 'padron'), s => cb(lista(s)), logErr(onErr));
export const watchPadronDni = (cb, onErr) => onSnapshot(collection(fs, 'padronDni'), s => { const m = {}; s.docs.forEach(d => m[d.id] = d.data().dni); cb(m); }, logErr(onErr));

// Copia liviana del padrón en UN solo documento: el celular del efectivo lee 1 documento en vez de 500
const pubRef = () => doc(fs, 'publico', 'padron');
export const watchPadronPublico = (cb, onErr) => onSnapshot(pubRef(), s => {
  const l = s.exists() ? (s.data().lista || {}) : {};
  cb(Object.entries(l).map(([id, [nombre, baseId, dniFin]]) => ({ id, nombre, nombreBusq: norm(nombre), baseId, dniFin, activo: true })));
}, logErr(onErr));
export async function reconstruirPublico(padron) {
  const lista = {}; padron.filter(p => p.activo !== false).forEach(p => lista[p.id] = [p.nombre, p.baseId, p.dniFin]);
  await setDoc(pubRef(), { lista, act: serverTimestamp() });
}

function datosPersona({ dni, nombre, baseId }) {
  return { nombre, nombreBusq: norm(nombre), baseId, dniFin: soloDigitos(dni).slice(-3), activo: true, act: serverTimestamp() };
}
export async function savePersona(p, idAnterior) {
  const dni = soloDigitos(p.dni);
  const id = await personaId(dni);
  const b = writeBatch(fs);
  if (idAnterior && idAnterior !== id) { b.delete(doc(fs, 'padron', idAnterior)); b.delete(doc(fs, 'padronDni', idAnterior)); }
  b.set(doc(fs, 'padron', id), datosPersona({ ...p, dni }));
  b.set(doc(fs, 'padronDni', id), { dni });
  const l = { [id]: [p.nombre, p.baseId, dni.slice(-3)] };
  if (idAnterior && idAnterior !== id) l[idAnterior] = deleteField();
  b.set(pubRef(), { lista: l }, { merge: true });
  await b.commit();
  return id;
}
export async function importarPadron(personas, progreso) {
  // personas: [{dni,nombre,baseId}] · 200 por lote (2 escrituras c/u)
  let hechos = 0;
  for (let i = 0; i < personas.length; i += 200) {
    const b = writeBatch(fs); const l = {};
    for (const p of personas.slice(i, i + 200)) {
      const dni = soloDigitos(p.dni); const id = p.id || await personaId(dni);
      b.set(doc(fs, 'padron', id), datosPersona({ ...p, dni }));
      b.set(doc(fs, 'padronDni', id), { dni });
      l[id] = [p.nombre, p.baseId, dni.slice(-3)];
    }
    b.set(pubRef(), { lista: l }, { merge: true });
    await b.commit();
    hechos = Math.min(personas.length, i + 200); progreso && progreso(hechos);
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
    await setDoc(ref, { tipo: d.tipo, nombre: d.nombre, baseId: d.baseId, baseNombre: d.baseNombre, creadoPor: d.creadoPor, estado: 'abierto', inicio: serverTimestamp(), cierre: null });
    return ref.id;
  }
  throw new Error('No se pudo generar el código del evento');
}
export const setEstadoEvento = (id, estado) => updateDoc(doc(fs, 'eventos', id), { estado, cierre: estado === 'cerrado' ? serverTimestamp() : null });

/* ---------- registros ---------- */
export const watchRegistros = (eid, cb, onErr) => onSnapshot(collection(fs, 'eventos', eid, 'registros'), { includeMetadataChanges: true }, s => {
  cb(s.docs.map(d => { const r = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, ...r, hora: fecha(r.hora) || new Date(), pendiente: d.metadata.hasPendingWrites }; }));
}, logErr(onErr));

const espera = ms => new Promise(r => setTimeout(() => r('pendiente'), ms));
// personas: [{id,nombre,baseId,baseNombre}] · por: {id,nombre}
export async function registrar(eid, personas, por) {
  const res = await Promise.all(personas.map(p => {
    const w = setDoc(doc(fs, 'eventos', eid, 'registros', p.id), {
      nombre: p.nombre, baseId: p.baseId, baseNombre: p.baseNombre || '',
      hora: serverTimestamp(), porId: por?.id || null, porNombre: por?.nombre || null,
    }).then(() => 'ok', e => e);
    // Sin señal: Firestore guarda la escritura y la envía cuando vuelve la conexión
    return Promise.race([w, espera(navigator.onLine ? 15000 : 2500)]);
  }));
  return personas.map((p, i) => {
    const r = res[i];
    if (r === 'ok') return { id: p.id, ok: true };
    if (r === 'pendiente') return { id: p.id, ok: true, pendiente: true };
    const dup = String(r?.code || '').includes('permission-denied');
    return { id: p.id, ok: false, duplicado: dup, error: r?.message };
  });
}
export const borrarRegistro = (eid, pid) => deleteDoc(doc(fs, 'eventos', eid, 'registros', pid));
