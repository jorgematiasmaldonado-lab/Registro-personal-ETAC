// Pantalla del efectivo: registro en el operativo y reportes a la Mesa de Comando
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import { TIPOS_EQUIPO, txtEq } from './equipo.js';
import db from './db.js';
import { aplicarMoviles, INSTITUCIONES, etiquetaInst, linkComoLlegar, linkMapa, fmtCoord, $, esc, norm, ic, credit, avatar, colorBase, coincide, personaId, soloDigitos, hora, toast, modal, errorMsg, TIPOS_REPORTE, TRIAGE, FRASES_REPORTE, tipoRep, triageDe, waLink, fmtWA, registrarSW, puedeInstalar, instalarApp, alCambiarInstalable, diasEntre, isoDia, fecha, turnosDe, presente, conIngresos, puedeReingresar } from './util.js';

import { imprimirConstancias } from './informes.js';

registrarSW();
// Evento: el del link, o el último usado (cuando se abre la app instalada)
const ULT_KEY = 'etac_ultimo_evento';
const eidLink = (new URLSearchParams(location.search).get('e') || '').toUpperCase();
const eid = eidLink || localStorage.getItem(ULT_KEY) || '';
if (eidLink) localStorage.setItem(ULT_KEY, eidLink);
const app = $('#app');
const YO_KEY = 'etac_yo';
// Modo campo: una autoridad de la Mesa entra a la pantalla del efectivo para enviar reportes
const PARAMS = new URLSearchParams(location.search);
const CAMPO = PARAMS.get('campo') === '1';
const CAMPO_YO = PARAMS.get('yo') || '';
let modoCampo = false;
/* ---------- efectivos que no figuran en el padrón ---------- */
// Se guardan en este celular sin DNI (el DNI sólo viaja a la Mesa al registrarse)
const SP_KEY = 'etac_sin_padron';
const guardarExtra = () => { try { localStorage.setItem(SP_KEY, JSON.stringify(Object.values(st.extra).map(({ id, nombre, baseId, guardia, externo, institucion, dependencia, cargo }) => ({ id, nombre, baseId, guardia, externo, institucion, dependencia, cargo })).slice(-40))); } catch {} };
// Padrón público + los agregados a mano + los registrados en el evento sin padrón
function armarPmap() {
  const m = Object.fromEntries(st.padron.map(x => [x.id, x]));
  Object.values(st.regs || {}).forEach(r => { if (!m[r.id] && (r.sinPadron || r.externo)) m[r.id] = { id: r.id, nombre: r.nombre, baseId: r.baseId, nombreBusq: norm(r.nombre), sinPadron: !!r.sinPadron, externo: !!r.externo, institucion: r.institucion || '', dependencia: r.dependencia || '' }; });
  Object.values(st.extra).forEach(p => { if (!m[p.id] || m[p.id].sinPadron || m[p.id].externo) m[p.id] = { ...m[p.id], ...p, nombreBusq: norm(p.nombre) }; });
  st.pmap = m;
}
const limpiar = t => String(t || '').replace(/\s+/g, ' ').trim();
function modalSinPadron(paraCompanero) {
  const bases = st.bases.slice().sort((a, b) => a.nombre.localeCompare(b.nombre));
  const baseDef = paraCompanero ? st.yo?.baseId : '';
  const m = modal(`<h2>${paraCompanero ? 'Agregar compañero' : 'Registrarme sin estar en el padrón'}</h2>
    <div class="small muted mt8">${paraCompanero ? 'Para un compañero que no aparece en la lista.' : 'Completá tus datos.'} La Mesa de Comando lo va a ver marcado como “sin padrón”.</div>
    <label class="field"><span class="label">DNI</span><input class="input" id="spdni" inputmode="numeric" maxlength="11" placeholder="Sin puntos" style="font-size:19px;letter-spacing:.05em"></label>
    <label class="field"><span class="label">Apellido y nombre</span><input class="input" id="spnom" maxlength="80" autocapitalize="characters" placeholder="Ej: PÉREZ JUAN CARLOS"></label>
    <label class="field"><span class="label">Base</span><select class="input" id="spbase"><option value="">Elegí la base…</option>${bases.map(b => `<option value="${esc(b.id)}" ${b.id === baseDef ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select></label>
    <div class="label mt16">Guardia <span class="muted2">(opcional)</span></div><div class="chips mt8" id="spg">${['A', 'B', 'C'].map(g => `<button class="chip" data-g="${g}" style="padding:9px 18px">${g}</button>`).join('')}</div>
    <div id="sperr" class="small mt12" style="color:#f87171"></div>
    <button class="btn red big block mt16" id="spok">${paraCompanero ? 'Agregar y marcar' : 'Continuar'}</button>`);
  let guardia = '';
  $('#spg', m.el).onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; guardia = guardia === b.dataset.g ? '' : b.dataset.g; m.el.querySelectorAll('#spg .chip').forEach(c => c.classList.toggle('on', c.dataset.g === guardia)); };
  $('#spok', m.el).onclick = async () => {
    const dni = soloDigitos($('#spdni', m.el).value), nombre = limpiar($('#spnom', m.el).value).toUpperCase(), baseId = $('#spbase', m.el).value;
    const err = t => { $('#sperr', m.el).textContent = t; };
    if (dni.length < 7 || dni.length > 9) return err('Escribí el DNI completo, sin puntos.');
    if (nombre.length < 4 || !nombre.includes(' ')) return err('Escribí apellido y nombre.');
    if (!baseId) return err('Elegí la base.');
    const id = await personaId(dni);
    const enPadron = st.padron.find(x => x.id === id);
    m.close();
    if (!enPadron) { st.extra[id] = { id, nombre, baseId, guardia, dni, sinPadron: true }; guardarExtra(); armarPmap(); }
    else toast(`Ese DNI ya figura en el padrón: ${esc(enPadron.nombre)}`, 'info');
    if (paraCompanero) { if (id !== st.yo.id && !st.regs[id]) st.sel.add(id); st.q2 = ''; render(); }
    else setYo(id);
  };
}

const st = {
  ev: undefined, bases: [], padron: [], pmap: {}, regs: {}, reps: [], cargado: { ev: false, padron: false, regs: false, bases: false },
  paso: 'buscar', q: '', q2: '', yo: null, sel: new Set(), enviando: false, resultado: null, noSoyYo: false,
  rep: null, unMis: null, asig: {}, asigCargada: false, est: {}, ing: {}, eq: [], eqForm: [], eqAbierto: false,
  extra: {},   // personas que no figuran en el padrón (agregadas a mano en este celular)
  moviles: [], movil: null, chofer: null, verOtrasBases: false,
};
try { (JSON.parse(localStorage.getItem(SP_KEY) || '[]') || []).forEach(p => { if (p?.id) st.extra[p.id] = { ...p, sinPadron: !p.externo }; }); } catch {}
// Móvil que vale para un registrado (lo que cargó + lo que corrigió la Mesa)
const regEf = id => st.regs[id] ? aplicarMoviles([st.regs[id]], st.movEst || {})[0] : {};
const esCap = () => st.ev?.categoria === 'capacitacion';
const SIN_MOVIL = '_sin';
const miAsig = () => st.yo ? st.asig[st.yo.id] : null;
function tarjetaAsignacion() {
  const a = miAsig();
  if (!a) return `<div class="card mt12 small muted" style="padding:12px 14px">${ic.pin(15)} Todavía no tenés sector asignado. Esperá indicaciones de la Mesa de Comando.</div>`;
  return `<div class="card mt12" id="miasig" style="padding:14px 16px;border-color:#1e3a8a;background:linear-gradient(135deg,#0f1d3d,#141417)">
    <div class="label" style="color:#93c5fd">${ic.pin(14)} Tu asignación</div>
    ${a.sector ? `<div class="bb mt8" style="font-size:22px">${esc(a.sector)}</div>` : ''}
    ${a.tarea ? `<div class="mt8" style="font-size:16px">Tarea: <b>${esc(a.tarea)}</b></div>` : ''}
    ${a.punto ? `<div class="mt12" style="padding:10px 12px;border-radius:12px;background:rgba(56,189,248,.12);border:1px solid #0369a1">
      <div class="b" style="color:#7dd3fc">📍 Punto de trabajo${a.punto.nombre ? ': ' + esc(a.punto.nombre) : ''}</div><div class="xs muted mt8" style="margin-top:3px">${esc(fmtCoord(a.punto))}</div>
      <div class="row mt8" style="gap:8px"><a class="btn red sm" target="_blank" rel="noopener" href="${linkComoLlegar(a.punto)}">Cómo llegar</a><a class="btn ghost sm" target="_blank" rel="noopener" href="${linkMapa(a.punto)}">Ver en el mapa</a><button class="btn ghost sm" data-copiar="${esc(fmtCoord(a.punto))}">Copiar</button></div></div>` : ''}
    <div class="xs muted mt8">Asignado ${hora(a.hora)} hs${a.por ? ' por ' + esc(a.por) : ''}</div></div>`;
}

const baseNombre = id => id === 'ext' ? 'Otra institución' : st.bases.find(b => b.id === id)?.nombre || '—';
const col = id => colorBase(st.bases, id);
const listo = () => Object.values(st.cargado).every(Boolean);
const abierto = () => st.ev?.estado === 'abierto';

function evBanner() {
  const e = st.ev; const ab = abierto();
  const cap = esCap(), des = e.categoria === 'despliegue';
  return `<div class="evbanner ${ab ? '' : 'cerrado'}" style="${cap ? 'background:linear-gradient(150deg,#13285a,#0f1d3d);border-color:#1e3a8a' : des ? 'background:linear-gradient(150deg,#3a2806,#1c1405);border-color:#854d0e' : ''}">
    <div class="row xs bb" style="letter-spacing:.08em;color:${cap ? '#93c5fd' : des ? '#fcd34d' : ab ? '#ff6b62' : 'var(--m)'}">${cap ? ic.users(16) : ic.fire(16)} ${des ? 'DESPLIEGUE · ' : ''}${esc(e.tipo.toUpperCase())}
      <span class="right live ${ab ? '' : 'off'}"><i></i>${ab ? 'ABIERTO' : 'CERRADO'}</span></div>
    <div class="bb" style="font-size:19px;margin-top:6px">${esc(e.nombre)}</div>
    <div class="small" style="color:${cap ? '#bcd0ff' : '#c9a9a6'};margin-top:4px">${cap ? `Instructor/a: ${esc(e.instructor || '—')} · ${esc(e.lugar || 'Base ' + e.baseNombre)} · ${hora(e.inicio)} hs` : des ? `En representación de ETAC · A cargo: ${esc(e.responsable?.nombre || '—')}${ab && e.salida ? ` · día ${diasEntre(e.salida, isoDia(new Date()))}` : ''}${(e.relevo || 1) > 1 ? ` · relevo ${e.relevo}` : ''}` : `Convocado por Base ${esc(e.baseNombre)} · ${hora(e.inicio)} hs`}</div>
  </div>`;
}
const bannerRed = () => navigator.onLine ? '' : `<div class="demo-banner" style="background:#3b2a05">${ic.wifi()} Sin conexión · lo que envíes queda guardado y sale solo al volver la señal</div>`;
const botonInstalar = () => puedeInstalar() ? `<button class="btn ghost block mt16" data-instalar>${ic.dl()} Instalar la app en el celular</button><div class="xs muted mt8" style="text-align:center">Así abre aunque no haya señal en el operativo.</div>` : '';
const marco = inner => `${bannerRed()}<div class="reg"><img class="logo" src="assets/etac.png" alt="ETAC">${inner}</div>${credit()}`;
function pantallaCodigo(msg = '') {
  app.innerHTML = marco(`<div class="card pad mt20"><div class="bb" style="font-size:22px">Ingresá al operativo</div>
    <div class="muted small mt8">Escaneá el QR del evento con la cámara, o escribí el código de 6 letras que te pasó el jefe a cargo.</div>
    <input class="input mt16" id="cod" maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="Ej: LC7K2Q" style="text-transform:uppercase;letter-spacing:.2em;font-weight:800;font-size:22px;text-align:center">
    <div class="small mt8" style="color:#f87171">${msg}</div>
    <button class="btn red big block mt12" id="codok">Entrar</button></div>${botonInstalar()}`);
  const ir = () => { const c = $('#cod').value.trim().toUpperCase(); if (c.length >= 4) location.href = 'registro.html?e=' + encodeURIComponent(c); };
  $('#codok').onclick = ir; $('#cod').onkeydown = e => { if (e.key === 'Enter') ir(); };
  app.onclick = e => { if (e.target.closest('[data-instalar]')) instalarApp(); };
}
/* ---------- VERSIÓN DE PRUEBA: conexión en iPhone ----------
   Si Firebase rechaza la lectura por permisos, se crea una sesión anónima nueva y se reintenta una vez.
   Si vuelve a fallar, se muestra un código de diagnóstico para mandar por WhatsApp. */
const VERSION_APP = 'etac-v32';
let yaFallo = false;
function navegadorDe() {
  const ua = navigator.userAgent || '';
  if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) return 'app instalada';
  if (/CriOS/.test(ua)) return 'Chrome'; if (/FxiOS/.test(ua)) return 'Firefox'; if (/EdgiOS/.test(ua)) return 'Edge';
  if (db.ES_IOS && !/Safari\//.test(ua)) return 'navegador interno (WhatsApp u otra app)';
  if (/Android/.test(ua)) return 'Android ' + (/Chrome\//.test(ua) ? 'Chrome' : 'navegador');
  return /Safari\//.test(ua) && !/Chrome/.test(ua) ? 'Safari' : 'otro';
}
function codigoDiag(paso, e) {
  const ua = navigator.userAgent || ''; const ios = ua.match(/OS (\d+)_(\d+)/);
  return [VERSION_APP + ' prueba', ios ? `iOS ${ios[1]}.${ios[2]}` : (ua.match(/Android [\d.]+/)?.[0] || 'otro sistema'), navegadorDe(),
    'caché ' + (db.diag?.cache || '?'), 'sesión ' + (db.diag?.sesion || '?') + (db.hayUsuario?.() ? '' : ' (sin usuario)'), 'token ' + (db.diag?.token || '-'),
    'paso ' + paso, 'error ' + (e?.code || e?.message || '?'), navigator.onLine ? 'con señal' : 'sin señal', 'evento ' + (eid || '-')].join(' · ');
}
async function falloPrueba(e) {
  if (yaFallo) return; yaFallo = true;
  const permisos = String(e?.code || '').includes('permission-denied');
  let n = 0; try { n = +sessionStorage.getItem('etac_reint') || 0; } catch {}
  if (permisos && n < 1) {
    try { sessionStorage.setItem('etac_reint', String(n + 1)); } catch {}
    app.innerHTML = marco(`<div class="card pad mt20" style="text-align:center"><div class="spinner"></div><div class="muted mt12">Reconectando con el operativo…</div></div>`);
    try { await db.reiniciarSesion(); } catch {}
    location.reload(); return;
  }
  pantallaFallo('lectura', e);
}
function pantallaFallo(paso, e) {
  const cod = codigoDiag(paso, e);
  const interno = navegadorDe().startsWith('navegador interno');
  const url = location.href;
  const safari = 'x-safari-' + url;
  app.innerHTML = marco(`<div class="card pad mt20"><div class="bb" style="font-size:22px">No se pudo conectar con el operativo</div>
    <div class="muted small mt8">El teléfono no pudo iniciar la conexión segura. El código del evento está bien: no hace falta volver a escribirlo.</div>
    <button class="btn red big block mt16" data-reint>Reintentar</button>
    ${db.ES_IOS && navegadorDe() !== 'Safari' ? `<a class="btn ghost block mt12" href="${esc(safari)}" style="text-align:center">Abrir en Safari</a>` : ''}
    ${interno ? '<div class="xs muted mt8">Si estás en WhatsApp: tocá los tres puntos o el ícono de compartir y elegí <b>Abrir en Safari</b>.</div>' : ''}
    <button class="btn ghost block mt12" data-copl>Copiar link</button>
    <div class="label mt20">Código de diagnóstico</div>
    <div class="card pad mt8 xs" style="font-family:ui-monospace,monospace;word-break:break-word;user-select:all">${esc(cod)}</div>
    <a class="btn ghost block mt12" style="text-align:center;border-color:#15803d;color:#86efac" target="_blank" href="https://wa.me/?text=${encodeURIComponent('Diagnóstico app ETAC: ' + cod)}">Enviar diagnóstico por WhatsApp</a></div>`);
  app.onclick = async ev => {
    if (ev.target.closest('[data-reint]')) { try { sessionStorage.removeItem('etac_reint'); } catch {} try { await db.reiniciarSesion(); } catch {} location.reload(); }
    if (ev.target.closest('[data-copl]')) { try { await navigator.clipboard.writeText(url); toast('Link copiado'); } catch { prompt('Copiá el link:', url); } }
  };
}
function marcaPrueba() {
  if (document.getElementById('marcaPrueba')) return;
  const d = document.createElement('div'); d.id = 'marcaPrueba'; d.textContent = 'VERSIÓN DE PRUEBA';
  d.style.cssText = 'position:fixed;left:10px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:60;background:#a16207;color:#fff;font:800 11px system-ui;letter-spacing:.06em;padding:5px 9px;border-radius:999px;pointer-events:none';
  document.body.appendChild(d);
}
function pantallaError(titulo, texto) {
  app.innerHTML = marco(`<div class="card pad mt20" style="text-align:center"><div class="bb" style="font-size:22px">${titulo}</div><div class="muted mt8">${texto}</div></div>`);
}
// Operativo: si ya vino otro día (tiene salida o pasaron 8 h), puede registrar un nuevo ingreso
const opTurnos = () => !esCap() && st.ev?.categoria !== 'despliegue';
const reingresable = pid => { const r = st.regs[pid]; return !!r && opTurnos() && abierto() && puedeReingresar(r, conIngresos(st.est, st.ing)); };
function infoReingreso(pid) {
  const r = st.regs[pid], u = turnosDe(r, conIngresos(st.est, st.ing)).at(-1);
  return u.hasta ? `<span style="color:#c4b5fd">Salió el ${fecha(new Date(u.hasta)).slice(0, 5)} ${hora(new Date(u.hasta))} · tocá para registrar nuevo ingreso</span>`
    : `<span style="color:#c4b5fd">Ingresó el ${fecha(new Date(u.desde)).slice(0, 5)} ${hora(new Date(u.desde))} · ¿volvió? tocá para registrar nuevo ingreso</span>`;
}
function regInfo(pid) {
  const r = st.regs[pid]; if (!r) return '';
  if (reingresable(pid)) return infoReingreso(pid);
  const por = r.porId === pid ? 'él/ella mismo/a' : (r.porNombre || 'Mesa de Comando');
  return `Ya registrado por ${esc(por.split(',')[0])} · ${hora(r.hora)}`;
}
const subPersona = p => p.externo ? esc(etiquetaInst(p)) : `Base ${esc(baseNombre(p.baseId))}${p.guardia ? ' · Guardia ' + esc(p.guardia) : ''} · ${p.sinPadron ? 'sin padrón' : 'DNI ***' + esc(p.dniFin)}`;

function filaPersona(p, { modo = 'buscar', marcado = false } = {}) {
  const reg = !!st.regs[p.id];
  if (modo === 'buscar') {
    const sub = reg ? `<span style="color:#4ade80">${regInfo(p.id)}</span>` : `${p.guardia ? 'Guardia ' + esc(p.guardia) + ' · ' : ''}${p.sinPadron ? '<span style="color:#fcd34d">Sin padrón</span>' : 'DNI ***' + esc(p.dniFin)}`;
    return `<button class="item" data-pid="${p.id}">${avatar(p.nombre, col(p.baseId))}
      <div class="grow"><div class="b ellipsis">${esc(p.nombre)}</div><div class="xs muted">${sub}</div></div>
      <span class="chip xs" style="padding:4px 10px;border-color:${col(p.baseId)}66;color:${col(p.baseId)}">${esc(baseNombre(p.baseId))}</span></button>`;
  }
  const bloq = reg && !reingresable(p.id);
  return `<button class="item ${bloq ? 'dis' : ''}" data-comp="${p.id}" ${bloq ? 'disabled' : ''}>
    <div class="check ${bloq ? 'done' : marcado ? 'on' : ''}">${bloq ? ic.check('#22c55e', 15) : marcado ? ic.check('#fff', 15) : ''}</div>
    <div class="grow"><div class="b ellipsis" style="font-size:14.5px">${esc(p.nombre)}</div><div class="xs muted">${reg ? `<span style="color:#4ade80">${regInfo(p.id)}</span>` : subPersona(p)}</div></div></button>`;
}

async function buscar(q, excluir = new Set()) {
  const d = soloDigitos(q);
  if (d.length >= 7 && d.length === q.replace(/[\s.]/g, '').length) {
    const id = await personaId(d);
    return st.pmap[id] && !excluir.has(id) ? [st.pmap[id]] : [];
  }
  if (q.trim().length < 2) return [];
  return Object.values(st.pmap).filter(p => !excluir.has(p.id) && coincide(p.nombreBusq || norm(p.nombre), q)).sort((a, b) => a.nombre.localeCompare(b.nombre)).slice(0, 25);
}

/* ---------- paso 1: ¿quién sos? ---------- */
function pasoBuscar() {
  const guardado = !st.noSoyYo && st.pmap[localStorage.getItem(YO_KEY)];
  if (guardado) {
    return `${evBanner()}<div class="bb mt24" style="font-size:24px">¿Sos vos?</div>
      <div class="card mt12" style="overflow:hidden">${filaPersona(guardado)}</div>
      <button class="btn red big block mt16" data-soy="${guardado.id}">Sí, soy yo</button>
      <button class="btn ghost block mt12" data-nosoy>No, soy otra persona</button>`;
  }
  return `${evBanner()}<div class="bb mt24" style="font-size:24px">Registrate en el operativo</div>
    <div class="small muted mt8">Escribí tu apellido o tu DNI completo</div>
    <div class="search mt16">${ic.search(20)}<input id="q" class="input" autocomplete="off" autocapitalize="off" placeholder="Ej: Pérez o 30418456" value="${esc(st.q)}"></div>
    <div id="res" class="mt12"></div>
    <button class="btn ghost block mt16" data-externo style="border-color:#854d0e;color:#fcd34d">No soy de ETAC · soy de otra institución</button>
    <div class="xs muted mt8" style="text-align:center">Bomberos Voluntarios, PPMF, Defensa Civil, Policía, Salud u otra</div>${botonInstalar()}`;
}
async function pintarResultados() {
  const box = $('#res'); if (!box) return;
  const q = st.q;
  const r = await buscar(q);
  if (q !== st.q) return;
  if (!q.trim()) { box.innerHTML = ''; return; }
  if (!r.length) {
    box.innerHTML = `<div class="card pad small muted">${soloDigitos(q).length >= 7 ? 'No encontramos ese DNI en el padrón.' : q.trim().length < 2 ? 'Seguí escribiendo…' : 'No hay coincidencias.'}</div>${q.trim().length >= 2 ? botonSinPadron() : ''}`;
    return;
  }
  box.innerHTML = `<div class="card list" style="overflow:hidden">${r.slice(0, 8).map(p => filaPersona(p)).join('')}</div>${r.length > 8 ? `<div class="xs muted mt8">Hay más resultados, seguí escribiendo…</div>` : ''}${botonSinPadron()}`;
}

/* ---------- personal de otras instituciones (Bomberos, PPMF, Defensa Civil…) ---------- */
function modalExterno(paraCompanero) {
  const base = paraCompanero ? (st.yo?.externo ? st.yo : st.conInst) : null;
  let inst = base?.institucion || '';
  const otra = inst && !INSTITUCIONES.includes(inst);
  const m = modal(`<h2>${paraCompanero ? 'Agregar compañero' : 'Soy de otra institución'}</h2>
    <div class="small muted mt8">Para personal que no es de ETAC y viene a colaborar.</div>
    <div class="label mt16">Institución</div><div class="chips mt8" id="exi">${[...INSTITUCIONES, 'Otra'].map(t => `<button class="chip ${(t === 'Otra' ? otra : inst === t) ? 'on' : ''}" data-i="${esc(t)}" style="padding:9px 14px">${esc(t)}</button>`).join('')}</div>
    <label class="field ${otra ? '' : 'hide'}" id="exotraw"><span class="label">¿Cuál?</span><input class="input" id="exotra" maxlength="60" placeholder="Ej: Cruz Roja" value="${esc(otra ? inst : '')}"></label>
    <label class="field"><span class="label">Cuartel / dependencia</span><input class="input" id="exdep" maxlength="80" placeholder="Ej: BBVV Bialet Massé" value="${esc(base?.dependencia || '')}"></label>
    <label class="field"><span class="label">DNI</span><input class="input" id="exdni" inputmode="numeric" maxlength="11" placeholder="Sin puntos" style="font-size:19px;letter-spacing:.05em"></label>
    <label class="field"><span class="label">Apellido y nombre</span><input class="input" id="exnom" maxlength="80" autocapitalize="characters" placeholder="Ej: PÉREZ JUAN"></label>
    <label class="field"><span class="label">Cargo o grado <span class="muted2">(opcional)</span></span><input class="input" id="excar" maxlength="40" placeholder="Ej: Bombero, Cabo, Brigadista"></label>
    <div id="exerr" class="small mt12" style="color:#f87171"></div>
    <button class="btn red big block mt16" id="exok">${paraCompanero ? 'Agregar y marcar' : 'Continuar'}</button>`);
  $('#exi', m.el).onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; m.el.querySelectorAll('#exi .chip').forEach(c => c.classList.toggle('on', c === b)); inst = b.dataset.i === 'Otra' ? '' : b.dataset.i; $('#exotraw', m.el).classList.toggle('hide', b.dataset.i !== 'Otra'); if (b.dataset.i === 'Otra') $('#exotra', m.el).focus(); };
  $('#exok', m.el).onclick = async () => {
    const err = t => { $('#exerr', m.el).textContent = t; };
    const esOtra = !$('#exotraw', m.el).classList.contains('hide');
    const institucion = esOtra ? limpiar($('#exotra', m.el).value) : inst;
    const dependencia = limpiar($('#exdep', m.el).value), dni = soloDigitos($('#exdni', m.el).value), nombre = limpiar($('#exnom', m.el).value).toUpperCase(), cargo = limpiar($('#excar', m.el).value);
    if (!institucion) return err(esOtra ? 'Escribí el nombre de la institución.' : 'Elegí la institución.');
    if (!dependencia) return err('Escribí el cuartel o la dependencia.');
    if (dni.length < 7 || dni.length > 9) return err('Escribí el DNI completo, sin puntos.');
    if (nombre.length < 4 || !nombre.includes(' ')) return err('Escribí apellido y nombre.');
    const id = await personaId(dni);
    if (st.padron.find(x => x.id === id)) {
      // Es personal de ETAC que hoy viene con otra institución
      m.close(); toast('Figurás en el padrón de ETAC: quedás registrado como personal de ETAC que viene con ' + esc(institucion) + '.', 'info', 7000);
      if (paraCompanero) { if (!st.regs[id] && id !== st.yo.id) st.sel.add(id); if (!st.conInst) st.conInst = { institucion, dependencia }; render(); } else setYo(id, { institucion, dependencia });
      return;
    }
    st.extra[id] = { id, nombre, baseId: 'ext', guardia: '', dni, externo: true, sinPadron: false, institucion, dependencia, cargo }; guardarExtra(); armarPmap();
    m.close();
    if (paraCompanero) { if (id !== st.yo.id && !st.regs[id]) st.sel.add(id); st.q2 = ''; render(); }
    else setYo(id);
  };
}

const botonSinPadron = () => `<button class="btn ghost block mt12" data-sinpadron style="border-style:dashed">No figuro en la lista · registrarme igual</button>`;

/* ---------- paso 2: compañeros ---------- */
function totalARegistrar() { return (st.regs[st.yo.id] ? 0 : 1) + [...st.sel].filter(id => !st.regs[id]).length; }
function tarjetaYo(cambiar = true) {
  const yo = st.yo; const yaReg = !!st.regs[yo.id];
  return `<div class="card mt16" style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-color:#14532d;background:rgba(22,163,74,.12)">
      ${avatar(yo.nombre, col(yo.baseId))}<div class="grow"><div class="bb ellipsis">${esc(yo.nombre)}</div>
      <div class="xs" style="color:#9fd6b0">${yaReg ? regInfo(yo.id) : subPersona(yo)}</div>${yaReg && st.regs[yo.id].conInstitucion ? `<div class="xs" style="color:#fcd34d;margin-top:2px">Con ${esc(etiquetaInst(st.regs[yo.id]))}</div>` : ''}${yaReg && regEf(yo.id).movilNombre ? `<div class="xs" style="color:#bfdbfe;margin-top:2px">🚒 ${esc(regEf(yo.id).movilNombre)}${regEf(yo.id).chofer ? ' · chofer' : ''}</div>` : ''}</div>
      ${cambiar ? `<button class="xs muted" data-cambiar style="text-decoration:underline">Cambiar</button>` : ''}</div>`;
}
function bloqueConInst() {
  if (st.yo?.externo || st.regs[st.yo?.id] || esCap()) return '';
  return st.conInst ? `<div class="card mt12" style="padding:12px 14px;border-color:#854d0e;background:rgba(161,98,7,.15)"><div class="row" style="gap:10px"><div class="grow"><div class="b" style="color:#fcd34d">Hoy venís con ${esc(st.conInst.institucion)}</div><div class="xs muted">${esc(st.conInst.dependencia)} · no suma a tu ficha de ETAC</div></div><button class="xs muted" data-coninst style="text-decoration:underline">cambiar</button><button class="xs muted" data-coninst-quitar style="text-decoration:underline">quitar</button></div></div>`
    : `<button class="btn ghost block mt12" data-coninst style="border-color:#854d0e;color:#fcd34d;font-size:14.5px">Hoy vengo con otra institución (Bomberos, PPMF…)</button>`;
}
function modalConInst() {
  let inst = st.conInst?.institucion || '';
  const otra = inst && !INSTITUCIONES.includes(inst);
  const m = modal(`<h2>Hoy vengo con otra institución</h2><div class="small muted mt8">Seguís figurando como personal de ETAC, pero este operativo no suma a tu ficha de ETAC. Vale para todo el grupo que registres ahora.</div>
    <div class="label mt16">Institución</div><div class="chips mt8" id="cii">${[...INSTITUCIONES, 'Otra'].map(t => `<button class="chip ${(t === 'Otra' ? otra : inst === t) ? 'on' : ''}" data-i="${esc(t)}" style="padding:9px 14px">${esc(t)}</button>`).join('')}</div>
    <label class="field ${otra ? '' : 'hide'}" id="ciotraw"><span class="label">¿Cuál?</span><input class="input" id="ciotra" maxlength="60" value="${esc(otra ? inst : '')}"></label>
    <label class="field"><span class="label">Cuartel / dependencia</span><input class="input" id="cidep" maxlength="80" placeholder="Ej: BBVV Bialet Massé" value="${esc(st.conInst?.dependencia || '')}"></label>
    <div id="cierr" class="small mt12" style="color:#f87171"></div><button class="btn red big block mt16" id="ciok">Listo</button>`);
  $('#cii', m.el).onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; m.el.querySelectorAll('#cii .chip').forEach(c => c.classList.toggle('on', c === b)); inst = b.dataset.i === 'Otra' ? '' : b.dataset.i; $('#ciotraw', m.el).classList.toggle('hide', b.dataset.i !== 'Otra'); };
  $('#ciok', m.el).onclick = () => {
    const esOtra = !$('#ciotraw', m.el).classList.contains('hide');
    const institucion = esOtra ? limpiar($('#ciotra', m.el).value) : inst, dependencia = limpiar($('#cidep', m.el).value);
    if (!institucion) return $('#cierr', m.el).textContent = 'Elegí la institución.';
    if (!dependencia) return $('#cierr', m.el).textContent = 'Escribí el cuartel o la dependencia.';
    st.conInst = { institucion, dependencia }; m.close(); render();
  };
}
function pasoGrupo() {
  return `${evBanner()}${tarjetaYo()}${bloqueConInst()}
    <div class="bb mt24" style="font-size:19px">¿Viniste con compañeros?</div>${esCap() ? '' : '<div class="xs muted" style="margin-top:2px">Marcá a toda la dotación de tu móvil. En el paso siguiente elegís el móvil y el chofer.</div>'}
    <div class="small muted" style="margin-top:4px">Marcalos y los registrás a todos juntos. Si no, tocá el botón de abajo.</div>
    <div class="search mt12">${ic.search(18)}<input id="q2" class="input" style="font-size:15px;padding-top:10px;padding-bottom:10px" autocomplete="off" placeholder="Buscar compañero (cualquier base)" value="${esc(st.q2)}"></div>
    <div id="comp" class="mt12"></div>
    <button class="btn ghost block mt12" data-comp-sin style="border-style:dashed">${ic.plus(16)} Agregar compañero que no está en la lista</button>
    <div class="stick">${st.regs[st.yo.id] ? `<button class="btn ghost block" data-mio style="margin-bottom:10px">${ic.back()} Volver</button>` : ''}<button class="btn red big block" id="enviar"></button></div>`;
}
async function pintarCompaneros() {
  const box = $('#comp'); if (!box) return;
  const ex = new Set([st.yo.id]);
  let lista;
  if (st.q2.trim()) {
    lista = await buscar(st.q2, ex);
    if (!lista.length) { box.innerHTML = `<div class="card pad small muted">Sin coincidencias.</div>`; actualizarBoton(); return; }
  } else {
    const marcados = [...st.sel].map(id => st.pmap[id]).filter(Boolean);
    const mismaG = p => (p.guardia && p.guardia === st.yo.guardia) ? 0 : 1;
    const misma = Object.values(st.pmap).filter(p => p.baseId === st.yo.baseId && !ex.has(p.id) && !st.sel.has(p.id))
      .sort((a, b) => (!!st.regs[a.id] - !!st.regs[b.id]) || (mismaG(a) - mismaG(b)) || a.nombre.localeCompare(b.nombre));
    lista = [...marcados, ...misma].slice(0, 60);
  }
  const titulo = st.q2.trim() ? '' : `<div class="label" style="margin:2px 0 8px">${st.sel.size ? 'Marcados y ' : ''}Base ${esc(baseNombre(st.yo.baseId))}${st.yo.guardia ? ' · primero Guardia ' + esc(st.yo.guardia) : ''}</div>`;
  box.innerHTML = titulo + `<div class="card list" style="overflow:hidden">${lista.map(p => filaPersona(p, { modo: 'grupo', marcado: st.sel.has(p.id) })).join('')}</div>`;
  actualizarBoton();
}
function actualizarBoton() {
  const b = $('#enviar'); if (!b) return;
  const n = totalARegistrar();
  b.disabled = st.enviando || n === 0 || !abierto();
  b.innerHTML = st.enviando ? 'Registrando…' : !abierto() ? 'El evento está cerrado' : n === 0 ? 'Marcá a tus compañeros' : esCap() ? `${ic.users()} Registrar ${n} asistente${n > 1 ? 's' : ''}` : `Siguiente: móvil y chofer (${n})`;
}

/* ---------- paso 2b: móvil y chofer (sólo operativos) ---------- */
const grupoARegistrar = () => [st.yo.id, ...st.sel].filter(id => !st.regs[id]);
function dotacionEnEvento(mid) { return Object.values(st.regs).filter(r => r.movilId === mid).length; }
function botonMovil(m) {
  const fuera = m.estado === 'fuera_servicio'; const on = st.movil?.id === m.id; const yaN = dotacionEnEvento(m.id);
  return `<button class="item" data-movil="${m.id}" ${fuera ? 'disabled' : ''} style="${fuera ? 'opacity:.45' : ''}${on ? ';background:rgba(29,78,216,.25);outline:2px solid #3b82f6;outline-offset:-2px' : ''}">
    <div class="check ${on ? 'on' : ''}" style="${on ? 'background:#2563eb;border-color:#2563eb' : ''}">${on ? ic.check('#fff', 15) : ''}</div>
    <div class="grow"><div class="bb" style="font-size:17px">${esc(m.nombre)}</div><div class="xs muted">${esc(m.tipo || '')}${fuera ? ' · Fuera de servicio' : ''}${yaN ? ` · <span style="color:#86efac">ya llegaron ${yaN}</span>` : ''}</div></div>
    ${m.baseId !== st.yo.baseId ? `<span class="xs muted">${esc(baseNombre(m.baseId))}</span>` : ''}</button>`;
}
function pasoMovilExterno() {
  const ids = grupoARegistrar(); const n = ids.length;
  const veh = st.movil && st.movil.id !== SIN_MOVIL ? st.movil.nombre : '';
  return `${evBanner()}<div class="bb mt24" style="font-size:21px">¿En qué vehículo vinieron?</div>
    <div class="small muted" style="margin-top:4px">Escribí la unidad de tu institución, o tocá “Vehículo particular”.</div>
    <input class="input mt12" id="vext" maxlength="60" placeholder="Ej: Unidad 12 BBVV Cosquín" value="${esc(veh)}">
    <div class="card list mt12" style="overflow:hidden"><button class="item" data-movil="${SIN_MOVIL}"><div class="check ${st.movil?.id === SIN_MOVIL ? 'on' : ''}">${st.movil?.id === SIN_MOVIL ? ic.check('#fff', 15) : ''}</div><div class="grow"><b>Vehículo particular / por mis medios</b></div></button></div>
    ${veh ? `<div class="bb mt24" style="font-size:19px">¿Quién maneja?</div>
      <div class="card list mt12" style="overflow:hidden">${ids.map(id => { const p = st.pmap[id]; const on = st.chofer === id; return `<button class="item" data-chofer="${id}"><div class="check ${on ? 'on' : ''}" style="border-radius:50%;${on ? 'background:#2563eb;border-color:#2563eb' : ''}">${on ? ic.check('#fff', 14) : ''}</div><div class="grow b">${esc(p?.nombre || '')}${id === st.yo.id ? ' <span class="xs muted">(yo)</span>' : ''}</div></button>`; }).join('')}
        <button class="item" data-chofer="_otro"><div class="check ${st.chofer === '_otro' ? 'on' : ''}" style="border-radius:50%">${st.chofer === '_otro' ? ic.check('#fff', 14) : ''}</div><div class="grow small muted">Maneja otra persona</div></button></div>` : ''}
    <div class="stick"><button class="btn ghost block" data-volver-grupo style="margin-bottom:10px">${ic.back()} Volver</button><button class="btn red big block" id="enviar2" ${!st.movil || (veh && !st.chofer) || st.enviando ? 'disabled' : ''}>${st.enviando ? 'Registrando…' : !st.movil ? 'Escribí el vehículo' : veh && !st.chofer ? 'Indicá quién maneja' : `${ic.users()} Registrar ${n} persona${n > 1 ? 's' : ''}`}</button></div>`;
}
function modalMovilNuevo() {
  let tipo = 'Simple';
  const m = modal(`<h2>Mi móvil no está en la lista</h2><div class="small muted mt8">Escribí el número. La Mesa lo va a ver como móvil nuevo de Base ${esc(baseNombre(st.yo.baseId))}.</div>
    <label class="field"><span class="label">Número de móvil</span><input class="input" id="mnnum" inputmode="numeric" maxlength="10" placeholder="Ej: 447" style="font-size:20px"></label>
    <div class="label mt16">Tipo</div><div class="chips mt8" id="mntipo">${['Simple', 'Kit', 'Otro'].map(t => `<button class="chip ${t === tipo ? 'on' : ''}" data-t="${t}" style="padding:9px 18px">${t}</button>`).join('')}</div>
    <div id="mnerr" class="small mt12" style="color:#f87171"></div><button class="btn red big block mt16" id="mnok">Usar este móvil</button>`);
  $('#mntipo', m.el).onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; tipo = b.dataset.t; m.el.querySelectorAll('#mntipo .chip').forEach(c => c.classList.toggle('on', c === b)); };
  $('#mnok', m.el).onclick = () => {
    const num = limpiar($('#mnnum', m.el).value).replace(/^m[oó]vil\s*/i, '');
    if (!num || num.length > 10) return $('#mnerr', m.el).textContent = 'Escribí el número del móvil.';
    const nombre = 'Móvil ' + num;
    const ya = st.moviles.find(x => x.baseId === st.yo.baseId && norm(x.nombre) === norm(nombre));
    m.close();
    st.movil = ya && ya.estado !== 'fuera_servicio' ? ya : { id: `nuevo-${st.yo.baseId}-${norm(num).replace(/\s+/g, '')}`, nombre, tipo, nuevo: true, baseId: st.yo.baseId };
    st.chofer = null; render();
  };
}
function pasoMovil() {
  if (st.yo?.externo || st.conInst) return pasoMovilExterno();
  const ids = grupoARegistrar();
  const propios = st.moviles.filter(m => m.baseId === st.yo.baseId).sort((a, b) => (a.estado === 'fuera_servicio') - (b.estado === 'fuera_servicio') || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  const otros = st.moviles.filter(m => m.baseId !== st.yo.baseId && m.estado !== 'fuera_servicio').sort((a, b) => baseNombre(a.baseId).localeCompare(baseNombre(b.baseId)) || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  const sinM = st.movil?.id === SIN_MOVIL;
  const n = ids.length;
  return `${evBanner()}<div class="bb mt24" style="font-size:21px">¿En qué móvil vinieron?</div>
    <div class="small muted" style="margin-top:4px">${n === 1 ? 'Elegí tu móvil.' : `Se registra a los ${n} con el mismo móvil.`}</div>
    <div class="card list mt12" style="overflow:hidden">${propios.map(botonMovil).join('') || `<div class="item small muted">No hay móviles cargados para Base ${esc(baseNombre(st.yo.baseId))}.</div>`}</div>
    ${otros.length ? (st.verOtrasBases || (st.movil && st.movil.baseId && st.movil.baseId !== st.yo.baseId) ? `<div class="label mt16">Móviles de otras bases</div><div class="card list mt8" style="overflow:hidden">${otros.map(botonMovil).join('')}</div>` : `<button class="small muted mt12" data-otras style="text-decoration:underline">Vine en un móvil de otra base</button>`) : ''}
    ${st.movil?.nuevo ? `<div class="card mt12" style="padding:12px 14px;border-color:#2563eb;background:rgba(29,78,216,.18)"><b>${esc(st.movil.nombre)}</b> <span class="xs muted">· ${esc(st.movil.tipo)} · móvil nuevo</span></div>` : ''}
    <button class="btn ghost block mt12" data-movnuevo style="border-style:dashed">Mi móvil no está en la lista</button>
    <div class="card list mt12" style="overflow:hidden"><button class="item" data-movil="${SIN_MOVIL}" style="${sinM ? 'background:rgba(255,255,255,.06);outline:2px solid #71717a;outline-offset:-2px' : ''}"><div class="check ${sinM ? 'on' : ''}">${sinM ? ic.check('#fff', 15) : ''}</div><div class="grow"><b>Vehículo particular / por mis medios</b><div class="xs muted">No vinieron en un móvil de ETAC</div></div></button></div>
    ${st.movil && !sinM ? `<div class="bb mt24" style="font-size:19px">¿Quién maneja el ${esc(st.movil.nombre)}?</div>
      <div class="card list mt12" style="overflow:hidden">${ids.map(id => { const p = st.pmap[id]; const on = st.chofer === id; return `<button class="item" data-chofer="${id}"><div class="check ${on ? 'on' : ''}" style="border-radius:50%;${on ? 'background:#2563eb;border-color:#2563eb' : ''}">${on ? ic.check('#fff', 14) : ''}</div><div class="grow b">${esc(p?.nombre || '')}${id === st.yo.id ? ' <span class="xs muted">(yo)</span>' : ''}</div></button>`; }).join('')}
        <button class="item" data-chofer="_otro"><div class="check ${st.chofer === '_otro' ? 'on' : ''}" style="border-radius:50%">${st.chofer === '_otro' ? ic.check('#fff', 14) : ''}</div><div class="grow small muted">El chofer ya está registrado o no está en esta lista</div></button></div>` : ''}
    <div class="stick"><button class="btn ghost block" data-volver-grupo style="margin-bottom:10px">${ic.back()} Volver</button><button class="btn red big block" id="enviar2" ${!st.movil || (!sinM && !st.chofer) || st.enviando ? 'disabled' : ''}>${st.enviando ? 'Registrando…' : !st.movil ? 'Elegí el móvil' : !sinM && !st.chofer ? 'Indicá quién maneja' : `${ic.users()} Registrar ${n} efectivo${n > 1 ? 's' : ''}`}</button></div>`;
}
function actualizarMovilBtn() {
  const b = $('#enviar2'); if (!b) return; const n = grupoARegistrar().length; const veh = st.movil && st.movil.id !== SIN_MOVIL;
  b.disabled = !st.movil || (veh && !st.chofer) || st.enviando;
  b.innerHTML = !st.movil ? 'Escribí el vehículo' : veh && !st.chofer ? 'Indicá quién maneja' : `${ic.users()} Registrar ${n} persona${n > 1 ? 's' : ''}`;
}
function bindMovil() {
  const vx = $('#vext');
  if (vx) vx.oninput = () => { const t = limpiar(vx.value); const antes = !!(st.movil && st.movil.id !== SIN_MOVIL); st.movil = t ? { id: 'ext-' + norm(t).replace(/\s+/g, '-').slice(0, 40), nombre: t } : null; if (antes !== !!t) { const y = scrollY; render(); scrollTo(0, y); const v = $('#vext'); v.focus(); v.setSelectionRange(v.value.length, v.value.length); } else actualizarMovilBtn(); };
  app.onclick = e => {
    if (bindComunClick(e)) return;
    if (e.target.closest('[data-otras]')) { st.verOtrasBases = true; render(); return; }
    if (e.target.closest('[data-movnuevo]')) { modalMovilNuevo(); return; }
    if (e.target.closest('[data-volver-grupo]')) { irA('grupo'); return; }
    const mv = e.target.closest('[data-movil]'); if (mv && !mv.disabled) { const id = mv.dataset.movil; st.movil = id === SIN_MOVIL ? { id: SIN_MOVIL } : st.moviles.find(m => m.id === id); if (st.movil.id !== SIN_MOVIL && grupoARegistrar().length === 1 && !st.chofer) st.chofer = null; const y = scrollY; render(); scrollTo(0, y); return; }
    const ch = e.target.closest('[data-chofer]'); if (ch) { st.chofer = ch.dataset.chofer; const y = scrollY; render(); scrollTo(0, y); return; }
    if (e.target.closest('#enviar2')) enviar();
  };
}

async function enviar() {
  if (st.enviando) return;
  const ids = grupoARegistrar();
  if (!ids.length) return;
  // Operativo: antes de registrar se elige móvil y chofer
  if (!esCap() && st.paso === 'grupo') { st.movil = null; st.chofer = null; st.verOtrasBases = false; irA('movil'); return; }
  st.enviando = true; actualizarBoton(); if (st.paso === 'movil') render();
  try {
    const personas = ids.map(id => { const p = st.pmap[id]; return { id, nombre: p.nombre, baseId: p.baseId, baseNombre: baseNombre(p.baseId), ...(p.sinPadron ? { sinPadron: true, dni: st.extra[id]?.dni || '', guardia: p.guardia || '' } : {}), ...(p.externo ? { externo: true, baseNombre: p.institucion || 'Otra institución', dni: st.extra[id]?.dni || '', institucion: p.institucion || '', dependencia: p.dependencia || '', cargo: p.cargo || '' } : {}), ...(!p.externo && st.conInst ? { conInstitucion: true, institucion: st.conInst.institucion, dependencia: st.conInst.dependencia } : {}) }; });
    const m = st.movil && st.movil.id !== SIN_MOVIL ? st.movil : null;
    const extra = m ? { movilId: m.id, movilNombre: m.nombre, ...(m.tipo && m.nuevo ? { movilTipo: m.tipo } : {}), choferId: st.chofer && st.chofer !== '_otro' ? st.chofer : '' } : {};
    const res = await db.registrar(eid, personas, { id: st.yo.id, nombre: st.yo.nombre }, extra);
    // Compañeros que vuelven otro día: nuevo ingreso
    const reing = [...st.sel].filter(id => st.regs[id] && reingresable(id));
    for (const id of reing) { const x = await db.reingresar(eid, id, { id: st.yo.id, nombre: st.yo.nombre }); if (!(x && x !== 'ok' && x.code)) { (st.ing[id] = st.ing[id] || []).push(Date.now()); res.push({ id, ok: true, reingreso: true }); } }
    localStorage.setItem(YO_KEY, st.yo.id);
    st.resultado = { res, hora: new Date(), movil: m?.nombre || '' };
    st.paso = 'listo'; st.sel = new Set(); st.q2 = ''; st.movil = null; st.chofer = null;
    render();
  } catch (e) {
    toast(esc(errorMsg(e)), 'err');
  } finally { st.enviando = false; actualizarBoton(); if (st.paso === 'movil') render(); }
}

/* ---------- paso 3: listo ---------- */
function pasoListo() {
  const { res, hora: h } = st.resultado;
  const ok = res.filter(r => r.ok), dup = res.filter(r => r.duplicado), err = res.filter(r => !r.ok && !r.duplicado);
  const pend = ok.some(r => r.pendiente);
  const total = Object.keys(st.regs).length;
  const fila = (r, icono, txt) => `<div class="item" style="padding:10px 14px">${icono}<div class="grow b ellipsis" style="font-size:14px">${esc(st.pmap[r.id]?.nombre || '')}</div><span class="xs muted">${txt}</span></div>`;
  return `
    <div class="okcard" style="${ok.length ? '' : 'background:linear-gradient(160deg,#3f3f46,#27272a)'}">
      <div class="circ">${ok.length ? ic.check('#16a34a', 52) : ic.clock(44)}</div>
      <div class="bb" style="font-size:28px;margin-top:14px">${ok.length ? (pend ? '¡Guardado!' : '¡Registrados!') : 'Sin cambios'}</div>
      <div style="font-size:16px;margin-top:4px;color:#dcfce7">${ok.length} efectivo${ok.length === 1 ? '' : 's'} · ${hora(h)} hs</div>
      ${pend ? `<div class="mt12 small" style="background:rgba(0,0,0,.25);border-radius:10px;padding:8px 12px">${ic.wifi()} Sin señal: se envía solo cuando vuelva la conexión. No cierres esta página.</div>` : ''}
    </div>
    <div class="label mt20">${ic.fire(13)} ${esc(st.ev.tipo)} · ${esc(st.ev.nombre)}${st.resultado.movil ? ' · ' + esc(st.resultado.movil) : ''}</div>
    <div class="card list mt8" style="overflow:hidden">
      ${ok.map(r => fila(r, ic.check('#22c55e', 18), esc(baseNombre(st.pmap[r.id]?.baseId)))).join('')}
      ${dup.map(r => fila(r, ic.check('#9a9aa3', 18), 'ya estaba registrado')).join('')}
      ${err.map(r => fila(r, ic.x(18), 'no se pudo registrar')).join('')}
    </div>
    <div class="small muted mt16" style="text-align:center;line-height:1.5">${esCap() ? `Tu asistencia quedó registrada.<br>Al cerrar la capacitación vas a poder descargar tu constancia.<br><b style="color:#fff">Asistentes: ${total}</b>` : `Ya figurás en la Mesa de Comando.<br>Esperá directivas del jefe a cargo.<br><b style="color:#fff">Total en el operativo: ${total}</b>`}</div>
    ${err.length ? `<button class="btn red block mt16" data-reintentar>Reintentar los que fallaron</button>` : ''}
    <button class="btn ghost block mt16" data-mio>Continuar ${ic.back(16).replace('M15 5l-7 7 7 7', 'M9 5l7 7-7 7')}</button>`;
}

/* ---------- MI OPERATIVO: inicio del efectivo ya registrado ---------- */
const ESTADO_REP = { nuevo: ['Enviado', '#9a9aa3'], visto: ['Visto por la Mesa', '#60a5fa'], resuelto: ['Resuelto', '#22c55e'] };
function filaReporte(r) {
  const t = tipoRep(r.tipo), tr = triageDe(r.triage), [et, ec] = ESTADO_REP[r.estado] || ESTADO_REP.nuevo;
  return `<div class="card mt12" style="padding:12px 14px;border-left:4px solid ${t.c}">
    <div class="row xs"><b style="color:${t.c}">${esc(t.t)}</b>${tr ? `<span class="tag" style="background:${tr.c}">${tr.t.toUpperCase()}</span>` : ''}<span class="muted right">${hora(r.hora)}</span></div>
    <div class="small mt8" style="white-space:pre-wrap">${esc(r.texto)}</div>
    <div class="row xs mt8"><span style="color:${ec};font-weight:700">● ${r.pendiente ? 'Enviando…' : et}</span></div>
    ${r.respuesta ? `<div class="mt8 small" style="background:#0f2a1a;border:1px solid #166534;border-radius:10px;padding:8px 10px"><b style="color:#86efac">Mesa de Comando:</b> ${esc(r.respuesta)}</div>` : ''}
  </div>`;
}
function pasoMioCapacitacion() {
  const cerrado = !abierto();
  return `${evBanner()}${tarjetaYo()}
    <div class="card pad mt16" style="border-color:#1e3a8a;background:linear-gradient(135deg,#0f1d3d,#141417)">
      <div class="label" style="color:#93c5fd">Constancia de asistencia</div>
      ${cerrado ? `<div class="small mt8">La capacitación terminó. Descargá o imprimí tu constancia${st.ev.horas ? ` (${st.ev.horas} h)` : ''}.</div><button class="btn red big block mt16" data-constancia>Descargar mi constancia</button><div class="xs muted mt8" style="text-align:center">En el celular elegí “Guardar como PDF”.</div>`
      : '<div class="small mt8 muted">Tu asistencia quedó registrada. Cuando el instructor cierre la capacitación vas a poder descargar tu constancia desde esta misma pantalla.</div>'}</div>
    ${abierto() ? `<button class="btn ghost block mt16" data-comp-add>${ic.users(18)} Registrar compañeros</button>` : ''}
    ${botonInstalar()}<button class="btn ghost block mt16" data-otro>Ir a otro evento</button>`;
}
function pedirConstancia() {
  const m = modal(`<h2>Tu constancia</h2><div class="small muted mt8">Para que figure tu DNI completo, escribilo acá (se verifica con el padrón y no se guarda).</div>
    <input class="input mt16" id="cdni" inputmode="numeric" maxlength="11" placeholder="DNI sin puntos" style="font-size:20px;letter-spacing:.06em;text-align:center">
    <div id="cerr" class="small mt8" style="color:#f87171"></div>
    <button class="btn red big block mt12" id="cok">Generar constancia</button><button class="btn ghost block mt8" id="csin">Generar sin DNI</button>`);
  const gen = dni => { m.close(); imprimirConstancias(st.ev, [{ id: st.yo.id, nombre: st.yo.nombre, dni, baseNombre: baseNombre(st.yo.baseId), institucion: st.yo.externo ? etiquetaInst(st.yo) : '' }]); };
  $('#cok', m.el).onclick = async () => {
    const d = soloDigitos($('#cdni', m.el).value);
    if (d.length < 7 || await personaId(d) !== st.yo.id) return $('#cerr', m.el).textContent = 'El DNI no coincide con tu ficha del padrón.';
    gen(d.replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
  };
  $('#csin', m.el).onclick = () => gen('');
}
// Operativos por turnos: si la Mesa le dio salida, puede registrar un nuevo ingreso (otra noche / otro día)
function tarjetaSalida() {
  if (esCap() || st.ev?.categoria === 'despliegue' || !st.yo || !st.regs[st.yo.id]) return '';
  const r = st.regs[st.yo.id], e = conIngresos(st.est, st.ing), t = turnosDe(r, e), u = t[t.length - 1];
  if (!u.hasta && abierto() && Date.now() - u.desde >= 8 * 3600000) return `<div class="card pad mt16" style="border-color:#6d28d9;background:linear-gradient(135deg,#1e1033,#141417)">
    <div class="label" style="color:#c4b5fd">¿Volviste hoy?</div>
    <div class="small mt8">Tu último ingreso fue el ${fecha(new Date(u.desde)).slice(0, 5)} a las ${hora(new Date(u.desde))}. Si volviste a este operativo, registrá tu nuevo ingreso.</div>
    <button class="btn big block mt16" data-reingreso style="background:#6d28d9;border-color:#6d28d9" ${st.enviando ? 'disabled' : ''}>${st.enviando ? 'Registrando…' : 'Registrar nuevo ingreso'}</button></div>`;
  if (!u.hasta) return t.length > 1 ? `<div class="card pad mt16 small" style="border-color:#14532d;color:#86efac">● Presente · nuevo ingreso ${fecha(new Date(u.desde)).slice(0, 5)} ${hora(new Date(u.desde))} (turno ${t.length})</div>` : '';
  return `<div class="card pad mt16" style="border-color:#6d28d9;background:linear-gradient(135deg,#1e1033,#141417)">
    <div class="label" style="color:#c4b5fd">Tenés salida</div>
    <div class="small mt8">La Mesa de Comando te dio salida el ${fecha(new Date(u.hasta)).slice(0, 5)} a las ${hora(new Date(u.hasta))}.${abierto() ? ' Si volvés a este operativo, registrá tu nuevo ingreso al llegar.' : ''}</div>
    ${abierto() ? `<button class="btn big block mt16" data-reingreso style="background:#6d28d9;border-color:#6d28d9" ${st.enviando ? 'disabled' : ''}>${st.enviando ? 'Registrando…' : 'Registrar nuevo ingreso'}</button>` : ''}</div>`;
}
// Equipamiento: el efectivo declara lo que lleva y la Mesa lo valida
function tarjetaEquipo() {
  if (esCap() || !st.yo || !st.regs[st.yo.id]) return '';
  leerEqForm();
  const mio = st.eq.filter(x => x.pid === st.yo.id).sort((a, b) => a.hora - b.hora);
  const estado = x => x.estado === 'declarado' ? '<span style="color:#fcd34d">⏳ falta validar</span>' : x.devuelto ? '<span class="muted">devuelto</span>' : '<span style="color:#86efac">✓ registrado</span>';
  const lista = mio.length ? `<div class="mt12">${mio.map(x => `<div class="row small mt8" style="gap:8px"><b class="grow">${esc(txtEq(x))}</b><span class="xs">${estado(x)}</span></div>`).join('')}</div>` : '';
  if (!abierto()) return mio.length ? `<div class="card pad mt16"><div class="label">Mi equipo</div>${lista}</div>` : '';
  const form = st.eqAbierto ? `<div class="chips mt12">${TIPOS_EQUIPO.map(t => `<button class="chip" data-eqt="${esc(t)}" style="padding:6px 12px;font-size:14px">${esc(t)}</button>`).join('')}<button class="chip" data-eqt="" style="padding:6px 12px;font-size:14px">+ Otro</button></div>
      ${st.eqForm.map((f, i) => `<div class="row mt8" style="gap:6px" data-eqfila="${i}">${f.libre ? `<input class="input" data-eqtipo placeholder="Equipo" maxlength="40" value="${esc(f.tipo)}" style="padding:9px 10px;font-size:15px;width:42%">` : `<div class="small b" style="width:42%">${esc(f.tipo)}</div>`}<input class="input grow" data-eqdet placeholder="N° o detalle" maxlength="60" value="${esc(f.detalle)}" style="padding:9px 10px;font-size:15px"><button class="iconbtn" data-eqq="${i}" style="width:34px;height:34px">✕</button></div>`).join('')}
      ${st.eqForm.length ? `<button class="btn big block mt16" data-eqdeclarar style="background:#1d4ed8;border-color:#1d4ed8;color:#fff" ${st.enviando ? 'disabled' : ''}>${st.enviando ? 'Enviando…' : 'Declarar equipo'}</button>` : '<div class="xs muted mt8">Tocá lo que llevás. Si tiene número, escribilo.</div>'}` : '';
  return `<div class="card pad mt16" style="border-color:#1e40af"><div class="row"><div class="label grow" style="color:#93c5fd">${mio.length ? 'Mi equipo' : '¿Llevás equipo?'}</div>${st.eqAbierto ? '' : `<button class="btn ghost sm" data-eqabrir>${mio.length ? '+ Agregar' : 'Declarar'}</button>`}</div>
    <div class="small muted mt8">Chaleco, bolsa de rescate, DEA… Declaralo y la Mesa lo valida.</div>${lista}${form}</div>`;
}
function leerEqForm() { document.querySelectorAll('[data-eqfila]').forEach(el => { const i = +el.dataset.eqfila; if (!st.eqForm[i]) return; const t = el.querySelector('[data-eqtipo]'); if (t) st.eqForm[i].tipo = t.value; st.eqForm[i].detalle = el.querySelector('[data-eqdet]').value; }); }
function pasoMio() {
  if (esCap()) return pasoMioCapacitacion();
  const reps = st.reps.slice().sort((a, b) => b.hora - a.hora);
  return `${evBanner()}${tarjetaYo()}${tarjetaSalida()}${tarjetaAsignacion()}${tarjetaEquipo()}
    ${abierto() ? `<button class="btn red big block mt20" data-reportar>${ic.msg(20)} Enviar reporte a Mesa de Comando</button>
    <div class="row mt12" style="gap:10px"><button class="btn ghost grow" data-urgente style="border-color:#7f1d1d;color:#fca5a5">URGENTE</button><button class="btn ghost grow" data-comp-add>${ic.users(18)} Registrar compañeros</button></div>` : ''}
    <div class="label mt24">Mis reportes (${reps.length})</div>
    ${reps.length ? reps.map(filaReporte).join('') : `<div class="card pad mt12 small muted">Todavía no enviaste reportes. Usalo para avisar una atención, una novedad o pedir recursos.</div>`}
    ${botonInstalar()}${abierto() ? `<button class="btn ghost block mt16" data-otro>Ir a otro evento</button>` : ''}`;
}

/* ---------- REPORTE ---------- */
function pasoReporte() {
  const r = st.rep;
  return `${tarjetaYo(false)}
    <div class="bb mt20" style="font-size:22px">Reporte a Mesa de Comando</div>
    <div class="label mt16">Tipo</div>
    <div class="chips mt8">${TIPOS_REPORTE.map(t => `<button class="chip ${r.tipo === t.id ? 'on' : ''}" data-tipo="${t.id}" style="${r.tipo === t.id ? `background:${t.c};border-color:${t.c}` : ''}">${t.t}</button>`).join('')}</div>
    ${r.tipo === 'atencion' ? `<div class="label mt16">Triage</div>
      <div class="chips mt8">${TRIAGE.map(t => `<button class="chip" data-tri="${t.id}" style="${r.triage === t.id ? `background:${t.c};border-color:${t.c};color:#fff` : `border-color:${t.c}88`}">${t.t}</button>`).join('')}</div>
      <label class="field"><span class="label">Cantidad de pacientes</span><input class="input" id="rpac" type="number" min="1" max="999" inputmode="numeric" value="${r.pacientes ?? ''}" placeholder="1"></label>` : ''}
    <div class="label mt16">${r.tipo === 'urgente' ? '¿Qué pasa? · tocá una o varias' : 'Rápido · tocá una o varias'}</div>
    <div class="chips mt8">${(FRASES_REPORTE[r.tipo] || []).map(f => { const on = r.frases.includes(f); const c = tipoRep(r.tipo).c; return `<button class="chip" data-frase="${esc(f)}" style="padding:10px 14px;font-size:14.5px;${on ? `background:${c};border-color:${c};color:#fff;font-weight:700` : ''}">${on ? ic.check('#fff', 14) + ' ' : ''}${esc(f)}</button>`; }).join('')}</div>
    <label class="field"><span class="label">Detalle <span class="muted2">(opcional${r.tipo === 'urgente' ? '' : ' si marcaste algo arriba'})</span></span><textarea class="input" id="rtxt" rows="3" maxlength="800" placeholder="${r.tipo === 'atencion' ? 'Ej: masculino ~40 años, saturación 92%.' : r.tipo === 'recursos' ? 'Ej: para 8 personas.' : 'Algo más que quieras agregar'}">${esc(r.texto)}</textarea></label>
    <label class="field"><span class="label">Lugar / sector</span><input class="input" id="rlug" maxlength="120" placeholder="Ej: Sector norte, puesto 3" value="${esc(r.lugar)}"></label>
    <button class="btn ghost block mt12" data-gps style="${r.geo ? 'border-color:#166534;color:#86efac' : ''}">${ic.pin()} ${r.geo ? `Ubicación agregada (±${Math.round(r.geo.acc)} m)` : r.buscandoGps ? 'Buscando ubicación…' : r.gpsError ? 'Reintentar ubicación GPS' : 'Agregar mi ubicación GPS'}</button>
    <div id="rerr" class="small mt12" style="color:#f87171"></div>
    <div class="stick"><button class="btn red big block" id="renviar" ${st.enviando ? 'disabled' : ''}>${st.enviando ? 'Enviando…' : ic.msg(20) + ' Enviar a Mesa de Comando'}</button>
    <button class="btn green block mt12" id="rwa" ${st.enviando ? 'disabled' : ''}>${ic.share()} Enviar por WhatsApp${st.ev.whatsapp ? ' a la Mesa' : ''}</button>
    <div class="xs muted mt8" style="text-align:center">${navigator.onLine ? 'Con poca señal usá WhatsApp: sale apenas hay un poco de conexión.' : 'Sin datos: WhatsApp lo manda apenas tengas un poco de señal.'}</div></div>
    <button class="btn ghost block mt12" data-mio>Cancelar</button>`;
}
function leerFormReporte() {
  const r = st.rep;
  r.texto = $('#rtxt')?.value ?? r.texto; r.lugar = $('#rlug')?.value ?? r.lugar;
  const pac = $('#rpac'); if (pac) r.pacientes = pac.value ? Math.max(1, Math.min(999, parseInt(pac.value, 10))) : null;
}
// Texto final del reporte: frases tocadas + lo escrito
function detalleFinal(r) {
  const partes = [...r.frases]; if (r.texto.trim()) partes.push(r.texto.trim());
  return (partes.join('. ') || (r.tipo === 'urgente' ? 'URGENTE (sin detalle)' : '')).slice(0, 1000);
}
function validarReporte() {
  leerFormReporte();
  const r = st.rep;
  const err = t => { const e = $('#rerr'); if (e) e.textContent = t; return false; };
  if (!r.texto.trim() && !r.frases.length && r.tipo !== 'urgente') return err('Tocá una opción o escribí el detalle.');
  if (r.tipo === 'atencion' && !r.triage) return err('Elegí el color de triage.');
  return true;
}
function textoWhatsApp(r) {
  const t = tipoRep(r.tipo), tr = r.tipo === 'atencion' ? triageDe(r.triage) : null;
  const l = [`${r.tipo === 'urgente' ? '🚨 URGENTE · ' : ''}*ETAC · REPORTE DE CAMPO*`,
    `*Evento:* ${st.ev.nombre} (${st.ev.id || eid})`,
    `*Tipo:* ${t.t}${tr ? ` · Triage *${tr.t.toUpperCase()}*` : ''}${r.tipo === 'atencion' ? ` · ${r.pacientes || 1} paciente${(r.pacientes || 1) > 1 ? 's' : ''}` : ''}`,
    `*Detalle:* ${detalleFinal(r)}`];
  if (r.lugar.trim()) l.push(`*Lugar:* ${r.lugar.trim()}`);
  if (r.geo) l.push(`*GPS:* ${r.geo.lat},${r.geo.lng} (±${Math.round(r.geo.acc)} m) https://maps.google.com/?q=${r.geo.lat},${r.geo.lng}`);
  l.push(`*Efectivo:* ${st.yo.nombre} · Base ${baseNombre(st.yo.baseId)}${st.yo.guardia ? ' · Guardia ' + st.yo.guardia : ''}`);
  const a = miAsig(); if (a) l.push(`*Asignado a:* ${[a.sector, a.tarea, a.punto ? 'punto ' + fmtCoord(a.punto) : ''].filter(Boolean).join(' · ')}`);
  l.push(`*Hora:* ${hora(new Date())} hs`);
  l.push(`_(También queda cargado en la app de ETAC)_`);
  return l.join('\n');
}
function enviarPorWhatsApp() {
  if (!validarReporte()) return;
  // Todavía buscando GPS: se ofrece esperar la ubicación o mandar sin ella
  if (!st.rep.geo && st.rep.buscandoGps) return esperarGpsWhatsApp();
  // Se abre WhatsApp en el mismo toque (si no, el celular lo bloquea) y además se guarda en la app
  window.open(waLink(st.ev.whatsapp || '', textoWhatsApp(st.rep)), '_blank');
  enviarReporte(true);
}
function esperarGpsWhatsApp() {
  const rep = st.rep;
  const m = modal(`<h2>Buscando tu ubicación…</h2><div class="small muted mt8">Tarda unos segundos, más si estás bajo árboles o sin señal. Funciona sin internet.</div>
    <a class="btn green big block mt20" id="wacon" target="_blank" rel="noopener" style="opacity:.5;pointer-events:none">${ic.pin()} Esperando GPS…</a>
    <a class="btn ghost block mt12" id="wasin" target="_blank" rel="noopener" href="${waLink(st.ev.whatsapp || '', textoWhatsApp(rep))}">Enviar ya, sin ubicación</a>`, { onClose: () => clearInterval(iv) });
  const iv = setInterval(() => {
    const b = $('#wacon', m.el); if (!b) return clearInterval(iv);
    if (rep.geo) { b.href = waLink(st.ev.whatsapp || '', textoWhatsApp(rep)); b.style.cssText = ''; b.innerHTML = `${ic.share()} Enviar con ubicación (±${Math.round(rep.geo.acc)} m)`; clearInterval(iv); }
    else if (!rep.buscandoGps) { b.innerHTML = 'No se pudo obtener la ubicación'; clearInterval(iv); }
  }, 400);
  m.el.addEventListener('click', e => { if (e.target.closest('a[href]')) { setTimeout(() => { m.close(); enviarReporte(true); }, 200); } });
}
function ofrecerWhatsApp(texto) {
  const m = modal(`<h2>Sin señal de datos</h2><div class="mt12">El reporte quedó guardado y se envía solo cuando vuelva la conexión.</div>
    <div class="mt12"><b>¿Lo mandás también por WhatsApp?</b> WhatsApp lo envía apenas tengas un poco de señal.</div>
    <a class="btn green big block mt20" target="_blank" rel="noopener" href="${waLink(st.ev.whatsapp || '', texto)}">${ic.share()} Enviar por WhatsApp${st.ev.whatsapp ? ' a la Mesa' : ''}</a>
    <button class="btn ghost block mt12" data-x2>No, está bien</button>`);
  m.el.querySelector('[data-x2]').onclick = m.close;
  m.el.querySelector('a').addEventListener('click', () => setTimeout(m.close, 300));
}
async function enviarReporte(viaWA = false) {
  if (!viaWA && !validarReporte()) return;
  const r = st.rep; const texto = textoWhatsApp(r);
  st.enviando = true; render();
  try {
    const res = await db.enviarReporte(eid, {
      autorId: st.yo.id, autorNombre: st.yo.nombre, autorBaseId: st.yo.baseId,
      tipo: r.tipo, triage: r.tipo === 'atencion' ? r.triage : '', pacientes: r.tipo === 'atencion' ? (r.pacientes || 1) : null,
      texto: detalleFinal(r), lugar: r.lugar.trim(), geo: r.geo || null,
    });
    if (viaWA) toast('Reporte guardado en la app y abierto en WhatsApp');
    else if (res.pendiente) setTimeout(() => ofrecerWhatsApp(texto), 50);
    else toast('Reporte enviado a la Mesa de Comando');
    st.rep = null; st.paso = 'mio';
  } catch (e) { toast(String(e?.code || '').includes('permission') ? 'No se pudo enviar: el evento está cerrado o no figurás registrado.' : esc(errorMsg(e)), 'err'); }
  finally { st.enviando = false; render(); }
}
// Ubicación GPS: se pide sola al abrir el reporte (funciona sin internet, usa los satélites)
let ultimaGeo = null; // última ubicación conseguida, se reutiliza 5 minutos
function pedirGps(silencioso = false) {
  if (!navigator.geolocation) { if (!silencioso) toast('Este celular no permite obtener la ubicación', 'err'); return; }
  const rep = st.rep; if (!rep) return;
  if (ultimaGeo && Date.now() - ultimaGeo.t < 5 * 60000 && !rep.geo) rep.geo = ultimaGeo.geo;
  if (st.paso === 'reporte') leerFormReporte();
  rep.buscandoGps = true; if (st.paso === 'reporte') render();
  navigator.geolocation.getCurrentPosition(p => {
    const geo = { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: p.coords.accuracy || 0 };
    ultimaGeo = { geo, t: Date.now() };
    // quedarse con la más precisa
    if (!rep.geo || geo.acc <= rep.geo.acc || Date.now() - (rep.geoT || 0) > 60000) { rep.geo = geo; rep.geoT = Date.now(); }
    rep.buscandoGps = false; if (st.paso === 'reporte' && st.rep === rep) { leerFormReporte(); render(); }
  }, () => {
    rep.buscandoGps = false; rep.gpsError = true;
    if (!silencioso) toast('No se pudo obtener la ubicación. Activá el GPS y dale permiso a la app.', 'err');
    if (st.paso === 'reporte' && st.rep === rep) { leerFormReporte(); render(); }
  }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
}

/* ---------- render ---------- */
function render() {
  if (!eid) return pantallaCodigo();
  if (!listo()) return;
  // Modo campo: entra directo con la persona de la autoridad (ya registrada en el evento)
  if (modoCampo && CAMPO_YO && !st.campoListo && st.pmap[CAMPO_YO] && st.regs[CAMPO_YO]) { st.campoListo = true; try { localStorage.setItem(YO_KEY, CAMPO_YO); } catch {} return setYo(CAMPO_YO); }
  if (st.ev === null) { if (!eidLink) localStorage.removeItem(ULT_KEY); return pantallaCodigo('No encontramos ese evento. Pedile el QR o el código al jefe a cargo.'); }
  if (!abierto() && !['listo', 'mio'].includes(st.paso)) {
    if (st.yo && st.regs[st.yo.id]) { st.paso = 'mio'; }
    else {
      app.innerHTML = marco(`${evBanner()}<div class="card pad mt16" style="text-align:center"><div class="bb" style="font-size:20px">Este evento está cerrado</div><div class="muted mt8 small">Ya no se aceptan registros. Si tenés que registrarte, consultá con el jefe a cargo.</div><button class="btn ghost block mt16" data-otro>Ir a otro evento</button></div>`);
      app.onclick = e => { if (e.target.closest('[data-otro]')) { localStorage.removeItem(ULT_KEY); location.href = 'registro.html'; } };
      return;
    }
  }
  const pasos = { buscar: [pasoBuscar, bindBuscar, pintarResultados], grupo: [pasoGrupo, bindGrupo, pintarCompaneros], movil: [pasoMovil, bindMovil], listo: [pasoListo, bindComun], mio: [pasoMio, bindComun], reporte: [pasoReporte, bindReporte] };
  const [html, bind, despues] = pasos[st.paso];
  app.innerHTML = marco(html()); bind(); despues && despues();
}
function irA(paso) { st.paso = paso; render(); window.scrollTo(0, 0); }
function setYo(pid, conInst = null) {
  st.yo = st.pmap[pid]; st.sel = new Set(); st.q2 = ''; st.conInst = conInst;
  st.unMis && st.unMis();
  st.unMis = db.watchMisReportes(eid, r => { st.reps = r; if (st.paso === 'mio') render(); });
  irA(st.regs[pid] ? 'mio' : 'grupo');
}

function bindBuscar() {
  const q = $('#q');
  if (q) {
    q.oninput = () => { st.q = q.value; pintarResultados(); };
    if (!matchMedia('(pointer:coarse)').matches || st.q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }
  app.onclick = e => {
    if (e.target.closest('[data-instalar]')) { instalarApp(); return; }
    if (e.target.closest('[data-externo]')) { modalExterno(false); return; }
    if (e.target.closest('[data-sinpadron]')) { if (!st.bases.length) return toast('Esperá un momento: todavía se están cargando las bases.', 'info'); modalSinPadron(false); return; }
    const b = e.target.closest('[data-pid],[data-soy],[data-nosoy]'); if (!b) return;
    if (b.dataset.nosoy !== undefined) { st.noSoyYo = true; render(); return; }
    setYo(b.dataset.pid || b.dataset.soy);
  };
}
function bindGrupo() {
  const q = $('#q2');
  q.oninput = () => { st.q2 = q.value; pintarCompaneros(); };
  app.onclick = e => {
    if (bindComunClick(e)) return;
    if (e.target.closest('#enviar')) { enviar(); return; }
    if (e.target.closest('[data-comp-sin]')) { st.yo.externo || st.conInst ? modalExterno(true) : modalSinPadron(true); return; }
    if (e.target.closest('[data-coninst-quitar]')) { st.conInst = null; render(); return; }
    if (e.target.closest('[data-coninst]')) { modalConInst(); return; }
    const c = e.target.closest('[data-comp]'); if (!c || c.disabled) return;
    const id = c.dataset.comp;
    st.sel.has(id) ? st.sel.delete(id) : st.sel.add(id);
    if (st.q2) { st.q2 = ''; q.value = ''; }
    pintarCompaneros();
  };
}
function bindComunClick(e) {
  if (e.target.closest('[data-cambiar]')) { st.noSoyYo = true; st.q = ''; irA('buscar'); return true; }
  if (e.target.closest('[data-mio]')) { st.rep = null; st.resultado = null; irA('mio'); return true; }
  if (e.target.closest('[data-eqabrir]')) { st.eqAbierto = true; render(); return true; }
  const eqt = e.target.closest('[data-eqt]'); if (eqt) { leerEqForm(); st.eqForm.push(eqt.dataset.eqt ? { tipo: eqt.dataset.eqt, detalle: '' } : { tipo: '', detalle: '', libre: true }); render(); return true; }
  const eqq = e.target.closest('[data-eqq]'); if (eqq) { leerEqForm(); st.eqForm.splice(+eqq.dataset.eqq, 1); render(); return true; }
  if (e.target.closest('[data-eqdeclarar]')) {
    leerEqForm(); const lista = st.eqForm.filter(f => f.tipo.trim()).map(f => ({ tipo: f.tipo.trim().slice(0, 40), detalle: f.detalle.trim().slice(0, 60) }));
    if (!lista.length || st.enviando) return true;
    const r = st.regs[st.yo.id]; st.enviando = true; render();
    db.declararEquipo(eid, { pid: st.yo.id, nombre: r?.nombre || st.yo.nombre, baseId: r?.baseId || st.yo.baseId }, lista).then(res => {
      st.enviando = false;
      if (res && res !== 'ok' && res.code) { toast(esc(errorMsg(res)), 'err'); render(); return; }
      st.eqForm = []; st.eqAbierto = false; render();
      toast(navigator.onLine ? 'Equipo declarado. La Mesa lo va a validar.' : 'Guardado: se envía cuando haya señal.', 'info', 5000);
    });
    return true;
  }
  if (e.target.closest('[data-reingreso]')) {
    if (st.enviando) return true; st.enviando = true; render();
    db.reingresar(eid, st.yo.id, { id: st.yo.id, nombre: st.yo.nombre }).then(res => {
      st.enviando = false;
      if (res && res !== 'ok' && res.code) { toast(String(res.code).includes('permission') ? 'No se pudo: el evento está cerrado.' : esc(errorMsg(res)), 'err'); render(); return; }
      (st.ing[st.yo.id] = st.ing[st.yo.id] || []).push(Date.now()); render();
      toast(navigator.onLine ? 'Nuevo ingreso registrado. ¡Buen turno!' : 'Nuevo ingreso guardado: se envía cuando haya señal.', 'info', 5000);
    });
    return true;
  }
  if (e.target.closest('[data-reportar]')) { st.rep = { tipo: 'atencion', triage: '', pacientes: null, texto: '', frases: [], lugar: '', geo: null }; irA('reporte'); pedirGps(true); return true; }
  if (e.target.closest('[data-urgente]')) { st.rep = { tipo: 'urgente', triage: '', pacientes: null, texto: '', frases: [], lugar: '', geo: null }; irA('reporte'); pedirGps(); return true; }
  if (e.target.closest('[data-comp-add]')) { irA('grupo'); return true; }
  if (e.target.closest('[data-constancia]')) { pedirConstancia(); return true; }
  const cp = e.target.closest('[data-copiar]'); if (cp) { navigator.clipboard?.writeText(cp.dataset.copiar).then(() => toast('Coordenadas copiadas'), () => {}); return true; }
  if (e.target.closest('[data-instalar]')) { instalarApp(); return true; }
  if (e.target.closest('[data-otro]')) { localStorage.removeItem(ULT_KEY); location.href = 'registro.html'; return true; }
  return false;
}
function bindComun() {
  app.onclick = e => {
    if (bindComunClick(e)) return;
    if (e.target.closest('[data-reintentar]')) {
      const fallidos = st.resultado.res.filter(r => !r.ok && !r.duplicado).map(r => r.id);
      fallidos.forEach(id => id !== st.yo.id && st.sel.add(id)); st.paso = 'grupo'; render(); enviar();
    }
  };
}
function bindReporte() {
  app.onclick = e => {
    if (bindComunClick(e)) return;
    const t = e.target.closest('[data-tipo]'); if (t) { leerFormReporte(); if (st.rep.tipo !== t.dataset.tipo) st.rep.frases = []; st.rep.tipo = t.dataset.tipo; render(); return; }
    const fr = e.target.closest('[data-frase]'); if (fr) { leerFormReporte(); const f = fr.dataset.frase, l = st.rep.frases; l.includes(f) ? l.splice(l.indexOf(f), 1) : l.push(f); const y = scrollY; render(); scrollTo(0, y); return; }
    const tr = e.target.closest('[data-tri]'); if (tr) { leerFormReporte(); st.rep.triage = tr.dataset.tri; render(); return; }
    if (e.target.closest('[data-gps]')) { pedirGps(); return; }
    if (e.target.closest('#renviar')) enviarReporte();
    if (e.target.closest('#rwa')) enviarPorWhatsApp();
  };
}

// Actualizaciones en vivo sin perder lo que se está escribiendo
function refrescar() {
  if (!listo() || !$('.reg')) return render();
  if (st.ev && !abierto() && !['listo', 'mio'].includes(st.paso)) return render();
  if (st.paso === 'buscar') pintarResultados();
  else if (st.paso === 'grupo') pintarCompaneros();
  else if (st.paso === 'movil' && !st.enviando) { const y = scrollY; render(); scrollTo(0, y); }
  else if (st.paso === 'mio') render();
}

// Cambio de señal: actualizar avisos sin perder lo escrito
const alCambiarRed = () => { if (!listo() || !st.ev) return; if (st.paso === 'reporte') leerFormReporte(); if (['buscar', 'grupo'].includes(st.paso)) { const b = $('.demo-banner'); if (b) b.remove(); if (!navigator.onLine) app.insertAdjacentHTML('afterbegin', bannerRed()); } else render(); };
window.addEventListener('online', alCambiarRed); window.addEventListener('offline', alCambiarRed);
alCambiarInstalable(() => { if (listo() && st.ev && ['buscar', 'mio'].includes(st.paso)) render(); });

/* ---------- inicio ---------- */
// Usuarios de la Mesa: Director, Sub Director, Jefe y Sub Jefe de Base van directo a la Mesa de Comando
const ROLES_MESA = ['admin', 'director', 'subdirector', 'jefe_base', 'subjefe_base'];
const perfilMesa = () => new Promise(res => {
  let listo = false, un = null;
  const fin = p => { if (listo) return; listo = true; try { un && un(); } catch {} res(p); };
  setTimeout(() => fin(null), 2500);
  try { un = db.onAuth(p => fin(p && !p.sinPerfil ? p : null)); if (listo && un) un(); } catch { fin(null); }
});
function enlaceMesa() {
  if (document.getElementById('irMesa')) return;
  const a = document.createElement('a');
  a.id = 'irMesa'; a.href = eid ? `index.html#/evento/${encodeURIComponent(eid)}` : 'index.html';
  a.textContent = modoCampo ? '← Volver a la Mesa' : 'Ir a la Mesa de Comando →';
  a.style.cssText = 'position:fixed;right:12px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:50;background:#1d4ed8;color:#fff;font-weight:700;font-size:13px;padding:8px 12px;border-radius:999px;text-decoration:none;box-shadow:0 6px 18px rgba(0,0,0,.4)';
  document.body.appendChild(a);
}
async function iniciar() {
  // Sesión de la Mesa en este dispositivo
  const mesa = await perfilMesa();
  if (mesa) {
    localStorage.removeItem(ULT_KEY);   // no recordar el evento para usuarios de la Mesa
    modoCampo = CAMPO && !!eid;
    if (ROLES_MESA.includes(mesa.rol) && !modoCampo) { location.replace(eid ? `index.html#/evento/${encodeURIComponent(eid)}` : 'index.html'); return; }
    enlaceMesa();   // Jefe de Guardia: puede registrarse, con salida a la Mesa siempre visible
  }
  if (!eid) return render();
  if (db.PRUEBA) marcaPrueba();
  try { await db.ensureAnon(); } catch (e) { if (db.PRUEBA) return pantallaFallo('sesion', e); return pantallaError('Sin conexión', 'No se pudo conectar. Revisá la señal y volvé a abrir el link.'); }
  const fallo = db.PRUEBA ? falloPrueba : (e => pantallaError('No se pudo cargar', esc(errorMsg(e))));
  db.watchEvento(eid, ev => { if (db.PRUEBA) { try { sessionStorage.removeItem('etac_reint'); } catch {} } const antes = st.ev; st.ev = ev; st.cargado.ev = true; (antes === undefined || !antes || antes.estado !== ev?.estado) ? render() : refrescar(); }, fallo);
  db.watchBases(b => { st.bases = b; st.cargado.bases = true; refrescar(); }, fallo);
  db.watchPadronPublico(p => { st.padron = p.filter(x => x.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre)); armarPmap(); st.cargado.padron = true; refrescar(); }, fallo);
  db.watchAsignaciones(eid, a => {
    const antes = miAsig();
    st.asig = Object.fromEntries(a.map(x => [x.id, x]));
    const ahora = miAsig();
    if (st.asigCargada && st.yo && JSON.stringify([antes?.sector, antes?.tarea, antes?.punto]) !== JSON.stringify([ahora?.sector, ahora?.tarea, ahora?.punto])) {
      try { navigator.vibrate && navigator.vibrate([250, 120, 250, 120, 400]); } catch {}
      toast(ahora ? `<b>Nueva asignación</b><div class="small">${esc([ahora.sector, ahora.tarea, ahora.punto ? 'punto en el mapa' : ''].filter(Boolean).join(' · '))}</div>` : 'Te quitaron la asignación de sector', 'info', 9000);
    }
    st.asigCargada = true;
    if (st.paso === 'mio') render();
  }, () => {});
  db.watchEstadia(eid, x => { st.est = x; if (st.paso === 'mio') render(); }, () => {});
  db.watchEquipo(eid, x => { st.eq = x; if (st.paso === 'mio' && !document.activeElement?.closest?.('[data-eqfila]')) render(); }, () => {});
  db.watchIngresos(eid, x => { st.ing = x; if (st.paso === 'mio') render(); }, () => {});
  db.watchMovilEstado(eid, m => { st.movEst = m; if (st.paso === 'mio') { const y = scrollY; render(); scrollTo(0, y); } }, () => {});
  db.watchMoviles(m => { st.moviles = m; if (st.paso === 'movil') refrescar(); }, () => {});
  db.watchRegistros(eid, r => { st.regs = Object.fromEntries(r.map(x => [x.id, x])); if (st.cargado.padron) armarPmap(); st.cargado.regs = true; refrescar(); }, fallo);
}
iniciar();
