// Mesa de Comando · Director ETAC y Jefes de base
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import db from './db.js';
import { DEMO } from './config.js';
import {
  $, $$, esc, norm, ic, credit, avatar, colorBase, coincide, personaId, soloDigitos, fmtDni, limpiaNombre,
  hora, fecha, fechaHora, TIPOS, toast, modal, confirmar, cargarScript, LIB_XLSX, dibujarQR, linkRegistro, errorMsg,
  BASES_ETAC, ROLES, ROLES_GLOBALES, rolNombre, GUARDIAS, guardiaDeTurno, diaTurno, isoDia, TRIAGE, TIPOS_REPORTE, tipoRep, triageDe, beep,
  normalizarWA, fmtWA, registrarSW, puedeInstalar, instalarApp, alCambiarInstalable,
  SECTORES_NUM, SUBSECTORES, PARTES_INCENDIO, CARDINALES, TAREAS, etiquetaSector, colorTexto,
  BASE_ETAC, BASE_EXT, etiquetaInst, aplicarMoviles, leerCoordenadas, fmtCoord, linkMapa, diasEntre, fmtDia, periodosDe, enDespliegue, diasDe, relevoDe,
  turnosDe, presente, horasDe, conSalidas, conIngresos, fmtHoras, puedeReingresar, faltaSalida, salidaSugerida,
  tramosDe, nuevoTramo,
} from './util.js';
import { resumenEvento } from './resumen.js';
import * as informes from './informes.js';
import { vistaEstadisticas, fichaEfectivo } from './estadisticas.js';
import { modalAgregarCapa, dibujarCapas, tipoCapa, featsDe } from './capas.js';
import { modalNominas, GRUPOS_SANGRE } from './nomina.js';
import { TIPOS_EQUIPO, COLORES_EQ, enUso, declarados, txtEq, mismoTipo, resumenEquipo, porEfectivo } from './equipo.js';

registrarSW();

const app = $('#app');
const st = { dniSinPadron: {}, user: undefined, bases: [], eventos: [], padron: [], pmap: {}, dni: {}, usuarios: [], previstos: [], config: {}, moviles: [], mmap: {}, cargado: {} };
let dataSubs = [];
let vista = null; // {nombre, clave, update(kind), unmount()}

// Globales (Administrador, Director, Sub Director): todas las bases. Resto: sólo su base.
const esDirector = () => ROLES_GLOBALES.includes(st.user?.rol);
const esAdmin = () => st.user?.rol === 'admin';
const puedeBase = baseId => esDirector() || (st.user && st.user.baseId === baseId);
// Un evento lo maneja su base, la Dirección o (en despliegues) el usuario designado como responsable
// También el Jefe/Sub Jefe de otra base que abrió el evento en apoyo
// Datos de salud del padrón: los carga el Jefe o Sub Jefe de esa base, o la Dirección
const puedeSalud = baseId => esDirector() || (['jefe_base', 'subjefe_base'].includes(st.user?.rol) && st.user.baseId === baseId);
// Borrar eventos: el Administrador, o quien tenga el permiso especial (eventos de su base; la Dirección, de todas)
const puedeBorrarEv = ev => esAdmin() || (st.user?.permisos?.borrarEventos === true && (esDirector() || st.user.baseId === ev.baseId));
const puedeEv = ev => !!ev && (puedeBase(ev.baseId) || (!!ev.responsableUid && ev.responsableUid === st.user?.uid) || (!!ev.apoyoUid && ev.apoyoUid === st.user?.uid));
const esJefeBase = () => ['jefe_base', 'subjefe_base'].includes(st.user?.rol);
const baseNombre = id => id === BASE_ETAC.id ? BASE_ETAC.nombre : id === BASE_EXT.id ? BASE_EXT.nombre : st.bases.find(b => b.id === id)?.nombre || '—';
const col = id => id === BASE_EXT.id ? '#d97706' : colorBase(st.bases, id);
// Base o institución de un registro, para mostrar
const origen = r => r.externo ? etiquetaInst(r) || r.institucion || 'Otra institución' : (baseNombre(r.baseId) !== '—' ? baseNombre(r.baseId) : r.baseNombre);

/* =========================================================
   SESIÓN Y DATOS
   ========================================================= */
db.onAuth(u => {
  const antes = st.user?.uid;
  st.user = u;
  if (!u || u.sinPerfil) { pararDatos(); desmontar(); return u ? pantallaSinPerfil() : pantallaLogin(); }
  if (antes !== u.uid) { pararDatos(); iniciarDatos(); desmontar(); }
  route();
});

function iniciarDatos() {
  const onErr = e => toast(esc(errorMsg(e)), 'err');
  const avisar = kind => { st.cargado[kind] = true; vista?.update?.(kind); };
  dataSubs.push(db.watchBases(b => { st.bases = b; const r = $('#urol'); if (r) r.textContent = textoRol(st.user); avisar('bases'); }, onErr));
  dataSubs.push(db.watchEventos(e => { st.eventos = e; avisar('eventos'); }, onErr));
  dataSubs.push(db.watchPadron(p => { st.padron = p.sort((a, b) => a.nombre.localeCompare(b.nombre)); st.pmap = Object.fromEntries(p.map(x => [x.id, x])); avisar('padron'); }, onErr));
  dataSubs.push(db.watchPadronDni(m => { st.dni = { ...st.dniSinPadron, ...m }; avisar('dni'); }, onErr));
  st.salud = {};
  dataSubs.push(db.watchPadronSalud(m => { st.salud = m; avisar('salud'); }, () => {}));
  dataSubs.push(db.watchConfig(c => { st.config = c || {}; avisar('config'); }, onErr));
  dataSubs.push(db.watchMoviles(m => { st.moviles = m.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true })); st.mmap = Object.fromEntries(m.map(x => [x.id, x])); avisar('moviles'); }, onErr));
  // Los usuarios (autoridades) se usan para el responsable de un despliegue, el "a cargo" y para reconocer autoridades presentes
  dataSubs.push(db.watchUsuarios(u => { st.usuarios = u; avisar('usuarios'); }, onErr));
  if (esAdmin()) {
    dataSubs.push(db.watchPrevistos(p => { st.previstos = p; avisar('previstos'); }, onErr));
  }
}
function pararDatos() { dataSubs.forEach(f => f && f()); dataSubs = []; st.cargado = {}; }
function desmontar() { vista?.unmount?.(); vista = null; }

// Contexto compartido con informes.js y estadisticas.js
function ctx() {
  return { st, db, esDirector, esAdmin, puedeBase, puedeSalud, baseNombre, col, abrirFicha: pid => fichaEfectivo(ctx(), pid), puedeEv };
}

/* =========================================================
   LOGIN
   ========================================================= */
function pantallaLogin() {
  app.innerHTML = `${DEMO ? demoBanner() : ''}<div class="login">
    <img src="assets/etac.png" alt="ETAC" style="height:64px;margin-bottom:26px">
    <form class="card" id="flogin">
      <div class="bb" style="font-size:24px">Mesa de Comando</div>
      <div class="muted small mt8">Ingreso para Director y Jefes de base</div>
      <label class="field"><span class="label">Email</span><input class="input" name="email" type="email" autocomplete="username" required></label>
      <label class="field"><span class="label">Contraseña</span><input class="input" name="pass" type="password" autocomplete="current-password" required></label>
      <div id="lerr" class="small mt12" style="color:#f87171"></div>
      <button class="btn red big block mt16" type="submit">Ingresar</button>
      <button class="small muted mt16" type="button" id="olvide" style="text-decoration:underline;width:100%">¿Olvidaste tu contraseña?</button>
      ${DEMO ? `<div class="card pad mt20 small" style="background:#1d1606;border-color:#6b4e0a;color:#fcd34d;line-height:1.6">
        <b>Usuarios de prueba</b> (contraseña: demo)<br>Administrador: admin@demo.com<br>Director: director@demo.com<br>Jefe de base: jefe@demo.com<br>Jefe de guardia: guardia@demo.com
        <br><button type="button" id="resetdemo" class="xs" style="text-decoration:underline;color:#fcd34d;margin-top:6px">Reiniciar datos de prueba</button></div>` : ''}
    </form>
    <div class="small muted mt20">¿Sos efectivo? Registrate con el QR o el link que te pasó el jefe a cargo.</div>
  </div>${credit()}`;
  const f = $('#flogin');
  f.onsubmit = async e => {
    e.preventDefault();
    const b = f.querySelector('[type=submit]'); b.disabled = true; b.textContent = 'Ingresando…'; $('#lerr').textContent = '';
    try { await db.login(f.email.value, f.pass.value); }
    catch (er) { $('#lerr').textContent = errorMsg(er); b.disabled = false; b.textContent = 'Ingresar'; }
  };
  $('#olvide').onclick = async () => {
    if (!f.email.value) { $('#lerr').textContent = 'Escribí tu email y tocá de nuevo.'; return; }
    try { await db.recuperar(f.email.value); toast('Te enviamos un email para cambiar la contraseña.'); } catch (er) { $('#lerr').textContent = errorMsg(er); }
  };
  if (DEMO) $('#resetdemo').onclick = async () => { await db.reiniciarDemo(); toast('Datos de prueba reiniciados'); };
}
function pantallaSinPerfil() {
  app.innerHTML = `<div class="login"><img src="assets/etac.png" style="height:60px;margin-bottom:24px">
    <div class="card"><div class="bb" style="font-size:22px">Usuario sin permisos</div>
    <div class="muted mt8">${esc(st.user.email || '')} no está habilitado en el sistema o fue desactivado. Pedile al Director de ETAC que te dé acceso.</div>
    <button class="btn ghost block mt20" id="salir">Cerrar sesión</button></div></div>${credit()}`;
  $('#salir').onclick = () => db.logout();
}
function textoRol(u) {
  if (!u) return '';
  if (ROLES_GLOBALES.includes(u.rol)) return rolNombre(u.rol) + (u.rol === 'admin' ? '' : ' · todas las bases');
  return rolNombre(u.rol) + (u.guardia ? ' ' + u.guardia : '') + ' · ' + baseNombre(u.baseId);
}
const demoBanner = () => `<div class="demo-banner">MODO DEMO · datos de prueba guardados sólo en este navegador. Completá js/config.js con Firebase para usarlo en real.</div>`;

/* =========================================================
   LAYOUT Y RUTEO
   ========================================================= */
function layout() {
  if ($('#view')) return;
  const u = st.user;
  app.innerHTML = `${DEMO ? demoBanner() : ''}<header class="top"><div class="in">
      <a href="#/eventos"><img class="logo" src="assets/etac.png" alt="ETAC"></a><div class="sep hide-m"></div>
      <div class="bb hide-m" style="font-size:16px;white-space:nowrap">Mesa de Comando</div>
      <nav class="nav"><a href="#/eventos" data-nav="eventos">Eventos</a><a href="#/padron" data-nav="padron">Padrón y móviles</a><a href="#/estadisticas" data-nav="estadisticas">Estadísticas</a>${esAdmin() ? '<a href="#/config" data-nav="config">Administración</a>' : ''}</nav>
      <div class="user right"><div class="av" style="background:#262629;color:#fff">${esc((u.nombre || '?').split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase())}</div>
        <div class="hide-m"><b>${esc(u.nombre || u.email)}</b><br><span class="muted" id="urol">${esc(textoRol(u))}</span></div>
        <button class="btn ghost sm hide" id="instalar">${ic.dl()} Instalar app</button><button class="btn ghost sm" id="salir">Salir</button></div>
    </div></header><main class="main" id="view"></main>${credit()}`;
  $('#salir').onclick = async () => { if (await confirmar('¿Cerrar sesión?', { ok: 'Salir' })) db.logout(); };
  const bi = $('#instalar'); const vi = () => bi && bi.classList.toggle('hide', !puedeInstalar());
  bi.onclick = instalarApp; alCambiarInstalable(vi); vi();
}
window.addEventListener('hashchange', () => st.user && !st.user.sinPerfil && route());

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [nombre, param] = h.split('/');
  let v = ['eventos', 'evento', 'padron', 'config', 'estadisticas'].includes(nombre) ? nombre : 'eventos';
  if (v === 'config' && !esAdmin()) v = 'eventos';
  if (v === 'evento' && !param) v = 'eventos';
  const clave = v + '/' + (param || '');
  layout();
  if (vista && vista.clave === clave) { vista.update?.('*'); return; }
  desmontar();
  $$('.modal-bg').forEach(m => m.remove());
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === (v === 'evento' ? 'eventos' : v)));
  const root = $('#view'); root.innerHTML = ''; root.onclick = null; root.oninput = null; root.onchange = null;
  vista = ({ eventos: vistaEventos, evento: vistaPanel, padron: vistaPadron, config: vistaConfig, estadisticas: r => vistaEstadisticas(r, ctx()) })[v](root, param) || {};
  vista.clave = clave;
  window.scrollTo(0, 0);
}

/* =========================================================
   EVENTOS
   ========================================================= */
function vistaEventos(root) {
  let filtro = 'abiertos';
  const cuentas = {}; const subsCuenta = {};
  root.innerHTML = `<div class="evhead"><div><h1>Eventos</h1><div class="muted small" style="margin-top:4px" id="esub"></div></div>
    <button class="btn red right" data-nuevo>${ic.plus()} Abrir evento</button></div>
    <div class="chips" id="efil"></div><div class="evgrid mt16" id="elist"></div>`;

  function sincronizarCuentas() {
    const abiertos = new Set(st.eventos.filter(e => e.estado === 'abierto').map(e => e.id));
    for (const id of Object.keys(subsCuenta)) if (!abiertos.has(id)) { subsCuenta[id](); delete subsCuenta[id]; }
    for (const id of abiertos) if (!subsCuenta[id]) subsCuenta[id] = db.watchRegistros(id, r => { cuentas[id] = r.length; pintar(); });
  }
  function pintar() {
    $('#esub').textContent = esDirector() ? 'Todas las bases de ETAC' : 'Base ' + baseNombre(st.user.baseId) + ' y operativos de otras bases';
    const ab = st.eventos.filter(e => e.estado === 'abierto').length;
    const ncap = st.eventos.filter(e => e.categoria === 'capacitacion').length, ndes = st.eventos.filter(e => e.categoria === 'despliegue').length;
    const filtros = [['abiertos', `Abiertos (${ab})`], ['todos', `Todos (${st.eventos.length})`], ['operativos', `Operativos (${st.eventos.length - ncap - ndes})`], ['capacitaciones', `Capacitaciones (${ncap})`], ['despliegues', `Despliegues (${ndes})`]];
    if (!esDirector()) filtros.push(['mibase', 'Mi base']);
    $('#efil').innerHTML = filtros.map(([k, t]) => `<button class="chip ${filtro === k ? 'on' : ''}" data-f="${k}">${t}</button>`).join('');
    let lista = st.eventos;
    if (filtro === 'abiertos') lista = lista.filter(e => e.estado === 'abierto');
    if (filtro === 'mibase') lista = lista.filter(e => e.baseId === st.user.baseId || e.responsableUid === st.user.uid);
    if (filtro === 'operativos') lista = lista.filter(e => !e.categoria || e.categoria === 'operativo');
    if (filtro === 'despliegues') lista = lista.filter(e => e.categoria === 'despliegue');
    if (filtro === 'capacitaciones') lista = lista.filter(e => e.categoria === 'capacitacion');
    if (!st.cargado.eventos) { $('#elist').innerHTML = '<div class="spinner"></div>'; return; }
    $('#elist').innerHTML = lista.length ? lista.map(e => {
      const ab = e.estado === 'abierto'; const cap = e.categoria === 'capacitacion', des = e.categoria === 'despliegue';
      return `<a class="card evcard ${ab ? 'abierto' : ''}" href="#/evento/${e.id}" style="${cap ? 'border-color:#1e3a8a;background:linear-gradient(150deg,#0f1d3d,#141417 60%)' : des ? 'border-color:#854d0e;background:linear-gradient(150deg,#2a1d06,#141417 60%)' : ''}">
        <div class="row xs bb" style="letter-spacing:.08em;color:${cap ? '#93c5fd' : des ? '#fcd34d' : ab ? '#ff8a82' : 'var(--m)'}">${cap ? ic.users(15) : ic.fire(15)} ${des ? 'DESPLIEGUE · ' : ''}${esc(e.tipo.toUpperCase())}<span class="right live ${ab ? '' : 'off'}"><i></i>${ab ? 'EN CURSO' : 'CERRADO'}</span></div>
        <div class="bb" style="font-size:19px;margin-top:8px">${esc(e.nombre)}</div>
        <div class="small muted mt8">${cap ? `Instructor: ${esc(e.instructor || '—')} · ${e.horas ? e.horas + ' h · ' : ''}` : ''}${des ? `A cargo: ${esc(e.responsable?.nombre || '—')} · Salida ${fmtDia(e.salida)}${ab ? ` · día ${diasEntre(e.salida, isoDia(new Date()))}` : e.cierre ? ' → ' + fecha(e.cierre) : ''}${e.relevo > 1 ? ` · relevo ${e.relevo}` : ''}` : `Base ${esc(e.baseNombre)}${e.apoyoUid ? ` <span class="chip" style="padding:1px 8px;font-size:11px;color:#fde68a;border-color:#a16207;cursor:default">Apoyo: Base ${esc(e.apoyoBaseNombre || '')}</span>` : ''} · ${fechaHora(e.inicio)}${e.cierre ? ' → ' + hora(e.cierre) : ''}${e.citacion && ab ? ` · <b style="color:#93c5fd">citados ${hora(e.citacion)}</b>` : ''}`}</div>
        ${ab ? `<div class="row mt12"><span class="bb" style="font-size:34px;letter-spacing:-.03em">${cuentas[e.id] ?? '…'}</span><span class="muted small">${cap ? 'asistentes' : 'efectivos'}<br>registrados</span></div>` : e.resumen ? `<div class="small muted mt8">${e.resumen.total} ${cap ? 'asistentes' : 'efectivos'}${des ? ` · ${e.resumen.duracionDias || 0} días` : ''}</div>` : ''}
      </a>`;
    }).join('') : `<div class="card pad muted">${filtro === 'abiertos' ? 'No hay eventos abiertos. Tocá “Abrir evento” para crear uno.' : 'No hay eventos.'}</div>`;
  }
  root.onclick = e => {
    const f = e.target.closest('[data-f]'); if (f) { filtro = f.dataset.f; pintar(); }
    if (e.target.closest('[data-nuevo]')) modalNuevoEvento();
  };
  sincronizarCuentas(); pintar();
  return {
    update(kind) { if (kind === 'eventos' || kind === '*') { sincronizarCuentas(); } pintar(); },
    unmount() { Object.values(subsCuenta).forEach(f => f()); },
  };
}

function modalNuevoEvento() {
  let tipo = TIPOS[0], categoria = 'operativo';
  const opBases = st.bases.map(b => `<option value="${b.id}" ${b.id === st.user.baseId ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('');
  const m = modal(`<h2>Abrir nuevo evento</h2><div class="muted small mt8">Se genera un QR y un link para que el personal se registre al llegar.</div>
    <div class="chips mt20" id="cats"></div>
    <div id="fop">
      <div class="label mt20">Tipo de evento</div><div class="chips mt8" id="tipos"></div>
      <label class="field"><span class="label" id="lnom">Nombre / lugar</span><input class="input" id="nnom" placeholder="Ej: Incendio forestal Los Cocos" maxlength="90"></label>
      <label class="field"><span class="label">WhatsApp de la Mesa de Comando <span class="muted2">(opcional)</span></span><input class="input" id="nwa" inputmode="tel" placeholder="Ej: 3541 633175 (sin 0 ni 15)" value="${esc(localStorage.getItem('etac_wa_mesa') || '')}"></label>
      <div class="xs muted mt8">Si el efectivo no tiene datos, puede mandar el reporte por WhatsApp a este número.</div>
    </div>
    <div id="fdes" class="hide">
      <label class="field"><span class="label">Quién convoca <span class="muted2">(opcional)</span></span><input class="input" id="dconv" maxlength="90" placeholder="Ej: Servicio Nacional de Manejo del Fuego"></label>
      ${campoResponsable()}
      <div class="row" style="gap:12px;align-items:flex-start">
        <label class="field grow"><span class="label">Salida de la base</span><input class="input" id="dsal" type="date" value="${isoDia(new Date())}"></label>
        <label class="field grow"><span class="label">Regreso estimado <span class="muted2">(opcional)</span></span><input class="input" id="dreg" type="date"></label></div>
    </div>
    <div id="fcap" class="hide">
      <label class="field"><span class="label">Tema de la capacitación</span><input class="input" id="ctema" placeholder="Ej: RCP y primeros auxilios" maxlength="90"></label>
      <label class="field"><span class="label">Instructor/a</span><input class="input" id="cinst" placeholder="Apellido y nombre" maxlength="80"></label>
      <div class="row" style="gap:12px;align-items:flex-start">
        <label class="field grow"><span class="label">Lugar</span><input class="input" id="clug" placeholder="Ej: Base Punilla" maxlength="80"></label>
        <label class="field" style="width:130px"><span class="label">Duración (h)</span><input class="input" id="choras" type="number" min="0.5" max="200" step="0.5" value="2"></label></div>
    </div>
    <label class="field" id="fbase"><span class="label">Base que convoca</span><select class="input" id="nbase" ${esDirector() || esJefeBase() ? '' : 'disabled'}>${esDirector() && !st.user.baseId ? '<option value="">Elegí una base…</option>' : ''}${opBases}</select></label>
    <div id="napoyo" class="card pad small mt8 hide" style="border-color:#a16207;background:#1c1606;color:#fde68a"></div>
    <label class="field"><span class="label">Citados para <span class="muted2">(opcional)</span></span><input class="input" id="ncit" type="datetime-local"></label>
    <div class="xs muted" style="margin-top:6px">Si abrís el evento antes (por ejemplo, la noche anterior), la duración se cuenta desde la citación. El QR sirve igual desde ahora.</div>
    <div id="nerr" class="small mt12" style="color:#f87171"></div>
    <button class="btn red big block mt16" id="ncrear">${ic.qr()} Abrir evento y generar QR</button>`);
  const pintaTipos = () => { $('#tipos', m.el).innerHTML = TIPOS.map(t => `<button class="chip ${t === tipo ? 'on' : ''}" data-t="${t}">${t}</button>`).join(''); };
  pintaTipos();
  const cats = [['operativo', 'Operativo'], ['capacitacion', 'Capacitación'], ...(esDirector() ? [['despliegue', 'Despliegue']] : [])];
  const pintaCats = () => {
    $('#cats', m.el).innerHTML = cats.map(([k, t]) => `<button class="chip ${categoria === k ? 'on' : ''}" data-cat="${k}" style="padding:10px 18px;font-size:15px">${t}</button>`).join('');
    $('#fop', m.el).classList.toggle('hide', categoria === 'capacitacion'); $('#fcap', m.el).classList.toggle('hide', categoria !== 'capacitacion');
    $('#fdes', m.el).classList.toggle('hide', categoria !== 'despliegue'); $('#fbase', m.el).classList.toggle('hide', categoria === 'despliegue');
    $('#nnom', m.el).placeholder = categoria === 'despliegue' ? 'Destino. Ej: Incendio forestal El Bolsón, Río Negro' : 'Ej: Incendio forestal Los Cocos';
    $('h2', m.el).textContent = categoria === 'despliegue' ? 'Nuevo despliegue de ETAC' : 'Abrir nuevo evento';
    $('#lnom', m.el).textContent = categoria === 'despliegue' ? 'Destino' : 'Nombre / lugar';
    $('#ncrear', m.el).innerHTML = `${ic.qr()} ${categoria === 'despliegue' ? 'Abrir despliegue y generar QR' : 'Abrir evento y generar QR'}`;
  };
  pintaCats();
  // Jefe/Sub Jefe de Base: puede abrir el evento en otra base, en apoyo
  const nb = $('#nbase', m.el), avisoApoyo = () => { const otra = esJefeBase() && nb.value && nb.value !== st.user.baseId; $('#napoyo', m.el).classList.toggle('hide', !otra); if (otra) $('#napoyo', m.el).innerHTML = `Lo abrís <b>en apoyo a Base ${esc(baseNombre(nb.value))}</b>. Vos y los jefes de esa base lo van a poder manejar hasta el cierre.`; };
  if (nb) nb.onchange = avisoApoyo;
  $('#cats', m.el).onclick = e => { const b = e.target.closest('[data-cat]'); if (b) { categoria = b.dataset.cat; pintaCats(); } };
  $('#tipos', m.el).onclick = e => { const b = e.target.closest('[data-t]'); if (b) { tipo = b.dataset.t; pintaTipos(); } };
  setTimeout(() => $('#nnom', m.el).focus(), 50);
  $('#ncrear', m.el).onclick = async () => {
    const cap = categoria === 'capacitacion', des = categoria === 'despliegue';
    let extra = null;
    if (des) {
      const r = leerResponsable(m.el); if (r.error) return $('#nerr', m.el).textContent = r.error;
      const salida = $('#dsal', m.el).value; if (!salida) return $('#nerr', m.el).textContent = 'Indicá la fecha de salida.';
      extra = { convoca: limpiaNombre($('#dconv', m.el).value), responsable: r.responsable, responsableUid: r.uid, salida, regresoEst: $('#dreg', m.el).value || '', relevo: 1, recambios: [] };
    }
    const nombre = limpiaNombre($(cap ? '#ctema' : '#nnom', m.el).value);
    const baseId = des ? BASE_ETAC.id : esDirector() || esJefeBase() ? $('#nbase', m.el).value : st.user.baseId;
    const apoyo = !des && esJefeBase() && baseId && baseId !== st.user.baseId ? { apoyoUid: st.user.uid, apoyoNombre: st.user.nombre || st.user.email, apoyoCargo: rolNombre(st.user.rol), apoyoBaseId: st.user.baseId || '', apoyoBaseNombre: baseNombre(st.user.baseId) } : {};
    if (!nombre) return $('#nerr', m.el).textContent = cap ? 'Escribí el tema de la capacitación.' : des ? 'Escribí el destino del despliegue.' : 'Escribí el nombre o lugar del evento.';
    const instructor = limpiaNombre($('#cinst', m.el).value), lugar = limpiaNombre($('#clug', m.el).value), horasCap = Number($('#choras', m.el).value) || null;
    if (cap && !instructor) return $('#nerr', m.el).textContent = 'Escribí el nombre del instructor.';
    if (!baseId) return $('#nerr', m.el).textContent = 'Elegí la base que convoca.';
    const waTxt = cap ? '' : $('#nwa', m.el).value.trim(); const whatsapp = normalizarWA(waTxt);
    if (waTxt && !whatsapp) return $('#nerr', m.el).textContent = 'El WhatsApp no es válido. Escribí código de área y número, sin 0 ni 15.';
    if (whatsapp) localStorage.setItem('etac_wa_mesa', waTxt);
    const b = $('#ncrear', m.el); b.disabled = true; b.textContent = 'Creando…';
    try {
      const citTxt = $('#ncit', m.el).value; const citacion = citTxt ? new Date(citTxt).getTime() : null;
      const ext = { ...(extra || {}), ...(citacion ? { citacion } : {}), ...apoyo };
      const id = await db.crearEvento(cap ? { categoria, tipo: 'Capacitación', nombre, instructor, lugar, horas: horasCap, baseId, baseNombre: baseNombre(baseId), creadoPor: st.user.nombre || st.user.email, extra: ext }
        : { categoria, tipo, nombre, baseId, baseNombre: baseNombre(baseId), creadoPor: st.user.nombre || st.user.email, whatsapp, extra: ext });
      m.close(); sessionStorage.setItem('etac_abrir_qr', id); location.hash = '#/evento/' + id;
    } catch (er) { $('#nerr', m.el).textContent = errorMsg(er); b.disabled = false; b.innerHTML = 'Abrir evento y generar QR'; }
  };
}

/* ---------- hora de citación ---------- */
const faltan = d => { const m = Math.max(0, Math.round((d - new Date()) / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim() : `${m} min`; };
const aLocal = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 16); };
function modalCitacion(ev) {
  const m = modal(`<h2>Hora de citación</h2><div class="small muted mt8">La duración del evento se cuenta desde esta hora. Las horas de cada efectivo siguen contando desde que llega.</div>
    <label class="field"><span class="label">Citados para</span><input class="input" id="ccit" type="datetime-local" value="${ev.citacion ? aLocal(ev.citacion) : ''}"></label>
    <div id="cerr" class="small mt12" style="color:#f87171"></div>
    <div class="row mt16" style="gap:10px">${ev.citacion ? '<button class="btn ghost" id="cquitar">Quitar</button>' : ''}<button class="btn red grow" id="cok">Guardar</button></div>`);
  const guardar = async v => { try { await db.editarEvento(ev.id, { citacion: v }); db.addBitacora(ev.id, { tipo: 'estado', texto: v ? `Citación: ${fechaHora(new Date(v))}` : 'Se quitó la hora de citación', por: st.user.nombre || 'Mesa' }).catch(() => {}); m.close(); toast('Citación guardada'); } catch (er) { $('#cerr', m.el).textContent = errorMsg(er); } };
  $('#cok', m.el).onclick = () => { const v = $('#ccit', m.el).value; if (!v) return $('#cerr', m.el).textContent = 'Elegí fecha y hora.'; guardar(new Date(v).getTime()); };
  $('#cquitar', m.el)?.addEventListener('click', () => guardar(null));
}

/* ---------- responsable a cargo de un despliegue ---------- */
// Cualquier efectivo de ETAC que designe la Dirección; si tiene usuario, lo maneja desde la app
const ROLES_A_CARGO = ['director', 'subdirector', 'jefe_base', 'subjefe_base'];
// Pueden pasar a la app de campo para enviar reportes como un efectivo
const ROLES_CAMPO = [...ROLES_A_CARGO, 'jefe_guardia', 'admin'];
const autoridades = () => st.usuarios.filter(u => u.activo !== false && ROLES_A_CARGO.includes(u.rol)).sort((a, b) => ROLES_A_CARGO.indexOf(a.rol) - ROLES_A_CARGO.indexOf(b.rol) || (a.nombre || '').localeCompare(b.nombre || ''));
const etiquetaAut = u => `${u.nombre || u.email} — ${rolNombre(u.rol)}${u.baseId ? ' ' + baseNombre(u.baseId) : ''}`;
function campoResponsable(ev) {
  const usu = st.usuarios.filter(u => u.activo !== false).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));
  const actual = ev?.responsable ? (ev.responsable.pid ? etiquetaResp(ev.responsable.pid) : (st.usuarios.find(u => u.id === ev.responsable.uid) ? etiquetaAut(st.usuarios.find(u => u.id === ev.responsable.uid)) : ev.responsable.nombre)) : '';
  return `<label class="field"><span class="label">Responsable a cargo</span><input class="input" id="dresp" list="dresplist" placeholder="Director, Sub Director, jefes o cualquier efectivo" autocomplete="off" value="${esc(actual)}"></label>
    <datalist id="dresplist">${autoridades().map(u => `<option value="${esc(etiquetaAut(u))}"></option>`).join('')}${st.padron.filter(p => p.activo !== false).map(p => `<option value="${esc(etiquetaResp(p.id))}"></option>`).join('')}</datalist>
    <label class="field"><span class="label">Usuario que lo maneja desde la app <span class="muted2">(opcional)</span></span><select class="input" id="duser"><option value="">Sólo la Dirección</option>${usu.map(u => `<option value="${u.id}" ${ev?.responsableUid === u.id ? 'selected' : ''}>${esc(u.nombre || u.email)} · ${esc(rolNombre(u.rol))}${u.baseId ? ' · ' + esc(baseNombre(u.baseId)) : ''}</option>`).join('')}</select></label>
    <div class="xs muted mt8">Si elegís como responsable al Director, al Sub Director o a un jefe, ya lo maneja con su usuario. Si es otro efectivo con usuario, elegilo acá: va a poder hacer recambios, asignar y cerrar el despliegue desde su celular.</div>`;
}
const etiquetaResp = pid => { const p = st.pmap[pid]; return p ? `${p.nombre} — Base ${baseNombre(p.baseId)}` : ''; };
function leerResponsable(el) {
  const v = $('#dresp', el).value.trim();
  const u = autoridades().find(x => etiquetaAut(x) === v);
  if (u) {
    // Autoridad: si también figura en el padrón, se vincula su ficha
    const p = st.padron.find(x => norm(x.nombre) === norm(u.nombre || ''));
    return { responsable: { pid: p?.id || '', uid: u.id, nombre: u.nombre || u.email, cargo: rolNombre(u.rol) + (u.baseId ? ' ' + baseNombre(u.baseId) : '') }, uid: $('#duser', el).value || u.id };
  }
  const p = st.padron.find(x => etiquetaResp(x.id) === v) || st.padron.find(x => norm(x.nombre) === norm(v.split(' — ')[0]));
  if (!p) return { error: 'Elegí el responsable a cargo de la lista.' };
  return { responsable: { pid: p.id, nombre: p.nombre }, uid: $('#duser', el).value || '' };
}

/* =========================================================
   PANEL EN VIVO DEL EVENTO
   ========================================================= */
function vistaPanel(root, eid) {
  let regsRaw = [];
  let repsRaw = [];
  // Reportes de autoridades en modo campo: se muestran con su cargo
  const conCargo = l => l.map(x => { const g = regsRaw.find(y => y.id === x.autorId); return g?.cargo && !String(x.autorNombre || '').startsWith(g.cargo) ? { ...x, autorNombre: `${g.cargo} · ${x.autorNombre}` } : x; });
  let ev = undefined, regs = [], reps = [], asig = {}, movEst = {}, bita = [], primera = true, primeraRep = true, q = '', fb = '', fg = '', fs = '', fm = '', tab = 'personal', frep = 'abiertos';
  let capas = [], capasOcultas = new Set(), capasAbierta = true;
  const claveIdec = `etac_idecor_${eid}`;
  let idec = null;   // capas de IDECOR activas en este evento (se recuerda en el dispositivo)
  const guardarIdec = () => { try { localStorage.setItem(claveIdec, JSON.stringify(idec)); } catch {} };
  let equipo = [], cat = {};   // equipamiento del operativo y stock por base
  let fbit = 'todo', bitaAbierta = localStorage.getItem('etac_bita_abierta') === '1';
  let est = {}, fe = 'act';   // despliegue: días de cada uno y filtro (act = siguen allá / presentes, reg = regresaron / con salida)
  let estRaw = {}, ing = {};   // operativos: turnos que carga la Mesa + reingresos de los efectivos
  const sel = new Set(); let mapa = null;
  const esCap = () => ev?.categoria === 'capacitacion';
  const esDes = () => ev?.categoria === 'despliegue';
  const esOp = () => !!ev && !esCap() && !esDes();
  const activo = r => esDes() ? (ev.estado === 'abierto' && enDespliegue(r, est)) : esOp() ? (ev.estado === 'abierto' && presente(r, est)) : true;
  const hasta = () => ev?.cierre || new Date();
  const por = () => st.user.nombre || 'Mesa de Comando';
  const log = (tipo, texto) => db.addBitacora(eid, { tipo, texto, por: por() }).catch(() => {});
  const nuevos = new Map(); const vistos = new Set(); const repVistos = new Set();
  root.innerHTML = `<div id="phead"><div class="spinner"></div></div><div id="pbody"></div>`;
  let sp = {};   // registrados sin padrón: {pid: {dni, nombre, baseId, guardia}}
  const guardiaDe = id => st.pmap[id]?.guardia || sp[id]?.guardia || '';
  const sinPadron = () => regs.filter(r => r.sinPadron && !r.externo && !st.pmap[r.id]);
  function modalSinPadron() {
    const l = sinPadron();
    const m = modal(`<h2>Registrados sin padrón</h2><div class="small muted mt8">Se registraron con su DNI aunque no figuraban en el padrón. Podés sumarlos al padrón de su base con un toque.</div>
      <div class="card list mt16" style="max-height:340px;overflow:auto">${l.map(r => `<div class="item" style="padding:9px 12px">${avatar(r.nombre, col(r.baseId))}<div class="grow"><b>${esc(r.nombre)}</b><div class="xs muted">Base ${esc(baseNombre(r.baseId))}${sp[r.id]?.guardia ? ' · Guardia ' + esc(sp[r.id].guardia) : ''} · ${sp[r.id]?.dni ? 'DNI ' + esc(fmtDni(sp[r.id].dni)) : '<span style="color:#fca5a5">sin DNI cargado</span>'}</div></div></div>`).join('') || '<div class="item muted small">No hay nadie sin padrón.</div>'}</div>
      ${l.some(r => sp[r.id]?.dni && puedeBase(r.baseId)) ? `<button class="btn red big block mt16" id="spadd">Agregar al padrón (${l.filter(r => sp[r.id]?.dni && puedeBase(r.baseId)).length})</button>` : ''}
      ${l.some(r => !puedeBase(r.baseId)) ? '<div class="xs muted mt8">Los de otras bases los agrega su jefe de base o la Dirección.</div>' : ''}`);
    const b = $('#spadd', m.el); if (!b) return;
    b.onclick = async () => {
      const lista = l.filter(r => sp[r.id]?.dni && puedeBase(r.baseId)).map(r => ({ id: r.id, dni: sp[r.id].dni, nombre: r.nombre, baseId: r.baseId, guardia: sp[r.id].guardia || '' }));
      b.disabled = true; b.textContent = 'Agregando…';
      try { await db.importarPadron(lista); m.close(); toast(`${lista.length} efectivo${lista.length === 1 ? '' : 's'} agregado${lista.length === 1 ? '' : 's'} al padrón`); }
      catch (er) { toast(esc(errorMsg(er)), 'err'); b.disabled = false; }
    };
  }
  const turno = () => guardiaDeTurno(st.config?.turnoRef);

  function cabecera() {
    if (ev === null) { $('#phead').innerHTML = `<div class="card pad mt20"><div class="bb" style="font-size:20px">Evento no encontrado</div><a class="btn ghost mt16" href="#/eventos">${ic.back()} Volver</a></div>`; $('#pbody').innerHTML = ''; return; }
    const ab = ev.estado === 'abierto'; const puede = puedeEv(ev); const cap = esCap(), des = esDes();
    $('#phead').innerHTML = `<div class="evhead">
      <a href="#/eventos" class="iconbtn" title="Volver">${ic.back(22)}</a>
      <div style="flex:1 1 360px;min-width:0"><div class="row xs bb wrap" style="letter-spacing:.08em;color:${cap ? '#93c5fd' : des ? '#fcd34d' : ab ? '#ff8a82' : 'var(--m)'}">${cap ? ic.users(15) : ic.fire(15)} ${des ? `DESPLIEGUE · ${esc(ev.tipo.toUpperCase())} · EN REPRESENTACIÓN DE ETAC` : `${esc(ev.tipo.toUpperCase())} · BASE ${esc(ev.baseNombre.toUpperCase())}`}
        <span class="live ${ab ? '' : 'off'}"><i></i>${ab ? 'EN CURSO · desde ' + hora(ev.inicio) : 'CERRADO · ' + fechaHora(ev.cierre)}</span>
        ${ev.citacion ? `<span class="chip" style="padding:3px 10px;font-size:12px;color:#93c5fd;border-color:#1e3a8a">Citados ${fecha(ev.citacion) !== fecha(new Date()) ? fecha(ev.citacion).slice(0, 5) + ' ' : ''}${hora(ev.citacion)}${ab && ev.citacion > new Date() ? ' · faltan ' + faltan(ev.citacion) : ''}</span>` : ''}${puedeEv(ev) && ab ? `<button class="xs muted" data-a="citar" style="text-decoration:underline;letter-spacing:0">${ev.citacion ? 'cambiar' : '+ hora de citación'}</button>` : ''}</div>
        <h1 style="margin-top:6px">${esc(ev.nombre)}</h1>
        ${des ? `<div class="small muted mt8" style="line-height:1.6">A cargo: <b style="color:#fff">${esc(ev.responsable?.nombre || '—')}</b>${ev.responsable?.cargo ? ' (' + esc(ev.responsable.cargo) + ')' : ''}${ev.convoca ? ' · Convoca: ' + esc(ev.convoca) : ''}${puede && esDirector() ? ` · <button data-a="resp" style="text-decoration:underline">cambiar</button>` : ''}<br>
          ${ev.whatsapp ? `<span style="color:#86efac">WhatsApp Mesa: ${esc(fmtWA(ev.whatsapp))}</span> · ` : ''}Salida ${fmtDia(ev.salida)} · <b style="color:#fcd34d">día ${diasEntre(ev.salida, isoDia(hasta()))}</b>${ev.regresoEst ? ' · regreso estimado ' + fmtDia(ev.regresoEst) : ''} · relevo ${ev.relevo || 1}${(ev.recambios || []).length ? ` (${ev.recambios.length} recambio${ev.recambios.length > 1 ? 's' : ''})` : ''}</div>` : ''}
        ${des ? '' : cap ? `<div class="small muted mt8">Instructor/a: <b style="color:#fff">${esc(ev.instructor || '—')}</b>${ev.lugar ? ' · ' + esc(ev.lugar) : ''}${ev.horas ? ' · ' + ev.horas + ' h' : ''}${puede ? ` · <button data-a="editcap" style="text-decoration:underline">editar</button>` : ''}</div>`
        : `<button class="small mt8 row" style="gap:6px;color:${ev.whatsapp ? '#86efac' : 'var(--m)'}" data-a="wa" ${puede ? '' : 'disabled'}>${ic.msg(15)} ${ev.whatsapp ? 'WhatsApp Mesa: ' + esc(fmtWA(ev.whatsapp)) : 'Sin WhatsApp de Mesa'}${puede ? ' · <u>cambiar</u>' : ''}</button>`}
        ${!cap && !des ? `<button class="small mt8 row wrap" style="gap:6px;text-align:left;color:${(ev.aCargo || []).length ? '#fcd34d' : 'var(--m)'}" data-a="acargo" ${puede ? '' : 'disabled'}>★ ${(ev.aCargo || []).length ? 'A cargo del operativo: <b>' + ev.aCargo.map(x => esc([x.cargo, x.nombre].filter(Boolean).join(' · '))).join(' / ') + '</b>' : 'Sin responsable a cargo indicado'}${puede ? ' · <u>cambiar</u>' : ''}</button>` : ''}</div>
      <div class="row wrap" style="flex:1 1 420px;justify-content:flex-end">
        ${ab && puedoSumarme() ? `<button class="btn sm" data-a="sumarme" style="background:#854d0e;border-color:#a16207">${ic.plus()} Sumarme</button>` : ''}${ab && ROLES_CAMPO.includes(st.user?.rol) ? `<button class="btn sm" data-a="campo" style="background:#166534;border-color:#15803d" title="Enviar reportes desde el campo como cualquier efectivo">📱 Modo campo</button>` : ''}${ab ? `<button class="btn ghost sm" data-a="qr">${ic.qr()} Mostrar QR</button><button class="btn ghost sm" data-a="manual">${ic.plus()} Registrar efectivo</button>` : ''}
        ${DEMO && ab ? `<button class="btn ghost sm" data-a="simular" style="border-color:#6b4e0a;color:#fcd34d">Simular llegada</button>${cap ? '' : `<button class="btn ghost sm" data-a="simrep" style="border-color:#6b4e0a;color:#fcd34d">Simular reporte</button>`}` : ''}
        ${des && ab && puede ? `<button class="btn sm" data-a="recambio" style="background:#854d0e;border-color:#a16207">⇄ Recambio</button>` : ''}
        ${des ? `<button class="btn ghost sm" data-a="partediario">${ic.print()} Parte diario</button>` : ''}
        ${des && puede ? `<button class="btn ghost sm" data-a="nomina" style="border-color:#1e3a8a;color:#93c5fd">${ic.print()} Nómina para autoridades</button>` : ''}
        ${cap ? `<button class="btn ghost sm" data-a="asistencia">${ic.print()} Lista de asistencia</button><button class="btn ghost sm" data-a="constancias" style="border-color:#1e3a8a;color:#93c5fd">${ic.dl()} Constancias</button>`
        : `<button class="btn ghost sm" data-a="informe" style="border-color:#1e3a8a;color:#93c5fd">${ic.print()} Informe ejecutivo</button>`}
        ${!cap ? `<button class="btn ghost sm" data-a="tv" style="border-color:#3f3f46">▣ Pantalla grande</button>` : ''}
        <button class="btn ghost sm" data-a="excel">${ic.dl()} Excel</button>
        <button class="btn ghost sm" data-a="print">${ic.print()} Parte</button>
        ${!ab && puede ? `<button class="btn ghost sm" data-a="respaldo">${ic.dl()} Descargar respaldo</button>` : ''}
        ${puede ? (ab ? `<button class="btn red sm" data-a="cerrar">${des ? 'Cerrar despliegue' : 'Cerrar evento'}</button>` : `<button class="btn ghost sm" data-a="reabrir">Reabrir</button>`) : ''}
        ${puedeBorrarEv(ev) ? `<button class="iconbtn" data-a="borrar" title="Eliminar evento" style="color:#f87171">${ic.trash(19)}</button>` : ''}
      </div></div>`;
  }
  function esqueleto() {
    $('#pbody').innerHTML = `<div id="psumar"></div><div class="pgrid">
      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card pad hero" style="${esCap() ? 'background:linear-gradient(140deg,#0f1d3d,#141417 70%);border-color:#1e3a8a' : esDes() ? 'background:linear-gradient(140deg,#2a1d06,#141417 70%);border-color:#854d0e' : ''}"><div class="label" style="color:${esCap() ? '#93c5fd' : esDes() ? '#fcd34d' : '#ff8a82'}">${esCap() ? 'Asistentes a la capacitación' : esDes() ? (ev.estado === 'abierto' ? 'En el despliegue ahora' : 'Efectivos que participaron') : ev.estado === 'abierto' ? 'Presentes en el operativo' : 'Efectivos en el operativo'}</div>
          <div class="bigcount mt8" id="pcount">0</div><div class="chips mt12" id="psub"></div></div>
        <div id="pfalta"></div>
        ${!esCap() ? '<div class="card pad hide" id="paut" style="border-color:#854d0e;background:linear-gradient(140deg,#231a06,#141417 70%)"></div>' : ''}
        ${esDes() ? `<div class="card pad"><div class="label" style="margin-bottom:10px">Relevos</div><div id="prel"></div></div>` : ''}
        ${esCap() ? '' : `<div class="card pad"><div class="row" style="margin-bottom:10px"><div class="label">Móviles y dotaciones</div><span class="xs muted right" id="pmovn"></span></div><div id="pmov"></div>${puedeEv(ev) ? `<button class="btn ghost sm block mt12" data-movmesa>${ic.plus(15)} Agregar móvil</button>` : ''}</div>`}
        <div class="card pad"><div class="label" style="margin-bottom:10px">Por base</div><div id="pbases"></div></div>
        <div class="card pad hide" id="pextc" style="border-color:#854d0e"><div class="label" style="margin-bottom:10px;color:#fcd34d">Otras instituciones</div><div id="pext"></div></div>
        ${esCap() ? '' : `<div class="card pad"><div class="label" style="margin-bottom:10px">Por sector</div><div id="psect"></div></div>`}
        <div class="card pad"><div class="label" style="margin-bottom:10px">Por guardia</div><div id="pguard"></div></div>
        <div class="card pad row" id="pqr" style="gap:14px;cursor:pointer" data-a="qr"></div>
      </div>
      <div class="card" style="overflow:hidden">
        <div class="tabs"><button data-tab="personal">${ic.users(18)} ${esCap() ? 'Asistentes' : 'Personal'} <span class="badge" style="background:#2a2a30" id="tcp">0</span></button>${esCap() ? '<span id="tcr" class="hide"></span>' : `<button data-tab="reportes">${ic.msg()} Reportes de campo <span class="badge" id="tcr">0</span></button><button data-tab="mapa">${ic.pin(17)} Mapa</button><button data-tab="equipo">Equipamiento <span class="badge" id="tceq" style="background:#2a2a30">0</span></button>`}</div>
        <div id="tpersonal">
          <div class="row wrap" style="padding:14px 16px;border-bottom:1px solid var(--b);gap:12px">
            <div class="search" style="width:320px;max-width:100%">${ic.search()}<input class="input" id="fq" style="padding-top:10px;padding-bottom:10px;font-size:15px" placeholder="Buscar por nombre o DNI…" autocomplete="off"></div>
            <div class="chips" id="fchips"></div></div>
          <div id="finfo" class="small muted" style="padding:10px 16px"></div>
          <div id="selbar" class="row wrap hide" style="padding:10px 16px;background:#1f0b0a;border-top:1px solid #4a1612;border-bottom:1px solid #4a1612;gap:10px"></div>
          <div class="tablewrap" style="max-height:calc(100vh - 270px)"><table><thead><tr><th style="width:34px"><input type="checkbox" id="selall" title="Seleccionar todos los que se ven"></th><th>Hora</th><th>Apellido y nombre</th><th class="col-m-hide">DNI</th><th>Base</th><th>Guardia</th>${esDes() ? '<th>Días</th>' : ''}${esCap() ? '' : '<th>Móvil</th><th>Sector / Tarea</th>'}<th class="col-m-hide">Registrado por</th><th></th></tr></thead><tbody id="rows"></tbody></table></div>
        </div>
        <div id="treportes" class="hide">
          <div class="row wrap" style="padding:14px 16px;border-bottom:1px solid var(--b);gap:8px" id="rfil"></div>
          <div id="rlist" style="max-height:calc(100vh - 250px);overflow:auto"></div>
        </div>
        <div id="tmapa" class="hide" style="position:relative">
          <div class="row wrap small" style="padding:10px 16px;gap:12px;border-bottom:1px solid var(--b)" id="mleyenda"></div>
          <div id="mcapas" style="padding:10px 16px;border-bottom:1px solid var(--b)"></div>
          <div id="mapa" style="height:calc(100vh - 250px);min-height:420px;background:#111"></div>
          <div id="mvacio" class="hide card pad small" style="position:absolute;left:50%;top:55%;transform:translate(-50%,-50%);z-index:500;text-align:center;max-width:320px"></div>
        </div>
        <div id="tequipo" class="hide"></div>
      </div></div>
      <div class="card mt16" id="pbita"></div>`;
    $('#fq').oninput = e => { q = e.target.value; filas(); };
    $('#selall').onchange = e => { const vis = filtrados().map(r => r.id); vis.forEach(id => e.target.checked ? sel.add(id) : sel.delete(id)); filas(); };
    pintarTab();
  }
  function pintarTab() {
    $$('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    $('#tpersonal').classList.toggle('hide', tab !== 'personal');
    $('#treportes')?.classList.toggle('hide', tab !== 'reportes');
    $('#tmapa')?.classList.toggle('hide', tab !== 'mapa');
    $('#tequipo')?.classList.toggle('hide', tab !== 'equipo');
    if (tab === 'mapa') abrirMapa();
    if (tab === 'equipo') pintarEquipo();
  }
  function filtrados() {
    const d = soloDigitos(q); const porDni = d.length >= 3 && d.length === q.replace(/[\s.]/g, '').length;
    return regs.filter(r => (!(esDes() || esOp()) || !fe || (fe === 'act') === activo(r)) && (!fb || r.baseId === fb) && (!fg || guardiaDe(r.id) === fg) && (!fm || (fm === '-' ? !r.movilId : r.movilId === fm)) && (!fs || (fs === '-' ? !asig[r.id] : asig[r.id]?.sector === fs)) && (!q.trim() || (porDni ? (st.dni[r.id] || '').includes(d) : coincide(norm(r.nombre), q))));
  }
  function resumen() {
    pintarAutoridades(); pintarSumarme(); badgeEquipo(); pintarTV(); pintarFaltaSalida();
    const n = regs.length;
    const nAct = regs.filter(activo).length;
    $('#pcount').textContent = (esDes() || esOp()) && ev.estado === 'abierto' ? nAct : n;
    $('#tcp').textContent = esDes() || (esOp() && ev.estado === 'abierto') ? nAct : n;
    const hace10 = Date.now() - 10 * 60000;
    const recientes = regs.filter(r => r.hora && r.hora.getTime() > hace10).length;
    const nb = new Set(regs.map(r => r.baseId)).size;
    const t = turno();
    if (esDes()) pintarRelevos();
    $('#psub').innerHTML = esDes() ? `<span class="chip">${n - nAct} regresaron</span><span class="chip">${nb} base${nb === 1 ? '' : 's'}</span><span class="chip" style="color:#fcd34d;border-color:#854d0e">Relevo ${ev.relevo || 1}</span><span class="chip">Día ${diasEntre(ev.salida, isoDia(hasta()))}</span>` : `${esOp() && n - nAct && ev.estado === 'abierto' ? `<span class="chip" style="color:#c4b5fd;border-color:#4c1d95">${n - nAct} con salida · ${n} en total</span>` : ''}<span class="chip" style="color:#86efac;border-color:#14532d">▲ +${recientes} últimos 10 min</span><span class="chip">${nb} base${nb === 1 ? '' : 's'}</span>${t ? `<span class="chip">De turno: Guardia ${t}</span>` : ''}${regs.some(r => r.pendiente) ? '<span class="chip">sincronizando…</span>' : ''}`;
    const nsp = sinPadron().length;
    const nex = regs.filter(r => r.externo).length, nci = regs.filter(r => r.conInstitucion).length;
    if (nex || nci) $('#psub').insertAdjacentHTML('afterbegin', `<span class="chip" style="color:#fcd34d;border-color:#854d0e">${regs.length - nex - nci} ETAC${nci ? ` + ${nci} ETAC con otra inst.` : ''}${nex ? ` + ${nex} otras inst.` : ''}</span>`);
    if (nsp) $('#psub').insertAdjacentHTML('beforeend', `<button class="chip" data-sinpad style="color:#fcd34d;border-color:#a16207">${nsp} sin padrón</button>`);
    const cnt = {}; regs.forEach(r => cnt[r.baseId] = (cnt[r.baseId] || 0) + 1);
    const max = Math.max(1, ...Object.values(cnt));
    const lista = [...st.bases, ...(cnt.ext ? [BASE_EXT] : [])].sort((a, b) => (cnt[b.id] || 0) - (cnt[a.id] || 0) || a.nombre.localeCompare(b.nombre));
    const ext = regs.filter(r => r.externo || r.conInstitucion);
    $('#pextc')?.classList.toggle('hide', !ext.length);
    if ($('#pext')) { const gi = {}, ge = {}; ext.forEach(r => { const k = etiquetaInst(r) || 'Otra institución'; gi[k] = (gi[k] || 0) + 1; if (r.conInstitucion) ge[k] = (ge[k] || 0) + 1; }); const mx = Math.max(1, ...Object.values(gi));
      $('#pext').innerHTML = Object.entries(gi).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="baserow" style="cursor:default"><span class="n ellipsis" title="${esc(k)}" style="width:170px">${esc(k)}${ge[k] ? `<span class="xs muted"> (${ge[k]} de ETAC)</span>` : ''}</span><div class="bar"><div style="width:${v / mx * 100}%;background:#d97706"></div></div><b>${v}</b></div>`).join(''); }
    $('#pbases').innerHTML = lista.map(b => `<button class="baserow" data-fb="${b.id}" style="${fb && fb !== b.id ? 'opacity:.35' : ''}"><span class="n ellipsis">${esc(b.nombre)}</span><div class="bar"><div style="width:${(cnt[b.id] || 0) / max * 100}%;background:${col(b.id)}"></div></div><b>${cnt[b.id] || 0}</b></button>`).join('') || '<div class="muted small">Sin bases cargadas.</div>';
    pintarMoviles();
    const cs = {}; let sinS = 0; regs.forEach(r => { const a = asig[r.id]; if (a?.sector) cs[a.sector] = (cs[a.sector] || 0) + 1; else sinS++; });
    const maxs = Math.max(1, sinS, ...Object.values(cs));
    if ($('#psect')) $('#psect').innerHTML = Object.entries(cs).sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true })).map(([k, v]) => `<button class="baserow" data-fs="${esc(k)}" style="${fs && fs !== k ? 'opacity:.35' : ''}"><span class="n ellipsis" title="${esc(k)}" style="width:150px">${esc(k)}</span><div class="bar"><div style="width:${v / maxs * 100}%;background:${colorTexto(k)}"></div></div><b>${v}</b></button>`).join('')
      + `<button class="baserow" data-fs="-" style="${fs && fs !== '-' ? 'opacity:.35' : ''}"><span class="n" style="width:150px;color:var(--m)">Sin asignar</span><div class="bar"><div style="width:${sinS / maxs * 100}%;background:#52525b"></div></div><b>${sinS}</b></button>`;
    const cg = { A: 0, B: 0, C: 0, '': 0 }; regs.forEach(r => cg[guardiaDe(r.id)] = (cg[guardiaDe(r.id)] || 0) + 1);
    const maxg = Math.max(1, ...Object.values(cg));
    $('#pguard').innerHTML = [...GUARDIAS, ''].filter(g => g || cg['']).map(g => `<button class="baserow" data-fg="${g || '-'}" style="${fg && fg !== g ? 'opacity:.35' : ''}"><span class="n">${g ? 'Guardia ' + g : 'Sin guardia'}${g && g === t ? ' <span class="gchip turno" style="height:18px;font-size:10px">TURNO</span>' : ''}</span><div class="bar"><div style="width:${cg[g] / maxg * 100}%;background:${g === t ? '#22c55e' : '#71717a'}"></div></div><b>${cg[g]}</b></button>`).join('');
    const opT = esOp() && ev.estado === 'abierto';
    $('#fchips').innerHTML = (esDes() || (opT && (n - nAct || conSalidas(est))) ? [['act', esDes() ? `Siguen allá (${nAct})` : `Presentes (${nAct})`], ['reg', esDes() ? `Regresaron (${n - nAct})` : `Con salida (${n - nAct})`], ['', `Todos (${n})`]].map(([k, t]) => `<button class="chip ${fe === k ? 'on' : ''}" data-fe="${k}" style="${fe === k ? `background:${esDes() ? '#a16207' : '#6d28d9'};border-color:${esDes() ? '#a16207' : '#6d28d9'}` : ''}">${t}</button>`).join('') + '<span style="width:8px"></span>' : '')
      + (opT && nAct && puedeEv(ev) ? `<button class="chip" data-salpres style="background:#4c1d95;border-color:#6d28d9;color:#fff;font-weight:700">⏏ Dar salida a presentes (${nAct})</button><span style="width:8px"></span>` : '') + `<button class="chip ${fb || fg || fs || fm ? '' : 'on'}" data-fb="">${esDes() ? 'Todas las bases' : `Todas (${n})`}</button>` + (fs ? `<button class="chip on" data-fs="${esc(fs)}">${fs === '-' ? 'Sin asignar' : esc(fs)} ✕</button>` : '') + (fm ? `<button class="chip on" data-fm="${esc(fm)}">${fm === '-' ? 'Sin móvil' : esc(st.mmap[fm]?.nombre || regs.find(r => r.movilId === fm)?.movilNombre || 'Móvil')} ✕</button>` : '') + lista.filter(b => cnt[b.id] || fb === b.id).map(b => `<button class="chip ${fb === b.id ? 'on' : ''}" data-fb="${b.id}"><span class="dot" style="background:${fb === b.id ? '#fff' : col(b.id)}"></span>${esc(b.nombre)} (${cnt[b.id] || 0})</button>`).join('')
      + GUARDIAS.filter(g => cg[g]).map(g => `<button class="chip ${fg === g ? 'on' : ''}" data-fg="${g}">Guardia ${g} (${cg[g]})</button>`).join('');
    const pq = $('#pqr');
    if (pq && ev && ev.estado === 'abierto' && !pq.dataset.ok) {
      pq.dataset.ok = '1';
      pq.innerHTML = `<div class="qrbox" style="padding:6px;border-radius:8px;width:92px;flex:none" id="pqrimg"></div><div class="small muted" style="line-height:1.5"><b style="color:#fff;font-size:14px">Link de registro</b><br>Código ${esc(eid)}<br><span style="color:#ff8a82;font-weight:700">Tocá para ampliar o compartir</span></div>`;
      dibujarQR($('#pqrimg'), linkRegistro(eid), 256).catch(() => { $('#pqrimg').innerHTML = '<div class="xs" style="color:#000">QR sin conexión</div>'; });
    } else if (pq && ev && ev.estado !== 'abierto') { pq.dataset.ok = ''; pq.innerHTML = `<div class="small muted">Evento cerrado · no acepta registros nuevos.</div>`; }
  }
  // Nuevo ingreso cargado por la Mesa (vuelve otro día). Si no tenía salida, se pide a qué hora salió
  function modalReingresoMesa(pid, alFinal) {
    const r = regs.find(x => x.id === pid); if (!r) return;
    const t = turnosDe(r, est), u = t.at(-1), ahora = Date.now();
    const loc = ms => { const x = new Date(ms); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
    if (!u.hasta && ahora - u.desde < 8 * 3600000) return toast(`${esc(r.nombre)} ya está presente desde las ${hora(new Date(u.desde))}.`, 'info');
    const m = modal(`<h2>Nuevo ingreso</h2><div class="small mt8"><b>${esc(r.nombre)}</b></div>
      <div class="small muted mt8">${u.hasta ? `Salió el ${fechaHora(new Date(u.hasta))}.` : `Ingresó el ${fechaHora(new Date(u.desde))} y <b style="color:#fcd34d">no tiene salida cargada</b>.`}</div>
      ${u.hasta ? '' : `<label class="field"><span class="label">¿A qué hora salió del turno anterior?</span><input class="input" id="rsal" type="datetime-local" value="${loc(salidaSugerida(u.desde))}"></label>`}
      <label class="field"><span class="label">Nuevo ingreso</span><input class="input" id="ring" type="datetime-local" value="${loc(ahora)}"></label>
      <div id="rerr" class="small mt12" style="color:#f87171"></div>
      <button class="btn big block mt16" id="rok" style="background:#6d28d9;border-color:#6d28d9">Registrar nuevo ingreso</button>`);
    const ingDef = $('#ring', m.el).value;
    $('#rok', m.el).onclick = async () => {
      const err = x => { $('#rerr', m.el).textContent = x; };
      const vIng = $('#ring', m.el).value, hi = vIng === ingDef ? Date.now() : new Date(vIng).getTime();
      const sal = u.hasta || new Date($('#rsal', m.el).value).getTime();
      if (!isFinite(hi) || !isFinite(sal)) return err('Completá las horas.');
      if (sal < u.desde) return err('La salida no puede ser antes del ingreso anterior.');
      if (hi <= sal) return err('El nuevo ingreso tiene que ser después de la salida.');
      const nt = t.map(x => ({ desde: x.desde, hasta: x.hasta })); nt[nt.length - 1].hasta = sal; nt.push({ desde: hi, hasta: null });
      try {
        await db.setTurnos(eid, [{ pid, turnos: nt }], por());
        estRaw[pid] = { ...(estRaw[pid] || {}), turnos: nt }; est = conIngresos(estRaw, ing);
        log('llegada', `Nuevo ingreso (Mesa): ${r.nombre} · ${fechaHora(new Date(hi))}${u.hasta ? '' : ` · salida anterior ${fechaHora(new Date(sal))}`}`);
        m.close(); toast(`${esc(r.nombre)}: nuevo ingreso registrado`); resumen(); filas(); alFinal?.();
      } catch (er) { err(errorMsg(er)); }
    };
  }
  // Volvieron sin que se les diera salida del turno anterior: la Mesa carga la hora
  function pintarFaltaSalida() {
    const box = $('#pfalta'); if (!box) return;
    const lista = esOp() ? regs.filter(r => faltaSalida(r, est)) : [];
    box.innerHTML = lista.length && puedeEv(ev) ? `<div class="card pad mt16" style="border-color:#a16207;background:linear-gradient(140deg,#2a1d06,#141417 70%)"><div class="label" style="color:#fcd34d">Volvieron sin salida del turno anterior (${lista.length})</div>
      <div class="xs muted mt8">Hasta cargarla, ese turno no suma horas.</div>
      ${lista.map(r => { const f = turnosDe(r, est).find(x => x.falta); return `<div class="row mt12" style="gap:8px"><div class="grow small"><b>${esc(r.nombre)}</b><div class="xs muted">Ingreso ${fechaHora(new Date(f.desde))}</div></div><button class="btn sm" data-faltasal="${r.id}" style="background:#a16207;border-color:#a16207">Cargar salida</button></div>`; }).join('')}</div>` : '';
  }
  function modalFaltaSalida(pid) {
    const r = regs.find(x => x.id === pid); if (!r) return;
    const t = turnosDe(r, est), i = t.findIndex(x => x.falta); if (i < 0) return;
    const sig = t[i + 1]?.desde || Date.now();
    const loc = ms => { const x = new Date(ms); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
    const m = modal(`<h2>Salida del turno anterior</h2><div class="small mt8"><b>${esc(r.nombre)}</b></div><div class="small muted mt8">Ingresó el ${fechaHora(new Date(t[i].desde))} y volvió el ${fechaHora(new Date(sig))}.</div>
      <label class="field"><span class="label">¿A qué hora salió?</span><input class="input" id="fsal" type="datetime-local" value="${loc(salidaSugerida(t[i].desde, sig))}"></label>
      <div id="ferr" class="small mt12" style="color:#f87171"></div><button class="btn big block mt16" id="fok" style="background:#a16207;border-color:#a16207">Guardar salida</button>`);
    $('#fok', m.el).onclick = async () => {
      const sal = new Date($('#fsal', m.el).value).getTime();
      if (!isFinite(sal) || sal < t[i].desde || sal >= sig) return $('#ferr', m.el).textContent = `La salida tiene que estar entre ${fechaHora(new Date(t[i].desde))} y ${fechaHora(new Date(sig))}.`;
      const nt = t.map(x => ({ desde: x.desde, hasta: x.hasta })); nt[i].hasta = sal;
      try { await db.setTurnos(eid, [{ pid, turnos: nt }], por()); estRaw[pid] = { ...(estRaw[pid] || {}), turnos: nt }; est = conIngresos(estRaw, ing); log('salida', `Salida cargada (turno anterior) ${r.nombre}: ${fechaHora(new Date(sal))}`); m.close(); toast('Salida guardada'); resumen(); filas(); }
      catch (er) { $('#ferr', m.el).textContent = errorMsg(er); }
    };
  }
  // Operativos: ingreso, salida y horas de cada efectivo
  function celdaTurno(r, puede) {
    const t = turnosDe(r, est), u = t[t.length - 1], fin = (ev.cierre || new Date()).getTime();
    const multi = t.length > 1 || fecha(new Date(t[0].desde)) !== fecha(new Date(fin));
    const fh = ms => (multi ? fecha(new Date(ms)).slice(0, 5) + ' ' : '') + hora(new Date(ms));
    const linea = u.hasta ? `<span style="color:#c4b5fd">salió ${hora(new Date(u.hasta))}</span>` : `<span style="color:#86efac">● presente</span>`;
    return `<button ${puede ? `data-salida="${r.id}"` : 'disabled'} style="text-align:left;white-space:nowrap" title="Ingreso, salida y horas"><span style="color:#d4d4d8">${fh(u.desde)}</span>${t.length > 1 ? ` <span class="xs" style="color:#fcd34d">${t.length}° turno</span>` : ''}<div class="xs">${linea} · ${fmtHoras(horasDe(r, est, fin))} h</div></button>`;
  }
  function modalSalida(ids, cerrar = false) {
    const lista = ids.map(id => regs.find(r => r.id === id)).filter(Boolean);
    const pres = lista.filter(r => presente(r, est)), fuera = lista.filter(r => !presente(r, est));
    const uno = lista.length === 1 ? lista[0] : null, abierto = ev.estado === 'abierto';
    const loc = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    return new Promise(res => {
      let listo = false; const fin = v => { if (!listo) { listo = true; res(v); } };
      const m = modal(`<h2>${cerrar ? 'Cerrar el evento' : 'Dar salida'}</h2>
        <div class="small muted mt8">${cerrar ? `Hay <b style="color:#fff">${pres.length} presente${pres.length === 1 ? '' : 's'}</b>. Elegí la hora de salida: sus horas se cuentan hasta ahí. Después se cierra el evento.` : uno ? `<b style="color:#fff">${esc(uno.nombre)}</b>` : `${lista.length} efectivos seleccionados`}</div>
        ${uno ? `<div class="card pad mt12 small" style="line-height:1.7">${turnosDe(uno, est).map((t, i) => `Turno ${i + 1}: ${fechaHora(new Date(t.desde))} → ${t.hasta ? fechaHora(new Date(t.hasta)) : '<span style="color:#86efac">presente</span>'}`).join('<br>')}<div class="mt8">Total: <b>${fmtHoras(horasDe(uno, est, (ev.cierre || new Date()).getTime()))} h</b></div></div>` : ''}
        ${uno && movilesDe(uno.id).length ? `<div class="xs muted mt8">Móviles: ${movilesDe(uno.id).map(x => `${esc(x.nombre)} ${hora(new Date(x.ini))}${x.fin ? '–' + hora(new Date(x.fin)) : ''}`).join(' · ')}</div>` : ''}
        ${pres.length && abierto ? `<label class="field"><span class="label">Hora de salida</span><input class="input" id="shora" type="datetime-local" value="${loc(new Date())}"></label>
          ${!cerrar ? `<label class="field"><span class="label">Se retira${pres.length > 1 ? 'n' : ''} en <span class="muted2">(opcional)</span></span><select class="input" id="smov"><option value="">${pres.length === 1 ? `El mismo móvil (${esc(pres[0].movilNombre || 'sin móvil')})` : 'El móvil en el que está cada uno'}</option>${dotaciones().filter(d => d.id !== '-').map(d => `<option value="${esc(d.id)}">${esc(d.nombre)}</option>`).join('')}<option value="-">Por sus medios (sin móvil)</option></select></label>` : ''}
          ${(() => { const q = enUso(equipo).filter(x => pres.some(r => r.id === x.pid)); return q.length ? `<div class="card pad mt12 small" style="border-color:#a16207;background:#1c1606"><b style="color:#fcd34d">Tienen equipo sin devolver (${q.length})</b>${porEfectivo(q).slice(0, 6).map(f => `<div class="xs mt8">${esc(f.nombre)}: ${f.items.map(x => esc(txtEq(x))).join(' · ')}</div>`).join('')}<label class="row mt12" style="gap:8px"><input type="checkbox" id="sdev" checked style="width:18px;height:18px"> Registrar la devolución con la salida</label></div>` : ''; })()}
          ${!uno && fuera.length ? `<div class="xs muted">${fuera.length} ya tenía${fuera.length === 1 ? '' : 'n'} salida: no se toca${fuera.length === 1 ? '' : 'n'}.</div>` : ''}
          <div id="serr" class="small mt12" style="color:#f87171"></div>
          <button class="btn big block mt16" id="sok" style="background:#6d28d9;border-color:#6d28d9">${cerrar ? 'Dar salida y cerrar el evento' : pres.length > 1 ? `Dar salida a ${pres.length}` : 'Dar salida'}</button>` : ''}
        ${uno && !pres.length && abierto ? `<button class="btn block mt16" data-reingpanel="${uno.id}" style="background:#6d28d9;border-color:#6d28d9">Registrar nuevo ingreso (vuelve hoy)</button><button class="btn ghost block mt8" id="sdes">Deshacer la salida (sigue presente)</button><div class="xs muted mt8">Si vuelve otra noche, que escanee el QR y toque “Registrar nuevo ingreso”.</div>` : ''}
        ${!uno && !pres.length ? '<div class="small mt12">Ninguno de los seleccionados está presente.</div>' : ''}
        ${cerrar ? '<button class="btn ghost block mt8" id="ssin">Cerrar sin dar salida (cuentan hasta el cierre)</button>' : ''}`, { onClose: () => fin(false) });
      const guardar = async (cambios, texto) => {
        await db.setTurnos(eid, cambios, por());
        cambios.forEach(x => { estRaw[x.pid] = { ...(estRaw[x.pid] || {}), turnos: x.turnos }; }); est = conIngresos(estRaw, ing);
        log('salida', texto); sel.clear(); resumen(); filas();
      };
      const ok = $('#sok', m.el); const horaDef = $('#shora', m.el)?.value;
      if (ok) ok.onclick = async () => {
        const v = $('#shora', m.el).value; const err = t => { $('#serr', m.el).textContent = t; };
        // Si no tocó la hora, vale "ahora" exacto (el campo sólo muestra minutos)
        let hs = v === horaDef ? Date.now() : new Date(v).getTime();
        pres.forEach(r => { const d = turnosDe(r, est).at(-1).desde; if (hs < d && d - hs < 60000) hs = d; });
        if (!isFinite(hs)) return err('Indicá la fecha y hora de salida.');
        if (hs > Date.now() + 3 * 3600000) return err('La salida no puede ser más de 3 horas adelante.');
        const antes = pres.find(r => { const t = turnosDe(r, est); return hs < t[t.length - 1].desde; });
        if (antes) return err(`La salida no puede ser antes del ingreso de ${antes.nombre} (${fechaHora(new Date(turnosDe(antes, est).at(-1).desde))}).`);
        ok.disabled = true; ok.textContent = 'Guardando…';
        try {
          if ($('#sdev', m.el)?.checked) { const q = enUso(equipo).filter(x => pres.some(r => r.id === x.pid)); await devolver(q, hs); if (q.length) log('equipo', `Devolución con la salida: ${q.length} equipos`); }
          const smov = $('#smov', m.el)?.value;
          if (smov) { await moverDotaciones([{ pids: pres.map(r => r.id), dest: smov, chofer: smov === '-' ? '' : undefined }], hs); log('movil', `Se retira${pres.length > 1 ? 'n' : ''} en ${nombreMov(smov)}: ${pres.map(r => r.nombre).join(', ')}`); }
          await guardar(pres.map(r => { const t = turnosDe(r, est); t[t.length - 1].hasta = hs; return { pid: r.id, turnos: t }; }),
            `Salida ${fechaHora(new Date(hs))}: ${pres.length === 1 ? pres[0].nombre : pres.length + ' efectivos'}`);
          toast(pres.length === 1 ? 'Salida registrada' : `Salida registrada a ${pres.length} efectivos`); listo = true; m.close(); res(true);
        } catch (er) { ok.disabled = false; ok.textContent = 'Dar salida'; err(errorMsg(er)); }
      };
      const des = $('#sdes', m.el);
      if (des) des.onclick = async () => {
        try { const t = turnosDe(uno, est); t[t.length - 1].hasta = null; await guardar([{ pid: uno.id, turnos: t }], `Se deshizo la salida de ${uno.nombre}`); toast('Sigue presente'); listo = true; m.close(); res(true); }
        catch (er) { toast(esc(errorMsg(er)), 'err'); }
      };
      const sin = $('#ssin', m.el); if (sin) sin.onclick = () => { listo = true; m.close(); res(true); };
      const rp = $('[data-reingpanel]', m.el); if (rp) rp.onclick = () => { listo = true; m.close(); res(false); modalReingresoMesa(uno.id); };
    });
  }
  function filas() {
    const lista = filtrados().sort((a, b) => b.hora - a.hora);
    const ahora = Date.now(); const t = turno();
    $('#finfo').innerHTML = `Mostrando <b style="color:#fff">${lista.length}</b> de ${regs.length} efectivos${q.trim() ? ` · búsqueda “${esc(q)}”` : ''}${fb ? ` · Base ${esc(baseNombre(fb))}` : ''}${fg ? ` · Guardia ${fg}` : ''}${fs ? ` · ${fs === '-' ? 'Sin sector' : esc(fs)}` : ''}${fm ? ` · ${fm === '-' ? 'Sin móvil' : esc(regs.find(r => r.movilId === fm)?.movilNombre || '')}` : ''}`;
    const puede = puedeEv(ev); const cap = esCap(), des = esDes();
    for (const id of [...sel]) if (!regs.some(r => r.id === id)) sel.delete(id);
    const sb = $('#selbar'); sb.classList.toggle('hide', !sel.size);
    sb.innerHTML = sel.size ? `<b>${sel.size} seleccionado${sel.size > 1 ? 's' : ''}</b>${cap ? '' : `<button class="btn red sm" data-asig="sel">${ic.pin(15)} Asignar sector / tarea</button><button class="btn ghost sm" data-quitar="sel">Quitar asignación</button>`}${!cap && puede ? `<button class="btn ghost sm" data-movmesa="sel">🚒 Pasar a un móvil</button>` : ''}${des && puede ? `<button class="btn sm" data-fechas="sel" style="background:#854d0e;border-color:#a16207">Salida / regreso</button>` : ''}${esOp() && puede && ev.estado === 'abierto' ? `<button class="btn sm" data-salida="sel" style="background:#4c1d95;border-color:#6d28d9">⏏ Dar salida</button>` : ''}<button class="btn ghost sm right" data-limpiar>Limpiar selección</button>` : '';
    const sa = $('#selall'); if (sa) { const vis = lista.map(r => r.id); sa.checked = vis.length > 0 && vis.every(id => sel.has(id)); }
    $('#rows').innerHTML = lista.map(r => {
      const nuevo = nuevos.has(r.id) && ahora - nuevos.get(r.id) < 90000;
      const por = r.porId === r.id ? 'Él/ella mismo/a' : (r.porNombre || '—');
      const g = guardiaDe(r.id);
      const a = asig[r.id];
      return `<tr class="${nuevo ? 'nuevo' : ''}" style="${sel.has(r.id) ? 'background:rgba(227,36,27,.10)' : ''}${(des || (esOp() && ev.estado === 'abierto')) && !activo(r) ? ';opacity:.55' : ''}"><td><input type="checkbox" data-sel="${r.id}" ${sel.has(r.id) ? 'checked' : ''}></td><td class="muted">${des ? `<span class="xs">${fecha(r.hora).slice(0, 5)}</span><br>` : ''}${esOp() ? celdaTurno(r, puede) : hora(r.hora)}</td>
        <td><div class="row" style="gap:10px">${avatar(r.nombre, col(r.baseId))}<span class="b">${esc(r.nombre)}</span>${r.sinPadron && !st.pmap[r.id] ? '<button class="tag" data-sinpad style="background:#a16207;border:0;cursor:pointer" title="Se registró sin figurar en el padrón">SIN PADRÓN</button>' : ''}${nuevo ? '<span class="tag">NUEVO</span>' : ''}${r.pendiente ? '<span class="tag gray">enviando</span>' : ''}</div></td>
        <td class="col-m-hide" style="color:#c4c4cc">${st.dni[r.id] ? fmtDni(st.dni[r.id]) : '***' + esc(st.pmap[r.id]?.dniFin || '')}</td>
        <td><span class="row" style="gap:7px"><span style="width:9px;height:9px;border-radius:50%;background:${col(r.baseId)};flex:none"></span>${esc(origen(r))}</span>${r.externo ? `<div class="xs" style="color:#fcd34d">${esc(r.cargo || 'Otra institución')}</div>` : ''}${r.conInstitucion ? `<div class="xs" style="color:#fcd34d">Con ${esc(etiquetaInst(r))}</div>` : ''}</td>
        <td>${g ? `<span class="gchip ${g === t ? 'turno' : ''}" title="${g === t ? 'De turno' : t ? 'De franco' : ''}">${g}</span>${t && g !== t ? ' <span class="xs muted col-m-hide">franco</span>' : ''}` : '<span class="muted">—</span>'}</td>
        ${des ? (() => { const pe = periodosDe(r, est), u = pe[pe.length - 1], d = diasDe(r, est, hasta()); return `<td><button ${puede ? `data-fechas="${r.id}"` : 'disabled'} style="text-align:left"><span style="white-space:nowrap"><b style="font-size:16px">${d}</b> <span class="xs muted">día${d === 1 ? '' : 's'}</span></span><div class="xs" style="white-space:nowrap;color:${u.regreso ? '#9a9aa3' : '#fcd34d'}">${u.regreso ? 'Volvió ' + fmtDia(u.regreso).slice(0, 5) : 'R' + relevoDe(r, ev) + ' · salió ' + fmtDia(u.salida).slice(0, 5)}</div></button></td>`; })() : ''}
        ${cap ? '' : `<td>${r.movilId ? `<button data-fm="${esc(r.movilId)}" style="text-align:left"><b>${esc(String(r.movilNombre || '').replace(/^Móvil\s*/i, ''))}</b>${r.chofer ? ' <span class="tag" style="background:#1e3a8a">CHOFER</span>' : ''}</button>` : '<span class="muted xs">—</span>'}</td>`}
        ${cap ? '' : `<td><button data-asig="${r.id}" style="text-align:left;max-width:240px">${a ? `<span class="tag" style="background:${colorTexto(a.sector || a.tarea)};white-space:normal">${esc(a.sector || 'Sin sector')}</span>${a.tarea ? `<div class="xs muted" style="margin-top:3px">${esc(a.tarea)}</div>` : ''}` : `<span class="xs" style="color:#ff8a82;text-decoration:underline">Asignar</span>`}</button></td>`}
        <td class="col-m-hide muted">${esc(por)}</td>
        <td style="text-align:right">${puede ? `<button class="iconbtn" title="Quitar registro" data-del="${r.id}">${ic.trash()}</button>` : ''}</td></tr>`;
    }).join('') || `<tr><td colspan="11" class="muted" style="padding:30px;text-align:center">${regs.length ? 'Sin coincidencias.' : 'Todavía no se registró nadie. Compartí el QR o el link.'}</td></tr>`;
  }
  const EST = { nuevo: ['NUEVO', '#ff3b30'], visto: ['VISTO', '#60a5fa'], resuelto: ['RESUELTO', '#22c55e'] };
  function reportes() {
    if (!$('#rlist')) return;
    const sinLeer = reps.filter(r => r.estado === 'nuevo').length;
    const tb = $('#tcr'); tb.textContent = sinLeer; tb.style.display = sinLeer ? '' : 'none';
    const cnt = { abiertos: reps.filter(r => r.estado !== 'resuelto').length, todos: reps.length, atencion: reps.filter(r => r.tipo === 'atencion').length, urgente: reps.filter(r => r.tipo === 'urgente').length };
    const pac = reps.filter(r => r.tipo === 'atencion').reduce((s, r) => s + (r.pacientes || 0), 0);
    $('#rfil').innerHTML = [['abiertos', 'Pendientes'], ['todos', 'Todos'], ['atencion', 'Atenciones'], ['urgente', 'Urgentes']].map(([k, t]) => `<button class="chip ${frep === k ? 'on' : ''}" data-fr="${k}">${t} (${cnt[k]})</button>`).join('')
      + `<span class="small muted right">${pac} paciente${pac === 1 ? '' : 's'} atendido${pac === 1 ? '' : 's'} · ${TRIAGE.map(t => { const n = reps.filter(r => r.triage === t.id).reduce((s, r) => s + (r.pacientes || 1), 0); return n ? `<span style="color:${t.c};font-weight:800">● ${n}</span>` : ''; }).join(' ')}</span>`;
    let l = reps;
    if (frep === 'abiertos') l = l.filter(r => r.estado !== 'resuelto');
    if (frep === 'atencion' || frep === 'urgente') l = l.filter(r => r.tipo === frep);
    const ord = r => (r.estado === 'nuevo' ? 0 : r.estado === 'visto' ? 1 : 2) * 10 + (r.tipo === 'urgente' ? 0 : 1);
    l = l.slice().sort((a, b) => ord(a) - ord(b) || b.hora - a.hora);
    $('#rlist').innerHTML = l.map(r => {
      const t = tipoRep(r.tipo), tr = triageDe(r.triage), [et, ec] = EST[r.estado] || EST.nuevo;
      return `<div class="rep ${r.estado === 'nuevo' ? 'nuevo' : ''} ${r.estado === 'nuevo' && r.tipo === 'urgente' ? 'urg' : ''}" style="border-left-color:${t.c}">
        <div class="row wrap" style="gap:8px"><span class="tag" style="background:${t.c}">${esc(t.t.toUpperCase())}</span>${tr ? `<span class="tag" style="background:${tr.c}">${tr.t.toUpperCase()}${r.pacientes ? ' · ' + r.pacientes + ' pac.' : ''}</span>` : ''}
          <span class="tag" style="background:transparent;border:1px solid ${ec};color:${ec}">${et}</span><span class="muted small right">${hora(r.hora)}</span></div>
        <div class="row mt8" style="gap:10px">${avatar(r.autorNombre, col(r.autorBaseId))}<div><b>${esc(r.autorNombre)}</b><div class="xs muted">Base ${esc(baseNombre(r.autorBaseId))}${guardiaDe(r.autorId) ? ' · Guardia ' + guardiaDe(r.autorId) : ''}</div></div></div>
        <div class="mt8" style="white-space:pre-wrap;font-size:15px">${esc(r.texto)}</div>
        ${r.lugar || r.geo ? `<div class="row small muted mt8 wrap">${ic.pin(14)} ${esc(r.lugar || '')}${r.geo ? ` <button data-vermapa="${r.id}" style="color:#60a5fa;text-decoration:underline">Ver en el mapa (±${Math.round(r.geo.acc || 0)} m)</button> · <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${r.geo.lat},${r.geo.lng}" style="color:#60a5fa">Google Maps</a>` : ''}</div>` : ''}
        ${r.respuesta ? `<div class="mt8 small" style="background:#0f2a1a;border:1px solid #166534;border-radius:10px;padding:8px 10px"><b style="color:#86efac">${esc(r.respPor || 'Mesa')}:</b> ${esc(r.respuesta)}</div>` : ''}
        <div class="row wrap mt12" style="gap:8px">
          ${r.estado === 'nuevo' ? `<button class="btn ghost sm" data-rv="${r.id}">${ic.check('#60a5fa', 16)} Marcar visto</button>` : ''}
          <button class="btn ghost sm" data-rr="${r.id}">${ic.msg(16)} Responder</button>
          ${r.estado !== 'resuelto' ? `<button class="btn ghost sm" data-rs="${r.id}">${ic.check('#22c55e', 16)} Resuelto</button>` : ''}
          ${esDirector() ? `<button class="iconbtn right" data-rdel="${r.id}" title="Borrar reporte" style="width:36px;height:36px">${ic.trash(16)}</button>` : ''}
        </div></div>`;
    }).join('') || `<div class="muted" style="padding:30px;text-align:center">${reps.length ? 'No hay reportes en este filtro.' : 'Todavía no hay reportes. Los efectivos registrados pueden enviarlos desde su celular (mismo link del QR).'}</div>`;
  }
  let feIni = false;
  function todo() {
    if (ev === undefined) return; cabecera(); if (ev === null) return;
    if (!feIni) { feIni = true; if (ev.estado !== 'abierto') fe = ''; }
    const clave = `${ev.categoria}|${ev.estado}`;
    if (!$('#pcount') || $('#pbody').dataset.cap !== clave) { esqueleto(); $('#pbody').dataset.cap = clave; }
    resumen(); filas(); reportes(); pintarBitacora(); vistaRepsCache = reps; if (mapa) { mapa.pintar(reps); mapa.puntos?.(asig, regs); }
  }

  /* ---------- DESPLIEGUE: relevos, recambio y fechas ---------- */
  function pintarRelevos() {
    const box = $('#prel'); if (!box) return;
    const rs = {}; regs.forEach(r => { const n = relevoDe(r, ev); const x = rs[n] = rs[n] || { n, tot: 0, act: 0, bases: new Set() }; x.tot++; if (activo(r)) x.act++; x.bases.add(r.baseId); });
    const rc = ev.recambios || [];
    box.innerHTML = Object.values(rs).sort((a, b) => a.n - b.n).map(x => {
      const desde = x.n === 1 ? ev.salida : rc.find(r => r.n === x.n)?.dia;
      return `<div class="row" style="padding:8px 0;border-bottom:1px solid #1f1f24;gap:10px"><span class="tag" style="background:${x.n === (ev.relevo || 1) ? '#a16207' : '#3f3f46'}">RELEVO ${x.n}</span>
        <div class="grow xs muted">desde ${fmtDia(desde)} · ${x.bases.size} base${x.bases.size === 1 ? '' : 's'}</div>
        <div style="text-align:right"><b>${x.act}</b><span class="xs muted"> de ${x.tot}</span><div class="xs muted">siguen allá</div></div></div>`;
    }).join('') || '<div class="muted small">Todavía no se registró nadie.</div>';
  }
  function modalRecambio() {
    const act = regs.filter(activo).sort((a, b) => a.nombre.localeCompare(b.nombre));
    const actual = ev.relevo || 1;
    const marcados = new Set(act.filter(r => relevoDe(r, ev) === actual && r.id !== ev.responsable?.pid).map(r => r.id));
    const m = modal(`<h2>Recambio de personal</h2>
      <div class="small muted mt8">Marcá a los que <b style="color:#fff">regresan a su base</b>. El despliegue sigue abierto: los que lleguen después de esto se registran con el mismo QR y quedan como <b style="color:#fcd34d">Relevo ${actual + 1}</b>.</div>
      <label class="field"><span class="label">Fecha de regreso</span><input class="input" id="rcdia" type="date" value="${isoDia(new Date())}"></label>
      <div class="row mt16"><button class="small" data-rtodos style="text-decoration:underline">Marcar / desmarcar todos</button><span class="small muted right" id="rccnt"></span></div>
      <div class="card list mt8" style="max-height:330px;overflow:auto">${act.map(r => `<label class="item" style="padding:9px 12px;cursor:pointer"><input type="checkbox" data-rc="${r.id}" ${marcados.has(r.id) ? 'checked' : ''}><div class="grow"><b>${esc(r.nombre)}</b><div class="xs muted">Base ${esc(baseNombre(r.baseId))} · relevo ${relevoDe(r, ev)} · ${diasDe(r, est, new Date())} días${r.id === ev.responsable?.pid ? ' · <span style="color:#fcd34d">responsable a cargo</span>' : ''}</div></div></label>`).join('') || '<div class="item muted small">No hay nadie en el despliegue.</div>'}</div>
      <div id="rcerr" class="small mt12" style="color:#f87171"></div>
      <button class="btn big block mt16" id="rcok" style="background:#a16207;border-color:#a16207"></button>`);
    const cnt = () => { $('#rccnt', m.el).textContent = `${marcados.size} de ${act.length}`; $('#rcok', m.el).textContent = `Registrar recambio · regresan ${marcados.size}`; };
    cnt();
    m.el.onchange = e => { const cb = e.target.closest('[data-rc]'); if (cb) { cb.checked ? marcados.add(cb.dataset.rc) : marcados.delete(cb.dataset.rc); cnt(); } };
    m.el.onclick = e => { if (e.target.closest('[data-rtodos]')) { const todos = marcados.size !== act.length; $$('[data-rc]', m.el).forEach(cb => { cb.checked = todos; todos ? marcados.add(cb.dataset.rc) : marcados.delete(cb.dataset.rc); }); cnt(); } };
    $('#rcok', m.el).onclick = async () => {
      const dia = $('#rcdia', m.el).value; if (!dia) return $('#rcerr', m.el).textContent = 'Indicá la fecha de regreso.';
      const ids = [...marcados];
      if (!ids.length && !await confirmar('No marcaste a nadie que regrese. ¿Abrir igual un nuevo relevo?', { ok: 'Sí, nuevo relevo' })) return;
      const b = $('#rcok', m.el); b.disabled = true; b.textContent = 'Guardando…';
      try {
        await db.setEstadias(eid, ids.map(id => { const r = regs.find(x => x.id === id); const pe = periodosDe(r, est).map(x => ({ ...x })); pe[pe.length - 1].regreso = dia; return { pid: id, periodos: pe }; }), por());
        const n = actual + 1;
        await db.editarEvento(eid, { relevo: n, recambios: [...(ev.recambios || []), { n, hora: Date.now(), dia, regresan: ids.length }] });
        log('estado', `Recambio: regresan ${ids.length} efectivos (${fmtDia(dia)}). Empieza el relevo ${n}.`);
        m.close(); toast(`Recambio registrado. Los que lleguen ahora son el relevo ${n}.`, 'info');
      } catch (er) { $('#rcerr', m.el).textContent = errorMsg(er); b.disabled = false; cnt(); }
    };
  }
  function modalFechas(ids) {
    const lista = ids.map(id => regs.find(r => r.id === id)).filter(Boolean); if (!lista.length) return;
    const uno = lista.length === 1 ? lista[0] : null;
    const pe = uno ? periodosDe(uno, est) : null; const u = pe ? pe[pe.length - 1] : null;
    const m = modal(`<h2>Salida y regreso</h2><div class="small muted mt8">${uno ? esc(uno.nombre) : lista.length + ' efectivos seleccionados'} · los días se cuentan desde que sale de la base hasta que regresa, ambos incluidos.</div>
      ${uno && pe.length > 1 ? `<div class="small mt12">Períodos anteriores: ${pe.slice(0, -1).map(x => `${fmtDia(x.salida)} → ${fmtDia(x.regreso)}`).join(' · ')}</div>` : ''}
      <div class="row" style="gap:12px;align-items:flex-start">
        <label class="field grow"><span class="label">Salida de la base</span><input class="input" id="fsal" type="date" value="${uno ? u.salida || '' : ''}" placeholder="sin cambios"></label>
        <label class="field grow"><span class="label">Regreso <span class="muted2">(vacío = sigue allá)</span></span><input class="input" id="freg" type="date" value="${uno ? u.regreso || '' : ''}"></label></div>
      ${!uno ? '<div class="xs muted mt8">Lo que dejes vacío no se cambia. Para que vuelvan a figurar como “siguen allá”, usá el botón de abajo.</div>' : ''}
      <div id="ferr" class="small mt12" style="color:#f87171"></div>
      <button class="btn red big block mt16" id="fok">Guardar</button>
      ${uno && u.regreso && ev.estado === 'abierto' ? `<button class="btn ghost block mt8" id="freinc">Vuelve a incorporarse (nuevo período desde hoy)</button>` : ''}
      ${!uno ? `<button class="btn ghost block mt8" id="fsigue">Marcar que siguen allá (borrar regreso)</button>` : ''}`);
    const guardar = async (fn, txt) => {
      try { await db.setEstadias(eid, lista.map(r => { const p = periodosDe(r, est).map(x => ({ ...x })); fn(p); return { pid: r.id, periodos: p }; }), por()); log('estado', txt); m.close(); toast('Fechas actualizadas'); }
      catch (er) { $('#ferr', m.el).textContent = errorMsg(er); }
    };
    $('#fok', m.el).onclick = () => {
      const sal = $('#fsal', m.el).value, reg = $('#freg', m.el).value;
      if (sal && reg && reg < sal) return $('#ferr', m.el).textContent = 'El regreso no puede ser antes de la salida.';
      const quien = uno ? uno.nombre : `${lista.length} efectivos`;
      guardar(p => { const x = p[p.length - 1]; if (sal) x.salida = sal; if (uno) x.regreso = reg || null; else if (reg) x.regreso = reg; }, `${quien}: salida ${fmtDia(sal) || 'sin cambios'}${reg ? ', regreso ' + fmtDia(reg) : uno ? ', sigue allá' : ''}`);
    };
    $('#freinc', m.el)?.addEventListener('click', () => guardar(p => p.push({ salida: isoDia(new Date()), regreso: null }), `${uno.nombre} vuelve a incorporarse`));
    $('#fsigue', m.el)?.addEventListener('click', () => guardar(p => { p[p.length - 1].regreso = null; }, `${lista.length} efectivos siguen en el despliegue`));
  }

  /* ---------- EQUIPAMIENTO: quién tiene qué ---------- */
  const tiposEquipo = () => {
    const out = [...TIPOS_EQUIPO];
    const add = t => { if (t && !out.some(x => mismoTipo(x, t))) out.push(t); };
    Object.values(cat).forEach(items => items.forEach(i => add(i.nombre))); equipo.forEach(x => add(x.tipo));
    return out;
  };
  function stockDe(tipo) {
    const bases = new Set([ev.baseId, ...regs.map(r => r.baseId)]); let n = 0, hay = false;
    bases.forEach(b => (cat[b] || []).forEach(i => { if (mismoTipo(i.nombre, tipo)) { n += Number(i.cantidad) || 0; hay = true; } }));
    return hay ? n : null;
  }
  function badgeEquipo() { const b = $('#tceq'); if (!b) return; const n = declarados(equipo).length; b.textContent = n || enUso(equipo).length; b.style.background = n ? '#a16207' : '#2a2a30'; }
  function pintarEquipo() {
    const box = $('#tequipo'); if (!box || tab !== 'equipo') return;
    const puede = puedeEv(ev), ab = ev.estado === 'abierto';
    const res = resumenEquipo(equipo);
    const tipos = [...res.map(x => x.tipo)];
    tiposEquipo().forEach(t => { if (!tipos.some(x => mismoTipo(x, t)) && stockDe(t) != null) tipos.push(t); });
    const fuera = porEfectivo(enUso(equipo)), decl = declarados(equipo), dev = equipo.filter(x => x.estado === 'entregado' && x.devuelto).sort((a, b) => b.devuelto - a.devuelto);
    box.innerHTML = `<div style="padding:16px">
      <div class="row wrap" style="gap:10px">${tipos.length ? tipos.map((t, i) => { const r = res.find(x => mismoTipo(x.tipo, t)) || { fuera: 0, entregados: 0 }; const s = stockDe(t), c = COLORES_EQ[i % COLORES_EQ.length];
        return `<div class="card pad grow" style="min-width:170px;flex:1"><div class="label">${esc(t)}</div><div class="mt8" style="font-size:28px;font-weight:800">${r.fuera}<span class="muted" style="font-size:15px;font-weight:600">${s != null ? ` / ${s}` : ''} afuera</span></div>
          ${s ? `<div style="height:7px;border-radius:5px;background:#26262c;overflow:hidden;margin-top:8px"><i style="display:block;height:100%;width:${Math.min(100, r.fuera / s * 100)}%;background:${c}"></i></div><div class="xs muted mt8">${Math.max(0, s - r.fuera)} en base${r.entregados - r.fuera ? ` · ${r.entregados - r.fuera} devueltos` : ''}</div>` : `<div class="xs muted mt8">${r.entregados - r.fuera ? `${r.entregados - r.fuera} devueltos · ` : ''}sin stock cargado</div>`}</div>`; }).join('')
        : '<div class="small muted">Todavía no se entregó equipo. Cargá lo que lleva cada efectivo con “Entregar equipo”, o pedí que lo declaren desde su celular.</div>'}</div>
      <div class="row wrap mt16" style="gap:16px;align-items:flex-start">
        <div class="card grow" style="padding:0;min-width:320px;flex:2">
          <div class="row wrap" style="padding:12px 16px;gap:10px"><b>¿Quién tiene qué?</b><span class="xs muted">${fuera.length} efectivo${fuera.length === 1 ? '' : 's'} con equipo · ${enUso(equipo).length} equipos afuera</span>
            ${puede ? `<span class="right"></span>${ab ? `<button class="btn red sm" data-eqent>${ic.plus(15)} Entregar equipo</button>` : ''}<button class="btn ghost sm" data-eqstock>Stock por base</button>` : ''}</div>
          ${fuera.length ? `<div class="list">${fuera.map(f => `<div class="item" style="gap:12px;align-items:center"><div style="min-width:170px"><div class="b small">${esc(f.nombre)}</div><div class="xs muted">${esc(baseNombre(f.baseId))}</div></div>
            <div class="grow">${f.items.map(x => `<span class="chip" style="padding:4px 10px;font-size:12.5px;margin:2px 4px 2px 0;cursor:default">${esc(txtEq(x))} <span class="muted2">${hora(new Date(x.hora))}</span></span>`).join('')}</div>
            ${puede ? `<button class="btn ghost sm" data-eqdev="${f.pid}">Devolver</button>` : ''}</div>`).join('')}</div>` : '<div class="small muted" style="padding:0 16px 16px">Nadie tiene equipo afuera.</div>'}
        </div>
        <div style="flex:1;min-width:280px;display:flex;flex-direction:column;gap:16px">
          ${decl.length ? `<div class="card pad" style="border-color:#a16207;background:linear-gradient(140deg,#2a1d06,#141417 70%)"><div class="label" style="color:#fcd34d">Declarado por efectivos · validar (${decl.length})</div>
            ${porEfectivo(decl).map(f => `<div class="mt12" style="border-top:1px solid rgba(255,255,255,.08);padding-top:10px"><div class="b small">${esc(f.nombre)} <span class="xs muted">· ${hora(new Date(f.items[0].hora))}</span></div>
              ${f.items.map(x => `<div class="row mt8" style="gap:6px;flex-wrap:wrap"><span class="chip" style="padding:4px 10px;font-size:12.5px;cursor:default">${esc(txtEq(x))}</span>${puede ? `<button class="btn green sm" data-eqval="${x.id}" style="padding:5px 10px">✓ Validar</button><button class="btn ghost sm" data-eqcor="${x.id}" style="padding:5px 10px">Corregir</button><button class="btn ghost sm" data-eqrec="${x.id}" style="padding:5px 10px">Rechazar</button>` : ''}</div>`).join('')}</div>`).join('')}</div>` : ''}
          <div class="card pad"><div class="label">Devueltos (${dev.length})</div>${dev.length ? dev.slice(0, 8).map(x => `<div class="small mt8">${hora(new Date(x.devuelto))} · <b>${esc(x.efNombre)}</b> · ${esc(txtEq(x))}</div>`).join('') : '<div class="small muted mt8">Todavía no hay devoluciones.</div>'}</div>
        </div>
      </div></div>`;
  }
  // Entregar equipo desde la Mesa (detalle libre: número, color, "sin número"…)
  function modalEntregar(pidPre) {
    const lista = regs.filter(r => !esOp() || presente(r, est)).sort((a, b) => a.nombre.localeCompare(b.nombre));
    let filas = [];
    const m = modal(`<h2>Entregar equipo</h2>
      <label class="field"><span class="label">Efectivo</span><select class="input" id="eqef">${lista.map(r => `<option value="${r.id}" ${r.id === pidPre ? 'selected' : ''}>${esc(r.nombre)} · ${esc(baseNombre(r.baseId))}</option>`).join('')}</select></label>
      <div class="label mt16">Qué lleva</div><div class="chips mt8">${tiposEquipo().map(t => `<button class="chip" data-eqt="${esc(t)}">${esc(t)}</button>`).join('')}<button class="chip" data-eqt="">+ Otro</button></div>
      <div id="eqfilas" class="mt12"></div><div class="xs muted mt8">El detalle es libre: número, color, “sin número”, etc.</div>
      <div id="eqerr" class="small mt12" style="color:#f87171"></div>
      <button class="btn red big block mt16" id="eqok">Registrar entrega</button>`);
    const leer = () => $$('[data-eqfila]', m.el).forEach(el => { const i = +el.dataset.eqfila; const t = $('[data-eqtipo]', el); if (t) filas[i].tipo = t.value; filas[i].detalle = $('[data-eqdet]', el).value; });
    const pintar = () => { $('#eqfilas', m.el).innerHTML = filas.map((f, i) => `<div class="row mt8" style="gap:8px" data-eqfila="${i}">${f.libre ? `<input class="input" data-eqtipo placeholder="Equipo" maxlength="40" value="${esc(f.tipo)}" style="padding:9px 12px;font-size:15px;width:40%">` : `<div class="small b" style="width:40%">${esc(f.tipo)}</div>`}<input class="input grow" data-eqdet placeholder="Detalle (ej: N° 12)" maxlength="60" value="${esc(f.detalle)}" style="padding:9px 12px;font-size:15px"><button class="iconbtn" data-eqq="${i}" style="width:34px;height:34px">✕</button></div>`).join(''); };
    m.el.addEventListener('click', e => {
      const t = e.target.closest('[data-eqt]'); if (t) { leer(); filas.push(t.dataset.eqt ? { tipo: t.dataset.eqt, detalle: '' } : { tipo: '', detalle: '', libre: true }); pintar(); $$('[data-eqdet]', m.el).at(-1)?.focus(); }
      const q = e.target.closest('[data-eqq]'); if (q) { leer(); filas.splice(+q.dataset.eqq, 1); pintar(); }
    });
    $('#eqok', m.el).onclick = async () => {
      leer(); const r = regs.find(x => x.id === $('#eqef', m.el).value); const ok = filas.filter(f => f.tipo.trim());
      if (!r) return $('#eqerr', m.el).textContent = 'Elegí el efectivo.';
      if (!ok.length) return $('#eqerr', m.el).textContent = 'Tocá lo que lleva (chaleco, bolsa…).';
      try {
        await db.addEquipo(eid, ok.map(f => ({ pid: r.id, efNombre: r.nombre, baseId: r.baseId, tipo: f.tipo.trim().slice(0, 40), detalle: f.detalle.trim().slice(0, 60) })), por());
        log('equipo', `Equipo entregado a ${r.nombre}: ${ok.map(f => txtEq({ tipo: f.tipo.trim(), detalle: f.detalle.trim() })).join(', ')}`); m.close(); toast('Entrega registrada');
      } catch (er) { $('#eqerr', m.el).textContent = errorMsg(er); }
    };
  }
  async function devolver(items, hs = Date.now()) {
    for (const x of items) await db.updEquipo(eid, x.id, { devuelto: hs, devueltoPor: por() });
  }
  function modalDevolver(pid) {
    const items = enUso(equipo).filter(x => x.pid === pid); if (!items.length) return;
    const m = modal(`<h2>Devolución</h2><div class="small muted mt8">${esc(items[0].efNombre)}</div>
      <div class="card list mt12">${items.map(x => `<label class="item" style="gap:10px;cursor:pointer"><input type="checkbox" data-eqsel="${x.id}" checked style="width:20px;height:20px"><div class="grow small b">${esc(txtEq(x))}</div><span class="xs muted">desde ${hora(new Date(x.hora))}</span></label>`).join('')}</div>
      <button class="btn green big block mt16" id="dvok">Registrar devolución</button>`);
    $('#dvok', m.el).onclick = async () => {
      const sel = items.filter(x => $(`[data-eqsel="${x.id}"]`, m.el).checked); if (!sel.length) return m.close();
      try { await devolver(sel); log('equipo', `Devolución de ${items[0].efNombre}: ${sel.map(txtEq).join(', ')}`); m.close(); toast('Devolución registrada'); } catch (er) { toast(esc(errorMsg(er)), 'err'); }
    };
  }
  function modalCorregir(x) {
    const m = modal(`<h2>Corregir y validar</h2><div class="small muted mt8">${esc(x.efNombre)}</div>
      <label class="field"><span class="label">Equipo</span><input class="input" id="cqt" maxlength="40" value="${esc(x.tipo)}"></label>
      <label class="field"><span class="label">Detalle</span><input class="input" id="cqd" maxlength="60" value="${esc(x.detalle || '')}"></label>
      <button class="btn green big block mt16" id="cqok">Guardar y validar</button>`);
    $('#cqok', m.el).onclick = async () => {
      const tipo = $('#cqt', m.el).value.trim(); if (!tipo) return;
      try { await db.updEquipo(eid, x.id, { tipo, detalle: $('#cqd', m.el).value.trim(), estado: 'entregado', validado: Date.now(), validadoPor: por() }); log('equipo', `Validado (corregido) ${x.efNombre}: ${txtEq({ tipo, detalle: $('#cqd', m.el).value.trim() })}`); m.close(); }
      catch (er) { toast(esc(errorMsg(er)), 'err'); }
    };
  }
  function modalStock() {
    const editables = esDirector() ? st.bases : st.bases.filter(b => b.id === st.user.baseId);
    if (!editables.length) return toast('Tu usuario no tiene una base asignada.', 'err');
    let base = editables.find(b => b.id === st.user.baseId)?.id || editables[0].id;
    let items = (cat[base] || []).map(x => ({ ...x }));
    const m = modal(`<h2>Stock de equipamiento</h2><div class="small muted mt8">Cuántos equipos tiene cada base. Sirve para saber cuántos quedan en base durante el operativo.</div>
      ${editables.length > 1 ? `<label class="field"><span class="label">Base</span><select class="input" id="skb">${editables.map(b => `<option value="${b.id}" ${b.id === base ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select></label>` : `<div class="label mt16">Base ${esc(baseNombre(base))}</div>`}
      <div id="skl" class="mt12"></div>
      <div class="chips mt12">${TIPOS_EQUIPO.map(t => `<button class="chip" data-skadd="${esc(t)}" style="padding:5px 11px">+ ${esc(t)}</button>`).join('')}<button class="chip" data-skadd="" style="padding:5px 11px">+ Otro</button></div>
      <button class="btn red big block mt16" id="skok">Guardar</button>`);
    const leer = () => $$('[data-skf]', m.el).forEach(el => { const i = +el.dataset.skf; items[i].nombre = $('[data-skn]', el).value; items[i].cantidad = Number($('[data-skc]', el).value) || 0; });
    const pintar = () => { $('#skl', m.el).innerHTML = items.length ? items.map((x, i) => `<div class="row mt8" style="gap:8px" data-skf="${i}"><input class="input grow" data-skn maxlength="40" value="${esc(x.nombre)}" placeholder="Equipo" style="padding:9px 12px;font-size:15px"><input class="input" data-skc type="number" min="0" max="999" value="${x.cantidad || ''}" placeholder="Cant." style="width:90px;padding:9px 12px;font-size:15px"><button class="iconbtn" data-skq="${i}" style="width:34px;height:34px">✕</button></div>`).join('') : '<div class="small muted">Sin equipos cargados para esta base.</div>'; };
    pintar();
    m.el.addEventListener('click', e => { const a = e.target.closest('[data-skadd]'); if (a) { leer(); items.push({ nombre: a.dataset.skadd, cantidad: 0 }); pintar(); } const q = e.target.closest('[data-skq]'); if (q) { leer(); items.splice(+q.dataset.skq, 1); pintar(); } });
    const sb = $('#skb', m.el); if (sb) sb.onchange = () => { base = sb.value; items = (cat[base] || []).map(x => ({ ...x })); pintar(); };
    $('#skok', m.el).onclick = async () => { leer(); try { await db.setCatalogo(base, items.filter(x => x.nombre.trim()).map(x => ({ nombre: x.nombre.trim(), cantidad: x.cantidad })), por()); m.close(); toast('Stock guardado'); } catch (er) { toast(esc(errorMsg(er)), 'err'); } };
  }
  // Antes de cerrar: avisar si quedan equipos afuera
  function avisoEquipoCierre() {
    const fuera = enUso(equipo); if (!fuera.length) return Promise.resolve(true);
    return new Promise(res => {
      let listo = false; const fin = v => { if (!listo) { listo = true; res(v); } };
      const m = modal(`<h2>Equipos sin devolver (${fuera.length})</h2><div class="small muted mt8">Antes de cerrar, revisá quién tiene equipo.</div>
        <div class="card list mt12" style="max-height:300px;overflow:auto">${porEfectivo(fuera).map(f => `<div class="item" style="gap:10px"><b class="small grow">${esc(f.nombre)}</b><span class="xs">${f.items.map(x => esc(txtEq(x))).join(' · ')}</span></div>`).join('')}</div>
        <button class="btn green big block mt16" id="avdev">Marcar todo devuelto y seguir</button>
        <button class="btn ghost block mt8" id="avsig">Seguir sin devolver (quedan pendientes en el informe)</button>`, { onClose: () => fin(false) });
      $('#avdev', m.el).onclick = async () => { try { await devolver(fuera); log('equipo', `Devolución general al cerrar: ${fuera.length} equipos`); } catch (er) { toast(esc(errorMsg(er)), 'err'); return; } listo = true; m.close(); res(true); };
      $('#avsig', m.el).onclick = () => { listo = true; m.close(); res(true); };
    });
  }

  /* ---------- RESPALDO: archivo con todo el evento + copia fija en Firebase ---------- */
  function bajarArchivo(texto, nombre, tipo = 'application/json') {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: tipo })); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  async function respaldar(alCerrar) {
    const datos = { app: 'ETAC · Registro de Personal en Operativos', autor: 'JMM Gestiones y Tecnologías', generado: new Date().toISOString(), alCerrar: !!alCerrar,
      evento: ev, registros: regsRaw, turnos: est, reportes: reps, asignaciones: asig, moviles: movEst, bitacora: bita, capas, equipo };
    const json = JSON.stringify(datos);
    bajarArchivo(json, `ETAC_respaldo_${ev.id}_${fecha(new Date()).replace(/\//g, '-')}_${hora(new Date()).replace(':', 'h')}.json`);
    if (alCerrar) {
      const fijo = json.length < 850000 ? json : JSON.stringify({ ...datos, capas: capas.map(({ geom, ...c }) => c), nota: 'Capas del mapa sin geometría por tamaño' });
      try { await db.addRespaldo(eid, fijo, por()); log('estado', 'Respaldo del cierre guardado'); } catch (er) { toast('No se pudo guardar la copia en Firebase: ' + esc(errorMsg(er)), 'err'); }
    }
  }


  /* ---------- PANTALLA GRANDE (televisor o proyector del puesto de comando) ---------- */
  let tv = null;   // { el, mapa, reloj }
  const durCorta = ms => { const m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };
  async function abrirTV() {
    if (tv) return;
    const el = document.createElement('div');
    el.id = 'tvpant';
    el.style.cssText = 'position:fixed;inset:0;z-index:9000;background:#060608;color:#fff;overflow:hidden;font-size:18px';
    el.innerHTML = `<style>
      #tvpant .tvg{position:absolute;inset:0;padding:24px 30px;display:grid;grid-template-columns:minmax(300px,22%) 1fr minmax(320px,24%);grid-template-rows:auto 1fr;gap:20px}
      #tvpant .tc{background:#141417;border:1px solid #26262c;border-radius:18px;padding:18px 20px}
      #tvpant .tl{font-size:13px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#9a9aa3}
      #tvpant .col{display:flex;flex-direction:column;gap:16px;min-height:0;overflow:hidden}
      #tvpant .fila{display:flex;align-items:baseline;gap:10px;margin-top:10px}
      #tvpant .x{position:absolute;left:14px;bottom:10px;z-index:2;opacity:.35;background:#222;border:1px solid #333;color:#fff;border-radius:10px;padding:6px 12px;font-size:13px}
      #tvpant .x:hover{opacity:1}
    </style>
    <button class="x" data-tvx>Salir de pantalla grande (Esc)</button>
    <div class="tvg">
      <div style="grid-column:1/-1;display:flex;align-items:center;gap:22px"><img src="assets/etac.png" onerror="this.remove()" style="height:46px"><div style="min-width:0"><div id="tvtit" style="font-size:30px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div><div id="tvsub" style="color:#a1a1aa;font-size:18px;margin-top:2px"></div></div>
        <div style="margin-left:auto;text-align:right"><div id="tvhora" style="font-size:56px;font-weight:800;letter-spacing:-.02em;line-height:1"></div><div id="tvdur" style="color:#a1a1aa;margin-top:4px"></div></div></div>
      <div class="col" id="tvizq"></div>
      <div class="tc" style="padding:0;position:relative;overflow:hidden"><div id="tvmapa" style="position:absolute;inset:0"></div></div>
      <div class="col" id="tvder"></div>
    </div>`;
    document.body.appendChild(el);
    tv = { el, mapa: null, reloj: setInterval(() => tvReloj(), 1000) };
    el.addEventListener('click', e => { if (e.target.closest('[data-tvx]')) cerrarTV(); });
    document.addEventListener('keydown', tvEsc);
    document.addEventListener('fullscreenchange', tvFs);
    try { await el.requestFullscreen?.(); } catch {}
    tvReloj(); pintarTV();
    try {
      tv.mapa = await crearMapa($('#tvmapa'), document.createElement('div'), document.createElement('div'), () => {});
      tv.mapa.pintar(reps, true); tv.mapa.puntos(asig, regs); tv.mapa.capas(capas, capasOcultas, true); if (idec) tv.mapa.idecor(idec);
    } catch { $('#tvmapa').innerHTML = '<div style="padding:30px;color:#888">No se pudo cargar el mapa.</div>'; }
  }
  const tvEsc = e => { if (e.key === 'Escape') cerrarTV(); };
  const tvFs = () => { if (tv && !document.fullscreenElement && tv.fs) cerrarTV(); if (tv && document.fullscreenElement) tv.fs = true; };
  function cerrarTV() {
    if (!tv) return; clearInterval(tv.reloj);
    try { tv.mapa?.m.remove(); } catch {}
    tv.el.remove(); tv = null;
    document.removeEventListener('keydown', tvEsc); document.removeEventListener('fullscreenchange', tvFs);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }
  function tvReloj() {
    if (!tv || !ev) return; const h = $('#tvhora'); if (!h) return;
    const n = new Date(); h.textContent = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
    $('#tvdur').textContent = ev.estado === 'abierto' ? `En curso hace ${durCorta(n - ev.inicio)}` : 'Evento cerrado';
  }
  function pintarTV() {
    if (!tv || !ev) return;
    const ab = ev.estado === 'abierto', pres = regs.filter(r => !esOp() || !ab || presente(r, est));
    $('#tvtit').textContent = ev.nombre;
    $('#tvsub').innerHTML = (ev.aCargo || []).length ? `★ A cargo: ${ev.aCargo.map(x => esc([x.cargo, x.nombre].filter(Boolean).join(' · '))).join(' / ')}` : `${esc(ev.tipo)} · Base ${esc(ev.baseNombre)}`;
    const bases = new Set(pres.map(r => r.baseId)).size, salidas = regs.length - pres.length;
    const movs = dotaciones().map(d => ({ ...d, regs: d.regs.filter(r => pres.includes(r)) })).filter(d => d.id !== '-' && d.regs.length);
    const aut = pres.map(r => ({ r, c: autoridadDe(r) })).filter(x => x.c).sort((a, b) => ORDEN_AUT(a.c) - ORDEN_AUT(b.c));
    const rq = resumenEquipo(equipo);
    $('#tvizq').innerHTML = `<div class="tc" style="background:linear-gradient(140deg,#2a0d0b,#141417 70%);border-color:#7f1d1d"><div class="tl">${esOp() && ab ? 'Presentes' : 'Efectivos'}</div><div style="font-size:118px;font-weight:800;line-height:1;margin-top:6px">${pres.length}</div><div style="color:#a1a1aa;margin-top:8px">${bases} base${bases === 1 ? '' : 's'} · ${movs.length} móvil${movs.length === 1 ? '' : 'es'}${salidas && esOp() ? ` · ${salidas} con salida` : ''}</div></div>
      ${aut.length ? `<div class="tc" style="border-color:#854d0e"><div class="tl" style="color:#fcd34d">★ Autoridades</div>${aut.slice(0, 5).map(({ r, c }) => `<div style="margin-top:12px"><div style="font-weight:800;font-size:19px">${esc(r.nombre)}</div><div style="color:#fcd34d;font-size:16px">${esc(c)}</div></div>`).join('')}</div>` : ''}
      ${rq.length ? `<div class="tc"><div class="tl">Equipamiento afuera</div>${rq.slice(0, 6).map(x => { const s = stockDe(x.tipo); return `<div class="fila"><span style="flex:1">${esc(x.tipo)}</span><b style="font-size:20px">${x.fuera}${s != null ? `<span style="color:#71717a;font-weight:600">/${s}</span>` : ''}</b></div>`; }).join('')}${declarados(equipo).length ? `<div style="color:#fcd34d;font-size:15px;margin-top:10px">${declarados(equipo).length} declarado(s) sin validar</div>` : ''}</div>` : ''}`;
    const ult = reps.slice().sort((a, b) => b.hora - a.hora).slice(0, 6);
    $('#tvder').innerHTML = `<div class="tc" style="border-color:${ult.some(r => r.tipo === 'urgente' && r.estado !== 'resuelto') ? '#b91c1c' : '#26262c'}"><div class="tl" style="color:#fca5a5">Últimos reportes</div>${ult.length ? ult.map(r => { const t = tipoRep(r.tipo), tr = r.tipo === 'atencion' && triageDe(r.triage), c = tr ? tr.c : t.c; return `<div style="margin-top:12px;border-left:5px solid ${c};padding-left:12px;${r.estado === 'resuelto' ? 'opacity:.55' : ''}"><div style="font-size:13px;font-weight:800;color:${c}">${esc(t.t.toUpperCase())}${tr ? ' · ' + esc(tr.t) : ''} · ${hora(r.hora)}</div><div style="font-size:18px;line-height:1.3;max-height:2.6em;overflow:hidden">${esc(r.texto || '')}</div><div style="font-size:13px;color:#8a8a93">${esc(r.autorNombre || '')}${r.lugar ? ' · ' + esc(r.lugar) : ''}</div></div>`; }).join('') : '<div style="color:#8a8a93;margin-top:12px">Sin reportes todavía.</div>'}</div>
      <div class="tc"><div class="tl">Móviles en el operativo</div>${movs.length ? movs.slice(0, 8).map(d => { const ch = d.regs.find(r => r.chofer); return `<div class="fila"><b style="flex:1;font-size:19px">${esc(d.nombre)}</b><span style="color:#a1a1aa">${d.regs.length}${ch ? ' · ' + esc(ch.nombre.split(' ')[0]) : ''}</span></div>`; }).join('') + (movs.length > 8 ? `<div style="color:#8a8a93;margin-top:8px">y ${movs.length - 8} más</div>` : '') : '<div style="color:#8a8a93;margin-top:12px">Sin móviles registrados.</div>'}</div>`;
    if (tv.mapa) { tv.mapa.pintar(reps); tv.mapa.puntos(asig, regs); tv.mapa.capas(capas, capasOcultas); if (idec) tv.mapa.idecor(idec); }
  }

  /* ---------- AUTORIDADES: a cargo del operativo, presentes y sumarse ---------- */
  const RX_AUT = /(sub\s*)?director|(sub\s*)?jefe\s+de\s+base/i;
  const mismoNombre = (a, b) => { const x = norm(a || ''), y = norm(b || '').split(/\s+/).filter(p => p.length > 2); return y.length >= 2 && y.every(p => x.includes(p)); };
  function autoridadDe(r) {
    if (r.externo) return '';
    if (r.cargo && RX_AUT.test(r.cargo)) return r.cargo;
    const pc = st.pmap[r.id]?.cargo || ''; if (RX_AUT.test(pc) && !/guardia/i.test(pc)) return pc;
    const u = autoridades().find(u => mismoNombre(r.nombre, u.nombre)); return u ? rolNombre(u.rol) : '';
  }
  const ORDEN_AUT = c => /^sub\s*dir/i.test(c) ? 1 : /dir/i.test(c) ? 0 : /^sub/i.test(c) ? 3 : 2;
  function pintarAutoridades() {
    const box = $('#paut'); if (!box) return;
    const aut = regs.map(r => ({ r, c: autoridadDe(r) })).filter(x => x.c).sort((a, b) => ORDEN_AUT(a.c) - ORDEN_AUT(b.c) || a.r.nombre.localeCompare(b.r.nombre));
    box.classList.toggle('hide', !aut.length);
    if (!aut.length) return;
    const fin = (ev.cierre || new Date()).getTime();
    box.innerHTML = `<div class="label" style="color:#fcd34d;margin-bottom:10px">★ Autoridades en el operativo (${aut.length})</div>${aut.map(({ r, c }) => { const pr = activo(r) || ev.estado !== 'abierto'; return `<div class="row" style="gap:10px;padding:7px 0;border-top:1px solid rgba(255,255,255,.06);${pr ? '' : 'opacity:.55'}">
      <div class="grow" style="min-width:0"><div class="small b">${esc(r.nombre)}</div><div class="xs" style="color:#fcd34d">${esc(c)}${r.baseId && r.baseId !== 'etac' ? ' · ' + esc(baseNombre(r.baseId)) : ''}</div></div>
      <div class="xs muted" style="text-align:right">${esOp() ? (presente(r, est) ? `<span style="color:#86efac">● presente</span>` : `salió ${hora(new Date(turnosDe(r, est).at(-1).hasta))}`) : ''}<br>desde ${hora(r.hora)}</div></div>`; }).join('')}`;
  }
  // "A cargo del operativo": una o varias autoridades, se puede ir cambiando
  function modalACargo() {
    let lista = (ev.aCargo || []).map(x => ({ ...x }));
    const auts = autoridades();
    const m = modal(`<h2>A cargo del operativo</h2><div class="small muted mt8">Elegí una o varias personas. Cada cambio queda en la bitácora con la hora.</div>
      <div id="acsel" class="mt12"></div>
      ${auts.length ? `<div class="label mt16">Autoridades</div><div class="card list mt8" style="max-height:260px;overflow:auto">${auts.map(u => `<label class="item" style="gap:10px;cursor:pointer"><input type="checkbox" data-acu="${u.id}" style="width:20px;height:20px"><div class="grow"><div class="b small">${esc(u.nombre)}</div><div class="xs muted">${esc(rolNombre(u.rol))}${u.baseId ? ' · ' + esc(baseNombre(u.baseId)) : ''}</div></div></label>`).join('')}</div>` : ''}
      <div class="label mt16">O escribilo a mano</div>
      <div class="row mt8" style="gap:8px"><input class="input grow" id="accargo" placeholder="Cargo (ej: Sub Jefe Base Punilla)" maxlength="60" style="padding:9px 12px;font-size:15px"><input class="input grow" id="acnom" placeholder="Apellido y nombre" maxlength="60" style="padding:9px 12px;font-size:15px"><button class="btn ghost sm" id="acadd">${ic.plus(15)}</button></div>
      <div id="acerr" class="small mt12" style="color:#f87171"></div>
      <button class="btn red big block mt16" id="acok">Guardar</button>`);
    const cargoDe = u => `${rolNombre(u.rol)}${['jefe_base', 'subjefe_base'].includes(u.rol) && u.baseId ? ' ' + baseNombre(u.baseId) : ''}`;
    const pintar = () => {
      $('#acsel', m.el).innerHTML = lista.length ? `<div class="chips">${lista.map((x, i) => `<span class="chip on" style="background:#854d0e;border-color:#a16207">★ ${esc([x.cargo, x.nombre].filter(Boolean).join(' · '))} <button data-acq="${i}" style="margin-left:6px">✕</button></span>`).join('')}</div>` : '<div class="xs muted">Nadie indicado todavía.</div>';
      $$('[data-acu]', m.el).forEach(c => { c.checked = lista.some(x => x.uid === c.dataset.acu); });
    };
    pintar();
    m.el.addEventListener('change', e => { const c = e.target.closest('[data-acu]'); if (!c) return; const u = auts.find(x => x.id === c.dataset.acu); if (c.checked) { if (!lista.some(x => x.uid === u.id)) lista.push({ uid: u.id, nombre: u.nombre, cargo: cargoDe(u) }); } else lista = lista.filter(x => x.uid !== u.id); pintar(); });
    m.el.addEventListener('click', e => { const q = e.target.closest('[data-acq]'); if (q) { lista.splice(+q.dataset.acq, 1); pintar(); } });
    $('#acadd', m.el).onclick = () => { const nombre = limpiaNombre($('#acnom', m.el).value), cargo = $('#accargo', m.el).value.trim(); if (!nombre && !cargo) return; lista.push({ uid: null, nombre, cargo }); $('#acnom', m.el).value = ''; $('#accargo', m.el).value = ''; pintar(); };
    $('#acok', m.el).onclick = async () => {
      const pendiente = limpiaNombre($('#acnom', m.el).value), pc = $('#accargo', m.el).value.trim(); if (pendiente || pc) lista.push({ uid: null, nombre: pendiente, cargo: pc });
      const texto = lista.length ? lista.map(x => [x.cargo, x.nombre].filter(Boolean).join(' · ')).join(' / ') : 'sin responsable indicado';
      const hist = [...(ev.aCargoHist || []), { texto, hora: Date.now(), por: st.user.nombre || '' }].slice(-30);
      try { await db.editarEvento(eid, { aCargo: lista, aCargoHist: hist }); log('estado', `A cargo del operativo: ${texto}`); m.close(); toast('Actualizado'); }
      catch (er) { $('#acerr', m.el).textContent = errorMsg(er); }
    };
  }
  // Autoridades (Director, Sub Director, Jefe y Sub Jefe de Base) se suman como participantes
  const claveVer = () => `etac_solover_${eid}_${st.user?.uid}`;
  const claveDni = () => `etac_midni_${st.user?.uid}`;
  let miPid = null;
  (async () => { const d = localStorage.getItem(claveDni()); if (d) { miPid = await personaId(d); if ($('#psumar')) { pintarSumarme(); } } })();
  const yoRegistrado = () => regs.some(r => (miPid && r.id === miPid) || mismoNombre(r.nombre, st.user?.nombre));
  const puedoSumarme = () => ROLES_A_CARGO.includes(st.user?.rol) && ev?.estado === 'abierto' && !yoRegistrado();
  function pintarSumarme() {
    const box = $('#psumar'); if (!box) return;
    let visto = false; try { visto = !!localStorage.getItem(claveVer()); } catch {}
    box.innerHTML = puedoSumarme() && !visto ? `<div class="card pad row wrap" style="gap:14px;margin-bottom:16px;border-color:#a16207;background:linear-gradient(140deg,#2a1d06,#141417 70%)">
      <div class="grow" style="min-width:240px"><div class="b">¿Participás de este operativo?</div><div class="small muted mt8">Como ${esc(rolNombre(st.user.rol))}, podés sumarte como participante: quedás registrado con tu hora de ingreso, igual que el resto del personal.</div></div>
      <button class="btn sm" data-a="sumarme" style="background:#a16207;border-color:#a16207">${ic.plus()} Sumarme como participante</button><button class="btn ghost sm" data-a="soloVer">Sólo ver</button></div>` : '';
  }
  // Modo campo: abre la pantalla del efectivo con su nombre; si no está sumado, primero se suma
  const irCampo = pid => { location.href = `registro.html?e=${encodeURIComponent(eid)}&campo=1&yo=${encodeURIComponent(pid)}`; };
  async function modoCampo() {
    if (!miPid) { const d = localStorage.getItem(claveDni()); if (d) miPid = await personaId(d); }
    if (miPid && regs.some(r => r.id === miPid)) return irCampo(miPid);
    modalSumarme(irCampo);
  }
  function modalSumarme(despues) {
    const m = modal(`<h2>${despues ? 'Modo campo' : 'Sumarme al operativo'}</h2><div class="small muted mt8">${esc(st.user.nombre || '')} · ${esc(rolNombre(st.user.rol))}</div>${despues ? '<div class="small mt8">Para enviar reportes desde el campo, primero quedás registrado en el operativo.</div>' : ''}
      <div id="smpaso" class="mt16"></div><div id="smerr" class="small mt12" style="color:#f87171"></div>`);
    let persona = null;
    const paso1 = () => {
      $('#smpaso', m.el).innerHTML = `<label class="field"><span class="label">Tu DNI <span class="muted2">(se guarda en este dispositivo)</span></span><input class="input" id="smdni" inputmode="numeric" maxlength="10" value="${esc(localStorage.getItem(claveDni()) || '')}" placeholder="Sin puntos"></label><button class="btn red big block mt12" id="smsig">Continuar</button>`;
      $('#smsig', m.el).onclick = async () => {
        const d = soloDigitos($('#smdni', m.el).value); if (d.length < 7 || d.length > 9) return $('#smerr', m.el).textContent = 'Escribí tu DNI completo.';
        const pid = await personaId(d);
        if (regs.some(r => r.id === pid)) { try { localStorage.setItem(claveDni(), d); } catch {} miPid = pid; m.close(); if (despues) return despues(pid); toast('Ya estás registrado en este evento'); return; }
        const p = st.pmap[pid];
        persona = p ? { id: p.id, nombre: p.nombre, baseId: p.baseId, baseNombre: baseNombre(p.baseId) }
          : { id: pid, nombre: limpiaNombre(st.user.nombre || 'Autoridad'), baseId: st.user.baseId || 'etac', baseNombre: st.user.baseId ? baseNombre(st.user.baseId) : 'ETAC', sinPadron: true, dni: d };
        persona.cargo = `${rolNombre(st.user.rol)}`;
        try { localStorage.setItem(claveDni(), d); } catch {} miPid = pid;
        $('#smerr', m.el).textContent = ''; paso2();
      };
    };
    const paso2 = () => {
      const movs = st.moviles.filter(x => x.estado !== 'fuera_servicio').sort((a, b) => (b.baseId === persona.baseId) - (a.baseId === persona.baseId) || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
      $('#smpaso', m.el).innerHTML = `<div class="small">${esc(persona.nombre)}${persona.sinPadron ? ' <span class="xs muted">(no figura en el padrón: se registra con tu DNI)</span>' : ''}</div>
        <label class="field"><span class="label">¿Venís en un móvil?</span><select class="input" id="smmov"><option value="">No, sin móvil</option>${movs.map(x => `<option value="${x.id}">${esc(x.nombre)}${x.tipo ? ' · ' + esc(x.tipo) : ''} · ${esc(baseNombre(x.baseId))}</option>`).join('')}</select></label>
        <label class="row mt12 small hide" id="smchwrap" style="gap:10px"><input type="checkbox" id="smch" style="width:20px;height:20px"> Manejo el móvil (soy el chofer)</label>
        <button class="btn red big block mt16" id="smok">Sumarme</button>`;
      $('#smmov', m.el).onchange = e => $('#smchwrap', m.el).classList.toggle('hide', !e.target.value);
      $('#smok', m.el).onclick = async () => {
        const mv = st.mmap[$('#smmov', m.el).value]; const b = $('#smok', m.el); b.disabled = true; b.textContent = 'Registrando…';
        const extra = mv ? { movilId: mv.id, movilNombre: mv.nombre, movilTipo: mv.tipo || '', choferId: $('#smch', m.el).checked ? persona.id : null } : {};
        const [r] = await db.registrar(eid, [persona], { id: 'mesa:' + st.user.uid, nombre: (st.user.nombre || '') + ' (se sumó)' }, extra);
        if (r.ok) { log('llegada', `Se sumó como participante: ${persona.cargo} · ${persona.nombre}`); m.close(); toast(`Te sumaste al operativo como ${esc(persona.cargo)}`); pintarSumarme(); if (despues) setTimeout(() => despues(persona.id), 600); }
        else { b.disabled = false; b.textContent = 'Sumarme'; $('#smerr', m.el).textContent = r.duplicado ? 'Ya estabas registrado en este evento.' : 'No se pudo registrar. Probá de nuevo.'; }
      };
    };
    paso1();
  }

  function modalResponsable() {
    const m = modal(`<h2>Responsable a cargo</h2><div class="small muted mt8">Lo designa el Director o el Sub Director.</div>${campoResponsable(ev)}<div id="rerr" class="small mt12" style="color:#f87171"></div><button class="btn red block mt16" id="rok">Guardar</button>`);
    $('#rok', m.el).onclick = async () => {
      const r = leerResponsable(m.el); if (r.error) return $('#rerr', m.el).textContent = r.error;
      try { await db.editarEvento(eid, { responsable: r.responsable, responsableUid: r.uid }); log('estado', `Responsable a cargo: ${r.responsable.nombre}`); m.close(); toast('Responsable actualizado'); }
      catch (er) { $('#rerr', m.el).textContent = errorMsg(er); }
    };
  }

  /* ---------- CAPAS DEL MAPA (recorridos, zonas y ubicaciones) ---------- */
  function pintarCapas() {
    const box = $('#mcapas'); if (!box) return;
    if (mapa?.capas) mapa.capas(capas, capasOcultas);
    const puede = puedeEv(ev);
    if (!idec) { try { idec = JSON.parse(localStorage.getItem(claveIdec)); } catch {} idec = idec || { on: /incend|fuego|iiff/i.test(`${ev.tipo} ${ev.nombre}`) ? ['riesgo'] : [], op: 0.6 }; }
    mapa?.idecor?.(idec); tv?.mapa?.idecor?.(idec);
    const esInc = /incend|fuego|iiff/i.test(`${ev.tipo} ${ev.nombre}`);
    const qc = quemadoCfg(idec);
    const bloqueQuemado = () => `<div class="mt8" style="border:1px solid var(--b);border-radius:12px;padding:8px 10px">
        <div class="row wrap" style="gap:6px"><b class="xs">Áreas quemadas</b>
          <button class="chip ${qc.modo === 'uno' ? 'on' : ''}" data-qmodo="uno" style="padding:4px 10px;font-size:12px">Un año</button>
          <button class="chip ${qc.modo === 'varios' ? 'on' : ''}" data-qmodo="varios" style="padding:4px 10px;font-size:12px">Varios años</button></div>
        <div class="row wrap mt8" style="gap:6px">${qc.modo === 'uno'
          ? QUEMADO_ANIOS.map(a => `<button class="chip ${qc.anio === a ? 'on' : ''}" data-qanio="${a}" style="padding:5px 12px;font-size:13px">${a}</button>`).join('')
          : QUEMADO_ANIOS.map(a => `<label class="chip" style="padding:5px 10px;font-size:13px;gap:6px;cursor:pointer;${qc.anios.includes(a) ? `border-color:${QUEMADO_COL[a][0]}` : ''}"><input type="checkbox" data-qchk="${a}" ${qc.anios.includes(a) ? 'checked' : ''} style="width:16px;height:16px;accent-color:${QUEMADO_COL[a][0]}"><span style="width:11px;height:11px;border-radius:3px;background:${QUEMADO_COL[a][0]}"></span>${a}</label>`).join('')}</div>
        ${qc.modo === 'varios' && !qc.anios.length ? '<div class="xs muted mt8">Tildá uno o más años.</div>' : ''}
        <div class="xs muted mt8">IDECOR publica las áreas quemadas desde 2021.</div></div>`;
    const leyendasIdec = () => [
      ...IDECOR_CAPAS.filter(c => c.n && idec.on.includes(c.k)).map(c => tarjetaLeyenda(esc(c.t), `<img src="${leyendaIdecor(c.n)}" alt="" onerror="this.replaceWith(document.createTextNode('(sin leyenda)'))" style="display:block;max-height:150px;max-width:100%">`)),
      ...(idec.on.includes('quemado') ? [qc.modo === 'uno'
        ? tarjetaLeyenda(`Áreas quemadas ${qc.anio}`, `<img src="${leyendaIdecor(capaQuemado(qc.anio))}" alt="" onerror="this.replaceWith(document.createTextNode('(sin leyenda)'))" style="display:block;max-height:150px;max-width:100%">`)
        : qc.anios.length ? tarjetaLeyenda('Áreas quemadas por año', qc.anios.slice().sort((a, b) => b - a).map(a => `<div style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:#111;padding:2px 0"><span style="width:16px;height:16px;border-radius:4px;background:#f5a623;filter:${filtroAnio(a)};border:1px solid #0002"></span>${a}</div>`).join('')) : ''] : [])
    ].join('');
    const bloqueIdec = `<div class="mt12" style="border-top:1px solid var(--b);padding-top:10px">
      <div class="row wrap" style="gap:8px"><b class="small">Capas oficiales IDECOR</b>${esInc ? '<span class="chip" style="padding:2px 9px;font-size:11px;color:#fdba74;border-color:#9a3412;cursor:default">Recomendadas en incendios</span>' : ''}<a class="xs right" href="https://www.idecor.gob.ar/nuevo-mapas-diarios-de-indices-de-riesgo-de-incendio/" target="_blank" rel="noopener" style="color:#93c5fd">Índice FWI del día ↗</a></div>
      <div class="row wrap mt8" style="gap:6px">${IDECOR_CAPAS.map(c => `<button class="chip ${idec.on.includes(c.k) ? 'on' : ''}" data-idec="${c.k}" title="${esc(c.d)}" style="padding:6px 12px;font-size:13px">${esc(c.t)}</button>`).join('')}</div>
      ${idec.on.length ? `<div class="row mt8 xs muted" style="gap:8px">Transparencia <input type="range" min="15" max="100" value="${Math.round(idec.op * 100)}" data-idecop style="width:150px"></div>
        ${idec.on.includes('quemado') ? bloqueQuemado() : ''}
        <div class="row wrap mt8" style="gap:12px;align-items:flex-start">${leyendasIdec()}</div>` : ''}
      <div class="xs muted mt8">Fuente: IDECOR · Gobierno de Córdoba. Necesita internet; fuera de las zonas relevadas no muestra nada.</div></div>`;
    box.innerHTML = `<div class="row wrap" style="gap:10px"><b class="small">Capas del mapa</b><span class="xs muted">${capas.length ? `${capas.length} · ${String(Math.round(capas.reduce((s, c) => s + (c.km || 0), 0) * 100) / 100).replace('.', ',')} km recorridos` : 'Recorridos KML/GPX, zonas y ubicaciones de WhatsApp'}</span>
        ${capas.length ? `<button class="xs muted" data-capt style="text-decoration:underline">${capasAbierta ? 'ocultar lista' : 'ver lista'}</button>` : ''}
        ${puede ? `<button class="btn ghost sm right" data-capadd>${ic.plus(15)} Agregar al mapa</button>` : ''}</div>
      ${capasAbierta && capas.length ? `<div class="mt8" style="display:flex;flex-direction:column;gap:4px;max-height:190px;overflow:auto">${capas.map(cp => { const tp = tipoCapa(cp.tipo, cp.tipoTxt); const off = capasOcultas.has(cp.id); return `<div class="row" style="gap:10px;padding:5px 0;${off ? 'opacity:.45' : ''}">
          <input type="checkbox" data-capv="${cp.id}" ${off ? '' : 'checked'} title="Mostrar u ocultar" style="width:18px;height:18px">
          <span style="width:12px;height:12px;border-radius:3px;background:${cp.color || tp.c};flex:none"></span>
          <button class="grow small" data-capz="${cp.id}" style="text-align:left;min-width:0"><b>${esc(cp.nombre)}</b> <span class="xs muted">${esc(cp.tipoTxt || tp.t)}${cp.km ? ' · ' + String(cp.km).replace('.', ',') + ' km' : ''}${cp.efectivo ? ' · ' + esc(cp.efectivo.nombre) : cp.enviadoPor ? ' · ' + esc(cp.enviadoPor) : ''}${cp.desde ? ' · ' + hora(new Date(cp.desde)) : ''}</span></button>
          ${puede ? `<button class="iconbtn" data-capdel="${cp.id}" title="Borrar" style="width:30px;height:30px">${ic.trash(14)}</button>` : ''}</div>`; }).join('')}</div>` : ''}${bloqueIdec}`;
    const rg = $('[data-idecop]', box); if (rg) rg.oninput = () => { idec.op = rg.value / 100; mapa?.idecor?.(idec); tv?.mapa?.idecor?.(idec); guardarIdec(); };
    box.querySelectorAll('[data-qchk]').forEach(ch => ch.onchange = () => { const q = quemadoCfg(idec), a = +ch.dataset.qchk; q.anios = ch.checked ? [...new Set([...q.anios, a])] : q.anios.filter(x => x !== a); idec.q = q; guardarIdec(); pintarCapas(); });
  }

  /* ---------- La Mesa agrega un móvil y le pone dotación y chofer ---------- */
  function modalMovilMesa(preSel) {
    const pre = new Set(preSel);
    const base0 = preSel.length ? regs.find(r => r.id === preSel[0])?.baseId : (regs.find(r => !r.externo)?.baseId || st.user.baseId || st.bases[0]?.id);
    let baseId = base0 && base0 !== 'ext' ? base0 : (st.user.baseId || st.bases[0]?.id);
    let movSel = ''; let chofer = '';
    const elegidos = new Set(pre);
    const m = modal(`<h2>Agregar móvil al operativo</h2><div class="small muted mt8">Elegí el móvil, marcá a los efectivos que van en él y quién maneja. Dejan de figurar en el móvil que tenían.</div>
      <label class="field"><span class="label">Base</span><select class="input" id="mmbase">${st.bases.map(b => `<option value="${b.id}" ${b.id === baseId ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select></label>
      <div id="mmcuerpo"></div>
      <div id="mmerr" class="small mt12" style="color:#f87171"></div>
      <button class="btn red big block mt16" id="mmok">Guardar</button>`, { wide: true });
    const pinta = () => {
      const movs = st.moviles.filter(x => x.baseId === baseId).sort((a, b) => (a.estado === 'fuera_servicio') - (b.estado === 'fuera_servicio') || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
      const enOp = dotaciones().filter(d => d.id !== '-' && d.regs.some(r => r.baseId === baseId)).filter(d => !movs.some(x => x.id === d.id));
      const gente = regs.filter(r => r.baseId === baseId || pre.has(r.id)).sort((a, b) => a.nombre.localeCompare(b.nombre));
      $('#mmcuerpo', m.el).innerHTML = `
        <div class="label mt16">Móvil</div>
        <div class="chips mt8">${[...enOp.map(d => [d.id, d.nombre, '']), ...movs.map(x => [x.id, x.nombre, x.estado === 'fuera_servicio' ? 'fuera de servicio' : ''])].map(([id, n, nota]) => `<button class="chip ${movSel === id ? 'on' : ''}" data-mmm="${esc(id)}" style="padding:8px 14px">${esc(n)}${nota ? ` <span class="xs" style="color:#fca5a5">· ${nota}</span>` : ''}</button>`).join('') || '<span class="small muted">No hay móviles cargados para esta base.</span>'}</div>
        <div class="row mt8" style="gap:8px"><input class="input" id="mmnum" placeholder="O escribí el número (ej: 512)" maxlength="10" style="max-width:240px;padding:9px 12px;font-size:15px" value="${movSel.startsWith('mesa-') ? esc(movSel.split('-').pop()) : ''}"><button class="btn ghost sm" data-mmnum>Usar</button></div>
        <div class="row mt16"><div class="label">Efectivos en este móvil (${elegidos.size})</div><span class="xs muted right">Base ${esc(baseNombre(baseId))}</span></div>
        <div class="card list mt8" style="max-height:300px;overflow:auto">${gente.map(r => { const on = elegidos.has(r.id); return `<div class="item" style="padding:8px 12px;gap:10px">
          <input type="checkbox" data-mmp="${r.id}" ${on ? 'checked' : ''} style="width:20px;height:20px">
          <div class="grow"><b>${esc(r.nombre)}</b><div class="xs muted">${r.movilNombre ? 'Ahora: ' + esc(r.movilNombre) + (r.chofer ? ' · chofer' : '') : 'Sin móvil'}</div></div>
          ${on ? `<button class="chip ${chofer === r.id ? 'on' : ''}" data-mmch="${r.id}" style="padding:6px 12px;${chofer === r.id ? 'background:#1e3a8a;border-color:#1e3a8a' : ''}">${chofer === r.id ? '🚗 Maneja' : 'Maneja'}</button>` : ''}</div>`; }).join('') || '<div class="item small muted">No hay efectivos registrados de esta base.</div>'}</div>
        ${elegidos.size ? `<div class="xs muted mt8">${chofer ? 'Conductor: ' + esc(regs.find(r => r.id === chofer)?.nombre || '') : 'Tocá “Maneja” en quien conduce.'}</div>` : ''}`;
    };
    pinta();
    $('#mmbase', m.el).onchange = e => { baseId = e.target.value; movSel = ''; pinta(); };
    m.el.addEventListener('change', e => { const cb = e.target.closest('[data-mmp]'); if (!cb) return; cb.checked ? elegidos.add(cb.dataset.mmp) : elegidos.delete(cb.dataset.mmp); if (!elegidos.has(chofer)) chofer = ''; pinta(); });
    m.el.addEventListener('click', e => {
      const b = e.target.closest('[data-mmm]'); if (b) { movSel = b.dataset.mmm; pinta(); return; }
      if (e.target.closest('[data-mmnum]')) { const n = limpiaNombre($('#mmnum', m.el).value).replace(/^m[oó]vil\s*/i, ''); if (!n) return; const ya = st.moviles.find(x => x.baseId === baseId && norm(x.nombre) === norm('Móvil ' + n)); movSel = ya ? ya.id : `mesa-${baseId}-${norm(n).replace(/\s+/g, '')}`; pinta(); return; }
      const ch = e.target.closest('[data-mmch]'); if (ch) { chofer = chofer === ch.dataset.mmch ? '' : ch.dataset.mmch; pinta(); }
    });
    $('#mmok', m.el).onclick = async () => {
      const err = t => { $('#mmerr', m.el).textContent = t; };
      if (!movSel) return err('Elegí el móvil o escribí su número.');
      if (!elegidos.size) return err('Marcá al menos un efectivo.');
      const info = st.mmap[movSel]; const enOp = dotaciones().find(d => d.id === movSel);
      const nombre = info?.nombre || enOp?.nombre || 'Móvil ' + movSel.split('-').pop();
      const tipo = info?.tipo || enOp?.regs.find(r => r.movilTipo)?.movilTipo || '';
      const pids = [...elegidos]; const orden = Date.now();
      // Los que ya iban en este móvil (por registro o por la Mesa) siguen en él
      const yaEn = regs.filter(r => r.movilId === movSel && !elegidos.has(r.id)).map(r => r.id);
      const cambios = [{ mid: movSel, data: { nombre, baseId, tipo, dotacion: [...yaEn, ...pids], chofer: chofer || movEst[movSel]?.chofer || (regs.find(r => r.movilId === movSel && r.chofer)?.id || ''), orden } }];
      // Se sacan de otros móviles armados por la Mesa
      Object.entries(movEst).forEach(([mid, x]) => { if (mid !== movSel && Array.isArray(x.dotacion) && x.dotacion.some(p => elegidos.has(p))) cambios.push({ mid, data: { dotacion: x.dotacion.filter(p => !elegidos.has(p)), ...(elegidos.has(x.chofer) ? { chofer: '' } : {}) } }); });
      // Si el chofer de su móvil anterior se fue, ese móvil queda sin chofer
      regs.filter(r => elegidos.has(r.id) && r.chofer && r.movilId && r.movilId !== movSel && !cambios.some(c => c.mid === r.movilId)).forEach(r => cambios.push({ mid: r.movilId, data: { chofer: '' } }));
      const b = $('#mmok', m.el); b.disabled = true; b.textContent = 'Guardando…';
      try {
        await db.setMovilesMesa(eid, cambios, por());
        log('movil', `${nombre} (${baseNombre(baseId)}): ${pids.length} efectivo${pids.length === 1 ? '' : 's'}${chofer ? ', chofer ' + (regs.find(r => r.id === chofer)?.nombre || '') : ''} · cargado por la Mesa`);
        m.close(); sel.clear(); toast(`${esc(nombre)}: ${pids.length} efectivo${pids.length === 1 ? '' : 's'}`);
      } catch (er) { err(errorMsg(er)); b.disabled = false; b.textContent = 'Guardar'; }
    };
  }

  /* ---------- MÓVILES Y DOTACIONES ---------- */
  function dotaciones() {
    const m = {};
    regs.forEach(r => { const k = r.movilId || '-'; (m[k] = m[k] || { id: k, nombre: k === '-' ? 'Sin móvil / por sus medios' : (r.movilNombre || st.mmap[k]?.nombre || 'Móvil'), regs: [] }).regs.push(r); });
    return Object.values(m).sort((a, b) => (a.id === '-') - (b.id === '-') || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  }
  const EST_MOV = { operativo: ['Operativo', '#22c55e'], fuera_servicio: ['Fuera de servicio', '#ef4444'], en_base: ['Volvió a base', '#9a9aa3'] };
  function pintarMoviles() {
    const box = $('#pmov'); if (!box) return;
    const d = dotaciones(); const nm = d.filter(x => x.id !== '-').length;
    $('#pmovn').textContent = nm ? `${nm} móvil${nm > 1 ? 'es' : ''}` : '';
    box.innerHTML = d.length ? d.map(x => {
      const ch = x.regs.find(r => r.chofer); const e = EST_MOV[movEst[x.id]?.estado || 'operativo'];
      const tipo = st.mmap[x.id]?.tipo || x.regs.find(r => r.movilTipo)?.movilTipo;
      const nuevo = esMovilNuevo(x);
      return `<button data-movil="${esc(x.id)}" style="display:flex;width:100%;gap:10px;align-items:center;text-align:left;padding:7px 4px;border-bottom:1px solid #1f1f24;${fm && fm !== x.id ? 'opacity:.4' : ''}">
        ${x.id !== '-' ? `<span title="${e[0]}" style="width:9px;height:9px;border-radius:50%;background:${e[1]};flex:none"></span>` : '<span style="width:9px;flex:none"></span>'}
        <div style="flex:1;min-width:0"><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><b style="font-size:14.5px">${esc(x.nombre)}</b>${tipo ? ` <span class="xs muted">${esc(tipo)}</span>` : ''}${nuevo ? ' <span class="tag" style="background:#2563eb">MÓVIL NUEVO</span>' : ''}${x.id.startsWith('ext-') ? ' <span class="tag" style="background:#a16207">OTRA INST.</span>' : ''}${x.id !== '-' && e[0] !== 'Operativo' ? ` <span class="xs" style="color:${e[1]};font-weight:700">${e[0]}</span>` : ''}</div>
        ${x.id !== '-' ? `<div class="xs muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${ch ? 'Chofer: ' + esc(ch.nombre) : 'Sin chofer indicado'}</div>` : ''}</div>
        <b style="font-size:17px;flex:none" title="Dotación">${x.regs.length}</b></button>`;
    }).join('') : '<div class="muted small">Todavía no llegó ningún móvil.</div>';
  }

  /* ---------- RECAMBIO DE DOTACIÓN (tramos de cada móvil) ---------- */
  const infoMovil = mid => { const i = st.mmap[mid]; const d = dotaciones().find(x => x.id === mid); return { nombre: movEst[mid]?.nombre || i?.nombre || d?.nombre || 'Móvil', baseId: movEst[mid]?.baseId || i?.baseId || d?.regs[0]?.baseId || '', tipo: movEst[mid]?.tipo || i?.tipo || d?.regs.find(r => r.movilTipo)?.movilTipo || '' }; };
  const nombreMov = mid => mid === '-' ? 'sin móvil' : infoMovil(mid).nombre;
  // moves: [{ pids, dest (id del móvil o '-' = sin móvil), chofer }] · Arma la dotación nueva y los tramos de cada móvil que cambia
  async function moverDotaciones(moves, horaMs, kms = {}) {
    const v = JSON.parse(JSON.stringify(movEst || {}));
    const antes = aplicarMoviles(regsRaw, movEst);
    const crew = (lista, mid) => lista.filter(r => r.movilId === mid);
    const movidos = new Set(moves.flatMap(x => x.pids));
    let orden = Date.now();
    moves.forEach(mv => {
      const set = new Set(mv.pids);
      Object.values(v).forEach(x => { if (Array.isArray(x?.dotacion)) x.dotacion = x.dotacion.filter(p => !set.has(p)); if (x && set.has(x.chofer) && x !== v[mv.dest]) x.chofer = ''; });
      if (mv.dest === '-') { v['-'] = { ...(v['-'] || {}), dotacion: [...new Set([...(v['-']?.dotacion || []), ...mv.pids])], orden: ++orden }; return; }
      const ya = crew(aplicarMoviles(regsRaw, v), mv.dest).map(r => r.id).filter(p => !set.has(p));
      v[mv.dest] = { ...infoMovil(mv.dest), ...(v[mv.dest] || {}), dotacion: [...ya, ...mv.pids], chofer: mv.chofer ?? v[mv.dest]?.chofer ?? '', orden: ++orden };
    });
    const despues = aplicarMoviles(regsRaw, v);
    const mids = new Set([...antes, ...despues].map(r => r.movilId).filter(m => m && m !== '-'));
    const cambios = [];
    mids.forEach(mid => {
      const b = crew(antes, mid).map(r => r.id), a = crew(despues, mid).map(r => r.id);
      const aVig = crew(despues, mid).filter(r => movidos.has(r.id) || presente(r, est)).map(r => r.id);
      const igual = b.length === a.length && b.every(p => a.includes(p));
      if (igual && !moves.some(x => x.dest === mid)) return;
      let t = tramosDe(mid, movEst, regsRaw);
      const ult = t.at(-1); if (ult && !ult.fin && !ult.implicito) ult.dot = [...new Set([...(ult.dot || []), ...b])];
      const ch = despues.find(r => r.movilId === mid && r.chofer)?.id || '';
      t = nuevoTramo(t, horaMs, aVig, ch, kms[mid]);
      t.forEach(x => delete x.implicito);
      cambios.push({ mid, data: { ...infoMovil(mid), ...(v[mid] || {}), dotacion: a, chofer: v[mid]?.chofer ?? ch, tramos: t } });
    });
    if (v['-']) cambios.push({ mid: '-', data: { dotacion: v['-'].dotacion, orden: v['-'].orden } });
    if (cambios.length) await db.setMovilesMesa(eid, cambios, por());
    return cambios;
  }
  function modalRecambio(mid) {
    const loc = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const A = infoMovil(mid);
    const pres = regs.filter(r => presente(r, est));
    const actuales = pres.filter(r => r.movilId === mid);
    const otros = dotaciones().filter(d => d.id !== '-' && d.id !== mid);
    const sel = new Set(); let chA = ''; let dest = ''; let chD = ''; let modo = 'siguen';
    const m = modal(`<h2>Recambio de dotación · ${esc(A.nombre)}</h2>
      <div class="small muted mt8">Para cuando los móviles intercambian personal en el lugar. Queda el historial de tramos de cada móvil.</div>
      <div class="row wrap" style="gap:12px;align-items:flex-start">
        <label class="field" style="flex:1 1 200px"><span class="label">Hora del recambio</span><input class="input" type="datetime-local" id="rchora" value="${loc(new Date())}"></label>
        <label class="field" style="flex:1 1 140px"><span class="label">Km del ${esc(A.nombre)} <span class="muted2">(opcional)</span></span><input class="input" id="rckm" inputmode="numeric" maxlength="9"></label></div>
      <div id="rccuerpo"></div><div id="rcerr" class="small mt12" style="color:#f87171"></div>
      <button class="btn red big block mt16" id="rcok">Guardar recambio</button>`, { wide: true });
    const pinta = () => {
      const quedan = actuales.filter(r => !sel.has(r.id));
      const grupos = [[mid, A.nombre + ' (ahora)'], ...otros.map(d => [d.id, d.nombre]), ['-', 'Sin móvil']].map(([k, n]) => [k, n, pres.filter(r => (r.movilId || '-') === k)]).filter(g => g[2].length);
      if (!dest) { const cuenta = {}; pres.filter(r => sel.has(r.id) && r.movilId && r.movilId !== mid).forEach(r => cuenta[r.movilId] = (cuenta[r.movilId] || 0) + 1); dest = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0]?.[0] || ''; }
      const opDest = [...otros.map(d => [d.id, d.nombre]), ...st.moviles.filter(x => x.baseId === A.baseId && x.id !== mid && !otros.some(d => d.id === x.id) && x.estado !== 'fuera_servicio').map(x => [x.id, x.nombre + ' (padrón)'])];
      $('#rccuerpo', m.el).innerHTML = `
        <div class="label mt16">1 · Se van en el ${esc(A.nombre)} (${sel.size})</div>
        <div class="card list mt8" style="max-height:280px;overflow:auto">${grupos.map(([k, n, l]) => `<div class="xs muted" style="padding:8px 12px 2px;font-weight:700">${esc(n)}</div>${l.map(r => `<div class="item" style="padding:7px 12px;gap:10px">
          <input type="checkbox" data-rcp="${r.id}" ${sel.has(r.id) ? 'checked' : ''} style="width:20px;height:20px"><div class="grow"><b class="small">${esc(r.nombre)}</b><div class="xs muted">${esc(baseNombre(r.baseId))}${r.chofer ? ' · chofer' : ''}</div></div>
          ${sel.has(r.id) ? `<button class="chip ${chA === r.id ? 'on' : ''}" data-rcch="${r.id}" style="padding:5px 11px;${chA === r.id ? 'background:#1e3a8a;border-color:#1e3a8a' : ''}">${chA === r.id ? 'Maneja ✓' : 'Maneja'}</button>` : ''}</div>`).join('')}`).join('') || '<div class="muted small" style="padding:12px">No hay personal presente.</div>'}</div>
        ${sel.size ? `<div class="chips mt8"><button class="chip ${modo === 'siguen' ? 'on' : ''}" data-rcmodo="siguen">Siguen en el operativo</button><button class="chip ${modo === 'salida' ? 'on' : ''}" data-rcmodo="salida" style="${modo === 'salida' ? 'background:#6d28d9;border-color:#6d28d9' : ''}">Dar salida (terminan el turno)</button></div>` : ''}
        ${quedan.length ? `<div class="label mt20">2 · Los que estaban en el ${esc(A.nombre)} (${quedan.length})</div>
        <div class="small muted mt8">${quedan.map(r => esc(r.nombre)).join(', ')}</div>
        <div class="chips mt8">${opDest.map(([k, n]) => `<button class="chip ${dest === k ? 'on' : ''}" data-rcd="${esc(k)}">Pasan al ${esc(n)}</button>`).join('')}<button class="chip ${dest === '-' ? 'on' : ''}" data-rcd="-">Quedan sin móvil</button><button class="chip ${dest === '' ? 'on' : ''}" data-rcd="">Siguen en el ${esc(A.nombre)}</button></div>
        ${dest && dest !== '-' ? `<div class="row wrap mt12" style="gap:8px;align-items:center"><span class="xs muted">Chofer en el ${esc(nombreMov(dest))}:</span>${quedan.map(r => `<button class="chip ${chD === r.id ? 'on' : ''}" data-rcchd="${r.id}" style="padding:5px 11px;${chD === r.id ? 'background:#1e3a8a;border-color:#1e3a8a' : ''}">${esc(r.nombre.split(' ')[0])}</button>`).join('')}</div>
          <label class="field" style="max-width:240px"><span class="label">Km del ${esc(nombreMov(dest))} <span class="muted2">(opcional)</span></span><input class="input" id="rckmd" inputmode="numeric" maxlength="9"></label>` : ''}` : ''}`;
    };
    pinta();
    m.el.addEventListener('change', e => { const cb = e.target.closest('[data-rcp]'); if (!cb) return; cb.checked ? sel.add(cb.dataset.rcp) : sel.delete(cb.dataset.rcp); if (!sel.has(chA)) chA = ''; if (sel.has(chD)) chD = ''; const kmd = $('#rckmd', m.el)?.value; pinta(); if (kmd && $('#rckmd', m.el)) $('#rckmd', m.el).value = kmd; });
    m.el.addEventListener('click', e => {
      const kmd = $('#rckmd', m.el)?.value;
      const c = e.target.closest('[data-rcch]'); if (c) { chA = chA === c.dataset.rcch ? '' : c.dataset.rcch; pinta(); }
      const d = e.target.closest('[data-rcd]'); if (d) { dest = d.dataset.rcd; chD = ''; pinta(); }
      const cd = e.target.closest('[data-rcchd]'); if (cd) { chD = chD === cd.dataset.rcchd ? '' : cd.dataset.rcchd; pinta(); }
      const mo = e.target.closest('[data-rcmodo]'); if (mo) { modo = mo.dataset.rcmodo; pinta(); }
      if (kmd && $('#rckmd', m.el)) $('#rckmd', m.el).value = kmd;
    });
    $('#rcok', m.el).onclick = async () => {
      const err = t => { $('#rcerr', m.el).textContent = t; };
      if (!sel.size) return err('Marcá a los efectivos que se van en el ' + A.nombre + '.');
      const hs = new Date($('#rchora', m.el).value).getTime();
      if (!isFinite(hs)) return err('Indicá la hora del recambio.');
      if (hs > Date.now() + 3 * 3600000) return err('La hora no puede ser más de 3 horas adelante.');
      const quedan = actuales.filter(r => !sel.has(r.id)).map(r => r.id);
      const moves = [{ pids: [...sel], dest: mid, chofer: chA }];
      if (quedan.length && dest) moves.push({ pids: quedan, dest, chofer: dest === '-' ? '' : chD });
      const km = String($('#rckm', m.el).value).replace(/\D/g, ''), kmD = String($('#rckmd', m.el)?.value || '').replace(/\D/g, '');
      const b = $('#rcok', m.el); b.disabled = true; b.textContent = 'Guardando…';
      try {
        await moverDotaciones(moves, hs, { [mid]: km, ...(dest && dest !== '-' ? { [dest]: kmD } : {}) });
        if (modo === 'salida') {
          const ps = regs.filter(r => sel.has(r.id) && presente(r, est));
          const cambios = ps.map(r => { const t = turnosDe(r, est); t[t.length - 1].hasta = Math.max(hs, t[t.length - 1].desde); return { pid: r.id, turnos: t }; });
          if (cambios.length) { await db.setTurnos(eid, cambios, por()); cambios.forEach(x => { estRaw[x.pid] = { ...(estRaw[x.pid] || {}), turnos: x.turnos }; }); est = conIngresos(estRaw, ing); }
        }
        const nomSel = regs.filter(r => sel.has(r.id)).map(r => r.nombre);
        log('movil', `Recambio de dotación ${fechaHora(new Date(hs))}: se van en el ${A.nombre} ${nomSel.length} (${nomSel.join(', ')})${chA ? ', chofer ' + regs.find(r => r.id === chA)?.nombre : ''}${modo === 'salida' ? ' · con salida' : ''}${quedan.length && dest ? ` · ${quedan.length} pasan al ${nombreMov(dest)}` : ''}${km ? ` · km ${km}` : ''}`);
        toast('Recambio registrado'); m.close(); resumen(); filas();
      } catch (er) { err(errorMsg(er)); b.disabled = false; b.textContent = 'Guardar recambio'; }
    };
  }
  // En qué móviles estuvo un efectivo (según los tramos)
  const movilesDe = pid => Object.keys(movEst || {}).filter(k => k !== '-').flatMap(k => tramosDe(k, movEst, regsRaw).filter(x => (x.dot || []).includes(pid)).map(x => ({ ...x, nombre: nombreMov(k) }))).sort((a, b) => a.ini - b.ini);
  const fmtKm = v => v ? Number(v).toLocaleString('es-AR') + ' km' : '';
  const htmlTramos = (mid, editable) => {
    const t = tramosDe(mid, movEst, regsRaw); if (!t.length) return '';
    const nom = id => regsRaw.find(r => r.id === id)?.nombre || '—';
    return `<div class="label mt20">Tramos del móvil</div><div class="card list mt8" style="overflow:hidden">${t.map((x, i) => `<div class="item" style="padding:9px 12px;align-items:flex-start;gap:10px;flex-wrap:wrap">
      <b style="width:64px;flex:none">${i === 0 ? 'Ida' : 'Tramo ' + (i + 1)}</b>
      <div style="flex:1;min-width:200px"><div class="small">${fechaHora(new Date(x.ini))} → ${x.fin ? fechaHora(new Date(x.fin)) : '<span style="color:#86efac">en curso</span>'}</div>
        <div class="xs muted">${(x.dot || []).length} efectivo${(x.dot || []).length === 1 ? '' : 's'}${x.chofer ? ' · chofer ' + esc(nom(x.chofer)) : ''}: ${(x.dot || []).map(p => esc(nom(p))).join(', ')}</div></div>
      ${editable ? `<div class="row" style="gap:6px"><input class="input" data-tki="${i}" value="${esc(x.kmIni || '')}" placeholder="km inicio" inputmode="numeric" style="width:96px;padding:6px 8px;font-size:13px"><input class="input" data-tkf="${i}" value="${esc(x.kmFin || '')}" placeholder="km fin" inputmode="numeric" style="width:96px;padding:6px 8px;font-size:13px"></div>` : `<span class="xs muted">${[fmtKm(x.kmIni), fmtKm(x.kmFin)].filter(Boolean).join(' → ')}</span>`}</div>`).join('')}</div>
      ${editable ? '<button class="btn ghost sm mt8" data-tkok>Guardar kilómetros</button>' : ''}`;
  };
  // Móvil que el efectivo escribió a mano y todavía no está en el padrón de móviles
  const esMovilNuevo = x => x.id.startsWith('nuevo-') && !st.moviles.some(m => m.baseId === x.regs[0]?.baseId && norm(m.nombre) === norm(x.nombre));
  function modalMovil(mid) {
    const x = dotaciones().find(d => d.id === mid); if (!x) return;
    const ch = x.regs.find(r => r.chofer); const actual = movEst[mid]?.estado || 'operativo'; const info = st.mmap[mid];
    const m = modal(`<h2>${esc(x.nombre)}</h2><div class="small muted mt8">${info ? esc([info.tipo, info.patente, 'Base ' + baseNombre(info.baseId)].filter(Boolean).join(' · ')) : ''}</div>
      ${mid !== '-' ? `<div class="label mt20">Estado en el operativo</div><div class="chips mt8">${Object.entries(EST_MOV).map(([k, [t, c]]) => `<button class="chip ${actual === k ? 'on' : ''}" data-me="${k}" style="${actual === k ? `background:${c};border-color:${c}` : ''}">${t}</button>`).join('')}</div>` : ''}
      <div class="label mt20">Dotación (${x.regs.length})</div>
      <div class="card list mt8" style="overflow:hidden">${x.regs.map(r => `<div class="item" style="padding:9px 12px">${avatar(r.nombre, col(r.baseId))}<div class="grow"><b>${esc(r.nombre)}</b><div class="xs muted">${esc(origen(r))}${asig[r.id]?.sector ? ' · ' + esc(asig[r.id].sector) : ''}</div></div>${r.chofer ? '<span class="tag" style="background:#1e3a8a">CHOFER</span>' : ''}</div>`).join('')}</div>
      ${esMovilNuevo(x) ? `<div class="card pad mt16" style="border-color:#2563eb;background:rgba(29,78,216,.12)"><div class="small">Este móvil lo cargó un efectivo al registrarse y <b>no está en el padrón de móviles</b> de Base ${esc(baseNombre(x.regs[0]?.baseId))}.</div>${puedeBase(x.regs[0]?.baseId) ? `<button class="btn ghost sm mt12" data-maddpad>${ic.plus(15)} Agregar al padrón de móviles</button>` : ''}</div>` : ''}
      ${mid !== '-' ? htmlTramos(mid, puedeEv(ev)) : ''}
      <div class="row wrap mt16" style="gap:10px">${mid !== '-' && puedeEv(ev) && ev.estado === 'abierto' ? `<button class="btn" data-mrec style="background:#0e7490;border-color:#0e7490">⇄ Recambio de dotación</button>` : ''}${mid !== '-' ? `<button class="btn red" data-masig>${ic.pin(16)} Asignar sector a toda la dotación</button>` : ''}<button class="btn ghost" data-mfil>Ver en la tabla</button></div>`, { wide: true });
    m.el.onclick = async e => {
      if (e.target.closest('[data-maddpad]')) {
        const r0 = x.regs[0];
        try { await db.saveMovil({ nombre: x.nombre, baseId: r0.baseId, tipo: x.regs.find(r => r.movilTipo)?.movilTipo || 'Simple', estado: 'en_servicio', patente: '' }); log('movil', `${x.nombre} agregado al padrón de móviles de Base ${baseNombre(r0.baseId)}`); toast(`${esc(x.nombre)} agregado al padrón`); m.close(); }
        catch (er) { toast(esc(errorMsg(er)), 'err'); }
        return;
      }
      if (e.target.closest('[data-mrec]')) { m.close(); modalRecambio(mid); return; }
      if (e.target.closest('[data-tkok]')) {
        const t = tramosDe(mid, movEst, regsRaw); const lim = v => String(v || '').replace(/\D/g, '').slice(0, 9);
        t.forEach((x, i) => { x.kmIni = lim($(`[data-tki="${i}"]`, m.el)?.value); x.kmFin = lim($(`[data-tkf="${i}"]`, m.el)?.value); delete x.implicito; });
        try { await db.setMovilesMesa(eid, [{ mid, data: { ...infoMovil(mid), tramos: t } }], por()); toast('Kilómetros guardados'); } catch (er) { toast(esc(errorMsg(er)), 'err'); }
        return;
      }
      const b = e.target.closest('[data-me]');
      if (b && b.dataset.me === 'en_base') { const t = tramosDe(mid, movEst, regsRaw); const u = t.at(-1); if (u && !u.fin) { u.fin = Date.now(); t.forEach(x => delete x.implicito); try { await db.setMovilesMesa(eid, [{ mid, data: { ...infoMovil(mid), tramos: t } }], por()); } catch {} } }
      if (b) { try { await db.setMovilEstado(eid, mid, b.dataset.me, por()); log('movil', `${x.nombre}: ${EST_MOV[b.dataset.me][0]}`); m.close(); toast(`${esc(x.nombre)}: ${EST_MOV[b.dataset.me][0]}`, 'info'); } catch (er) { toast(esc(errorMsg(er)), 'err'); } return; }
      if (e.target.closest('[data-masig]')) { m.close(); modalAsignar(ev, x.regs.map(r => r.id), asig, regs, null, `Dotación del ${x.nombre}`); return; }
      if (e.target.closest('[data-mfil]')) { m.close(); fm = mid; tab = 'personal'; pintarTab(); resumen(); filas(); }
    };
  }

  /* ---------- BITÁCORA ---------- */
  function pintarBitacora() {
    const box = $('#pbita'); if (!box) return;
    const items = itemsBitacora(ev, regs, reps, bita).reverse();
    const tipos = [['todo', 'Todo'], ['llegada', 'Llegadas'], ['reporte', 'Reportes'], ['asignacion', 'Asignaciones'], ['movil', 'Móviles'], ['nota', 'Notas']];
    const vis = fbit === 'todo' ? items : items.filter(i => i.tipo === fbit || (fbit === 'reporte' && i.tipo === 'respuesta'));
    const mostrar = bitaAbierta ? vis : vis.slice(0, 3);
    const notaInput = document.activeElement?.id === 'bnota' ? $('#bnota').value : null;
    box.innerHTML = `<div class="row wrap" style="padding:14px 18px;gap:12px;border-bottom:1px solid var(--b)">
        <div class="bb" style="font-size:17px">Bitácora del evento</div><span class="xs muted">${items.length} entrada${items.length === 1 ? '' : 's'}</span>
        ${bitaAbierta ? `<div class="chips">${tipos.map(([k, t]) => `<button class="chip ${fbit === k ? 'on' : ''}" data-fbit="${k}" style="padding:5px 11px;font-size:12.5px">${t}</button>`).join('')}</div>` : ''}
        <button class="btn ghost sm right" data-bita-toggle>${bitaAbierta ? '▲ Contraer' : '▼ Ver todo'}</button></div>
      ${bitaAbierta && puedeEv(ev) ? `<div class="row" style="padding:12px 18px;gap:10px;border-bottom:1px solid var(--b)"><input class="input grow" id="bnota" maxlength="500" placeholder="Agregar una nota a la bitácora (ej.: Se pide apoyo aéreo)" style="padding:10px 14px;font-size:15px"><button class="btn red sm" data-bnota>${ic.plus(15)} Agregar</button></div>` : ''}
      <div style="${bitaAbierta ? 'max-height:420px;overflow:auto' : ''}">${mostrar.map(i => `<div class="row" style="padding:9px 18px;gap:12px;border-bottom:1px solid #1f1f24;align-items:flex-start">
        <span class="xs muted" style="width:44px;flex:none;padding-top:2px">${hora(i.hora)}</span><span style="width:9px;height:9px;border-radius:50%;background:${i.color};flex:none;margin-top:6px"></span>
        <div class="grow small" style="line-height:1.45">${i.html}${i.por ? ` <span class="xs muted">· ${esc(i.por)}</span>` : ''}</div>
        ${i.id && esAdmin() ? `<button class="iconbtn" style="width:28px;height:28px" data-bdel="${i.id}" title="Borrar nota">${ic.trash(14)}</button>` : ''}</div>`).join('') || '<div class="muted small" style="padding:14px 18px">Sin entradas todavía.</div>'}</div>
      ${!bitaAbierta && vis.length > 3 ? `<button class="small muted" data-bita-toggle style="padding:10px 18px;text-decoration:underline">Ver ${vis.length - 3} entradas más</button>` : ''}`;
    if (notaInput !== null && $('#bnota')) { $('#bnota').value = notaInput; $('#bnota').focus(); }
    const bn = $('#bnota'); if (bn) bn.onkeydown = e => { if (e.key === 'Enter') agregarNota(); };
  }
  async function agregarNota() {
    const t = limpiaNombre($('#bnota')?.value || ''); if (!t) return;
    $('#bnota').value = ''; await log('nota', t); toast('Nota agregada a la bitácora');
  }

  /* ---------- MAPA ---------- */
  async function abrirMapa() {
    if (mapa) { mapa.L && mapa.m.invalidateSize(); mapa.pintar(reps); mapa.puntos?.(asig, regs); mapa.capas?.(capas, capasOcultas); pintarCapas(); return; }
    mapa = { pintar() {} };
    try { mapa = await crearMapa($('#mapa'), $('#mleyenda'), $('#mvacio'), accionReporte); mapa.pintar(reps, true); mapa.puntos(asig, regs); mapa.capas(capas, capasOcultas, true); pintarCapas(); }
    catch (er) { console.error(er); mapa = null; $('#mapa').innerHTML = '<div class="muted" style="padding:30px;text-align:center">No se pudo cargar el mapa.</div>'; }
  }
  async function accionReporte(e) {
    const resp = { por: (st.user.nombre || 'Mesa') };
    const rv = e.target.closest('[data-rv]'); if (rv) { try { await db.actualizarReporte(eid, rv.dataset.rv, { estado: 'visto', respPor: resp.por }); } catch (er) { toast(esc(errorMsg(er)), 'err'); } return true; }
    const rs = e.target.closest('[data-rs]'); if (rs) { try { await db.actualizarReporte(eid, rs.dataset.rs, { estado: 'resuelto', respPor: resp.por }); } catch (er) { toast(esc(errorMsg(er)), 'err'); } return true; }
    const rr = e.target.closest('[data-rr]'); if (rr) { modalResponder(eid, reps.find(x => x.id === rr.dataset.rr)); return true; }
    const rd = e.target.closest('[data-rdel]');
    if (rd) {
      const r = reps.find(x => x.id === rd.dataset.rdel); if (!r) return true;
      const desc = `${tipoRep(r.tipo).t} de ${r.autorNombre} (${hora(r.hora)})`;
      if (!await confirmar(`¿Borrar el reporte <b>${esc(desc)}</b>?<div class="small muted mt8">${esc(String(r.texto || '').slice(0, 120))}</div><div class="small mt8" style="color:#fca5a5">No se puede deshacer. Queda anotado en la bitácora.</div>`, { ok: 'Borrar reporte', peligro: true })) return true;
      try { await db.borrarReporte(eid, r.id); log('estado', `Reporte borrado: ${desc}`); toast('Reporte borrado', 'info'); }
      catch (er) { toast(esc(errorMsg(er)), 'err'); }
      return true;
    }
    return false;
  }

  const unEv = db.watchEvento(eid, e => { ev = e; todo(); if (e && sessionStorage.getItem('etac_abrir_qr') === eid) { sessionStorage.removeItem('etac_abrir_qr'); modalQR(e); } }, er => toast(esc(errorMsg(er)), 'err'));
  const unRegs = db.watchRegistros(eid, r => {
    if (!primera) {
      const llegados = r.filter(x => !vistos.has(x.id));
      llegados.forEach(x => nuevos.set(x.id, Date.now()));
      const grupos = {};
      llegados.forEach(x => (grupos[x.porId || x.id] = grupos[x.porId || x.id] || []).push(x));
      Object.values(grupos).forEach(g => { const l = g.find(x => x.id === x.porId) || g[0]; toast(`<b>Nuevo registro · ${hora(l.hora)}</b><div class="small" style="color:#a7f3c0">${esc(l.nombre)}${g.length > 1 ? ` + ${g.length - 1} compañero${g.length > 2 ? 's' : ''}` : ''} · ${esc(baseNombre(l.baseId))}</div>`); });
    }
    r.forEach(x => vistos.add(x.id)); primera = false;
    regsRaw = r; regs = aplicarMoviles(regsRaw, movEst); reps = conCargo(repsRaw); todo();
  }, er => toast(esc(errorMsg(er)), 'err'));
  const unReps = db.watchReportes(eid, r => {
    if (!primeraRep) {
      r.filter(x => !repVistos.has(x.id)).forEach(x => {
        const t = tipoRep(x.tipo); const urg = x.tipo === 'urgente' || x.triage === 'rojo';
        toast(`<b style="color:${t.c}">${urg ? '⚠ ' : ''}${esc(t.t)} · ${hora(x.hora)}</b><div class="small">${esc(x.autorNombre)}: ${esc(x.texto.slice(0, 90))}${x.texto.length > 90 ? '…' : ''}</div>`, urg ? 'err' : 'info', urg ? 12000 : 6000);
        if (urg) beep(3); else beep(1);
      });
    }
    r.forEach(x => repVistos.add(x.id)); primeraRep = false;
    repsRaw = r; reps = conCargo(r); todo();
  }, er => toast(esc(errorMsg(er)), 'err'));
  const unAsig = db.watchAsignaciones(eid, a => { asig = Object.fromEntries(a.map(x => [x.id, x])); todo(); }, er => toast(esc(errorMsg(er)), 'err'));
  const unMov = db.watchMovilEstado(eid, m => { movEst = m; regs = aplicarMoviles(regsRaw, movEst); if (ev && $('#pcount')) { resumen(); filas(); } }, () => {});
  const unBita = db.watchBitacora(eid, b => { bita = b; if (ev) pintarBitacora(); }, () => {});
  const unEq = db.watchEquipo(eid, x => { equipo = x; badgeEquipo(); pintarEquipo(); pintarTV(); }, () => {});
  const unCat = db.watchCatalogo(x => { cat = x; pintarEquipo(); }, () => {});
  const unCap = db.watchCapas(eid, c => { capas = c.sort((a, b) => (a.hora || 0) - (b.hora || 0)); pintarCapas(); }, () => {});
  const unSp = db.watchSinPadron(eid, m => { sp = m; Object.entries(m).forEach(([id, x]) => { if (x.dni) { st.dniSinPadron[id] = x.dni; if (!st.dni[id]) st.dni[id] = x.dni; } }); if (ev && $('#pcount')) { resumen(); filas(); } }, () => {});
  const unEst = db.watchEstadia(eid, e => { estRaw = e; est = conIngresos(estRaw, ing); if (ev && $('#pcount')) { resumen(); filas(); } }, () => {});
  const unIng = db.watchIngresos(eid, x => { ing = x; est = conIngresos(estRaw, ing); if (ev && $('#pcount')) { resumen(); filas(); } }, () => {});
  const tick = setInterval(() => { if ($('#rows')) { filas(); resumen(); } }, 30000);

  root.onclick = async e => {
    const tb = e.target.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; pintarTab(); return; }
    const f = e.target.closest('[data-fb]'); if (f) { fb = f.dataset.fb === fb ? '' : f.dataset.fb; if (!f.dataset.fb) { fg = ''; fs = ''; fm = ''; } resumen(); filas(); return; }
    const g = e.target.closest('[data-fg]'); if (g) { const v = g.dataset.fg === '-' ? '' : g.dataset.fg; fg = fg === v ? '' : v; resumen(); filas(); return; }
    const fr = e.target.closest('[data-fr]'); if (fr) { frep = fr.dataset.fr; reportes(); return; }
    if (e.target.closest('[data-sinpad]')) { modalSinPadron(); return; }
    if (e.target.closest('[data-capadd]')) { modalAgregarCapa({ st, db, eid, regs, capas, por, log, baseNombre }); return; }
    const qm = e.target.closest('[data-qmodo]'); if (qm) { const q = quemadoCfg(idec); q.modo = qm.dataset.qmodo; if (q.modo === 'varios' && !q.anios.length) q.anios = [q.anio]; idec.q = q; guardarIdec(); pintarCapas(); return; }
    const qa = e.target.closest('[data-qanio]'); if (qa) { const q = quemadoCfg(idec); q.anio = +qa.dataset.qanio; idec.q = q; guardarIdec(); pintarCapas(); return; }
    const idb = e.target.closest('[data-idec]'); if (idb) { const k = idb.dataset.idec; idec.on = idec.on.includes(k) ? idec.on.filter(x => x !== k) : [...idec.on, k]; guardarIdec(); pintarCapas(); return; }
    if (e.target.closest('[data-capt]')) { capasAbierta = !capasAbierta; pintarCapas(); return; }
    const cv = e.target.closest('[data-capv]'); if (cv) { cv.checked ? capasOcultas.delete(cv.dataset.capv) : capasOcultas.add(cv.dataset.capv); pintarCapas(); return; }
    const cz = e.target.closest('[data-capz]'); if (cz) { const cp = capas.find(x => x.id === cz.dataset.capz); if (cp && mapa?.enfocarCapa) { capasOcultas.delete(cp.id); pintarCapas(); mapa.enfocarCapa(cp); } return; }
    const cd = e.target.closest('[data-capdel]'); if (cd) { const cp = capas.find(x => x.id === cd.dataset.capdel); if (cp && await confirmar(`¿Borrar <b>${esc(cp.nombre)}</b> del mapa?`, { ok: 'Borrar', peligro: true })) { try { await db.borrarCapa(eid, cp.id); log('mapa', `Se borró del mapa: ${cp.nombre}`); } catch (er) { toast(esc(errorMsg(er)), 'err'); } } return; }
    const mm = e.target.closest('[data-movmesa]'); if (mm) { modalMovilMesa(mm.dataset.movmesa === 'sel' ? [...sel] : []); return; }
    const feb = e.target.closest('[data-fe]'); if (feb) { fe = feb.dataset.fe; sel.clear(); resumen(); filas(); return; }
    if (e.target.closest('[data-eqent]')) { modalEntregar(); return; }
    if (e.target.closest('[data-eqstock]')) { modalStock(); return; }
    const eqd = e.target.closest('[data-eqdev]'); if (eqd) { modalDevolver(eqd.dataset.eqdev); return; }
    const eqv = e.target.closest('[data-eqval]'); if (eqv) { const x = equipo.find(y => y.id === eqv.dataset.eqval); if (x) { try { await db.updEquipo(eid, x.id, { estado: 'entregado', validado: Date.now(), validadoPor: por() }); log('equipo', `Validado ${x.efNombre}: ${txtEq(x)}`); } catch (er) { toast(esc(errorMsg(er)), 'err'); } } return; }
    const eqc = e.target.closest('[data-eqcor]'); if (eqc) { const x = equipo.find(y => y.id === eqc.dataset.eqcor); if (x) modalCorregir(x); return; }
    const eqr = e.target.closest('[data-eqrec]'); if (eqr) { const x = equipo.find(y => y.id === eqr.dataset.eqrec); if (x && await confirmar(`¿Rechazar <b>${esc(txtEq(x))}</b> declarado por ${esc(x.efNombre)}?`, { ok: 'Rechazar', peligro: true })) { try { await db.borrarEquipo(eid, x.id); log('equipo', `Rechazado ${x.efNombre}: ${txtEq(x)}`); } catch (er) { toast(esc(errorMsg(er)), 'err'); } } return; }
    const fs = e.target.closest('[data-faltasal]'); if (fs) { modalFaltaSalida(fs.dataset.faltasal); return; }
    const rin = e.target.closest('[data-reingpanel]'); if (rin) { modalReingresoMesa(rin.dataset.reingpanel); return; }
    const sal = e.target.closest('[data-salida]'); if (sal) { modalSalida(sal.dataset.salida === 'sel' ? [...sel] : [sal.dataset.salida]); return; }
    if (e.target.closest('[data-salpres]')) { modalSalida(regs.filter(activo).map(r => r.id)); return; }
    const fch = e.target.closest('[data-fechas]'); if (fch) { modalFechas(fch.dataset.fechas === 'sel' ? [...sel] : [fch.dataset.fechas]); return; }
    const fmb = e.target.closest('[data-fm]'); if (fmb) { fm = fm === fmb.dataset.fm ? '' : fmb.dataset.fm; resumen(); filas(); return; }
    const mv = e.target.closest('[data-movil]'); if (mv) { modalMovil(mv.dataset.movil); return; }
    if (e.target.closest('[data-bita-toggle]')) { bitaAbierta = !bitaAbierta; localStorage.setItem('etac_bita_abierta', bitaAbierta ? '1' : '0'); pintarBitacora(); return; }
    const fbt = e.target.closest('[data-fbit]'); if (fbt) { fbit = fbt.dataset.fbit; pintarBitacora(); return; }
    if (e.target.closest('[data-bnota]')) { agregarNota(); return; }
    const bd = e.target.closest('[data-bdel]'); if (bd) { if (await confirmar('¿Borrar esta entrada de la bitácora?', { ok: 'Borrar', peligro: true })) db.borrarBitacora(eid, bd.dataset.bdel).catch(er => toast(esc(errorMsg(er)), 'err')); return; }
    const fsb = e.target.closest('[data-fs]'); if (fsb) { fs = fs === fsb.dataset.fs ? '' : fsb.dataset.fs; tab = 'personal'; pintarTab(); resumen(); filas(); return; }
    const cb = e.target.closest('[data-sel]'); if (cb) { cb.checked ? sel.add(cb.dataset.sel) : sel.delete(cb.dataset.sel); filas(); return; }
    if (e.target.closest('[data-limpiar]')) { sel.clear(); filas(); return; }
    const as = e.target.closest('[data-asig]'); if (as) { const ids = as.dataset.asig === 'sel' ? [...sel] : [as.dataset.asig]; modalAsignar(ev, ids, asig, regs, () => { if (as.dataset.asig === 'sel') { sel.clear(); filas(); } }); return; }
    const qu = e.target.closest('[data-quitar]');
    if (qu) { const ids = [...sel]; if (await confirmar(`¿Quitar el sector y la tarea de ${ids.length} efectivo${ids.length > 1 ? 's' : ''}?`, { ok: 'Quitar', peligro: true })) { try { await db.asignar(eid, ids, {}, st.user.nombre); sel.clear(); filas(); toast('Asignación quitada', 'info'); } catch (er) { toast(esc(errorMsg(er)), 'err'); } } return; }
    const vm = e.target.closest('[data-vermapa]'); if (vm) { tab = 'mapa'; pintarTab(); setTimeout(() => mapa?.enfocar?.(vm.dataset.vermapa), 400); return; }
    if (await accionReporte(e)) return;
    const d = e.target.closest('[data-del]');
    if (d) {
      const r = regs.find(x => x.id === d.dataset.del);
      if (await confirmar(`¿Quitar a ${esc(r?.nombre)} del operativo?`, { ok: 'Quitar', peligro: true })) {
        try { await db.borrarRegistro(eid, d.dataset.del); toast('Registro quitado', 'info'); } catch (er) { toast(esc(errorMsg(er)), 'err'); }
      }
      return;
    }
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a || !ev) return;
    if (a === 'qr') modalQR(ev);
    if (a === 'wa') modalWA(ev);
    if (a === 'manual') modalRegistroManual(ev, () => regs, { reingreso: modalReingresoMesa });
    if (a === 'simular') db.simularLlegada(eid);
    if (a === 'simrep') db.simularReporte(eid);
    const extra = { movEst, est, capas, equipo, bitacora: itemsBitacora(ev, regs, reps, bita) };
    if (a === 'recambio') modalRecambio();
    if (a === 'citar') modalCitacion(ev);
    if (a === 'resp') modalResponsable();
    if (a === 'acargo') modalACargo();
    if (a === 'sumarme') modalSumarme();
    if (a === 'campo') modoCampo();
    if (a === 'soloVer') { try { localStorage.setItem(claveVer(), '1'); } catch {} pintarSumarme(); }
    if (a === 'nomina') modalNominas(ctx(), { ...ev, id: eid }, { regs, est, movEst });
    if (a === 'partediario') informes.modalParteDiario(ctx(), ev, { regs, reps, est, bitacora: extra.bitacora });
    if (a === 'excel') exportarEvento(ev, regs, reps, asig, extra);
    if (a === 'print') imprimirEvento(ev, regs, reps, asig);
    if (a === 'informe') informes.modalInforme(ctx(), ev, { regs, reps, asig, movEst, est, capas, equipo, bitacora: extra.bitacora, dotaciones: dotaciones(),
      excel: (evP, d) => exportarEvento({ ...evP, nombre: `${ev.nombre} (parcial ${fecha(evP.inicio).slice(0, 5)} ${hora(evP.inicio)})` }, d.regs, d.reps, asig, { movEst, est: d.est, capas: d.capas, equipo: d.equipo, bitacora: d.bitacora }) });
    if (a === 'asistencia') informes.imprimirAsistencia(ctx(), ev, regs);
    if (a === 'constancias') informes.modalConstancias(ctx(), ev, regs);
    if (a === 'editcap') modalEditarCapacitacion(ev);
    if (a === 'cerrar' && !esCap() && !(await avisoEquipoCierre())) return;
    if (a === 'cerrar' && (esOp() && regs.some(activo) ? await modalSalida(regs.filter(activo).map(r => r.id), true) : await confirmar(esCap() ? '¿Cerrar la capacitación? Ya no se aceptan registros y quedan disponibles las constancias.' : esDes() ? `¿Cerrar el despliegue? Los ${regs.filter(activo).length} que siguen allá quedan con regreso hoy y se calculan los días de cada uno.` : '¿Cerrar el evento? Ya no se aceptarán registros ni reportes nuevos.', { ok: esCap() ? 'Cerrar capacitación' : esDes() ? 'Cerrar despliegue' : 'Cerrar evento', peligro: true }))) {
      try {
        const evc = { ...ev, cierre: new Date() };
        if (esDes()) { const hoy = isoDia(new Date()); const abiertos = regs.filter(activo); if (abiertos.length) await db.setEstadias(eid, abiertos.map(r => { const p = periodosDe(r, est).map(x => ({ ...x })); p[p.length - 1].regreso = hoy; return { pid: r.id, periodos: p }; }), por()); abiertos.forEach(r => { const p = periodosDe(r, est).map(x => ({ ...x })); p[p.length - 1].regreso = hoy; est[r.id] = { periodos: p }; }); }
        await db.setEstadoEvento(eid, 'cerrado', resumenEvento(evc, regs, reps, asig, guardiaDe, est));
        const nom = esCap() ? 'Capacitación cerrada' : esDes() ? 'Despliegue cerrado' : 'Evento cerrado';
        log('estado', nom); toast(nom, 'info');
        // Respaldo automático: archivo + Excel en este equipo y copia fija en Firebase
        await respaldar(true);
        setTimeout(() => exportarEvento(evc, regs, reps, asig, { movEst, est, capas, equipo, bitacora: itemsBitacora(ev, regs, reps, bita) }), 900);
        toast('Respaldo descargado y guardado', 'info', 5000);
      } catch (er) { toast(esc(errorMsg(er)), 'err'); }
    }
    if (a === 'respaldo') { respaldar(false); return; }
    if (a === 'tv') { abrirTV(); return; }
    if (a === 'borrar') { if (puedeBorrarEv(ev)) modalBorrarEvento(ev, regs, reps, asig); return; }
    if (a === 'reabrir' && await confirmar('¿Reabrir el evento para aceptar registros?', { ok: 'Reabrir' })) {
      try { await db.setEstadoEvento(eid, 'abierto'); log('estado', 'Evento reabierto'); } catch (er) { toast(esc(errorMsg(er)), 'err'); }
    }
  };
  return {
    update(kind) { if (['bases', 'padron', 'dni', 'config', 'moviles', '*'].includes(kind)) todo(); },
    unmount() { unEv(); unRegs(); unReps(); unAsig(); unMov(); unBita(); unEst(); unSp(); unCap(); unIng(); unEq(); unCat(); cerrarTV(); clearInterval(tick); mapa?.m?.remove(); },
  };
}

// Eliminar un evento: sólo Administrador, con confirmación escribiendo el código
function modalBorrarEvento(ev, regs, reps, asig) {
  const m = modal(`<h2 style="color:#fca5a5">Eliminar evento</h2>
    <div class="mt12"><b>${esc(ev.nombre)}</b> <span class="muted">· ${esc(ev.tipo)} · Base ${esc(ev.baseNombre)} · ${fechaHora(ev.inicio)}</span></div>
    <div class="card pad mt16 small" style="border-color:#7f1d1d;background:#2a0f0f;line-height:1.6">Se borran para siempre <b>${regs.length} registro${regs.length === 1 ? '' : 's'}</b>, <b>${reps.length} reporte${reps.length === 1 ? '' : 's'}</b> y las asignaciones de sector. No se puede deshacer.${ev.estado === 'abierto' ? '<br><b>El evento está abierto:</b> los efectivos que tengan el link ya no van a poder usarlo.' : ''}</div>
    ${regs.length || reps.length ? `<button class="btn ghost block mt16" data-x-excel>${ic.dl()} Descargar el Excel antes de borrar</button>` : ''}
    <label class="field"><span class="label">Para confirmar, escribí el código del evento: ${esc(ev.id)}</span><input class="input" id="bcod" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase;letter-spacing:.15em;font-weight:800"></label>
    <div id="berr2" class="small mt12" style="color:#f87171"></div>
    <div class="row mt16" style="justify-content:flex-end;gap:10px"><button class="btn ghost" data-no>Cancelar</button><button class="btn red" data-si disabled>${ic.trash(17)} Eliminar evento</button></div>`);
  const inp = $('#bcod', m.el), si = m.el.querySelector('[data-si]');
  inp.oninput = () => { si.disabled = inp.value.trim().toUpperCase() !== ev.id; };
  setTimeout(() => inp.focus(), 50);
  m.el.onclick = async e => {
    if (e.target.closest('[data-x-excel]')) return exportarEvento(ev, regs, reps, asig);
    if (e.target.closest('[data-no]')) return m.close();
    if (e.target.closest('[data-si]') && !si.disabled) {
      si.disabled = true; si.textContent = 'Eliminando…';
      try {
        await db.borrarEvento(ev.id, n => { si.textContent = `Eliminando… ${n}`; });
        try { await db.registrarBorrado({ evento: ev.id, nombre: ev.nombre || '', tipo: ev.tipo || '', baseId: ev.baseId || '', registros: regs.length, por: st.user?.nombre || '' }, st.user?.uid); } catch {}
        m.close(); toast('Evento eliminado', 'info'); location.hash = '#/eventos';
      } catch (er) { $('#berr2', m.el).textContent = errorMsg(er); si.disabled = false; si.innerHTML = `${ic.trash(17)} Eliminar evento`; }
    }
  };
}

function modalWA(ev) {
  const m = modal(`<h2>WhatsApp de la Mesa de Comando</h2><div class="small muted mt8">Los efectivos sin datos pueden mandar su reporte por WhatsApp a este número. WhatsApp lo envía apenas hay un poco de señal.</div>
    <label class="field"><span class="label">Celular</span><input class="input" id="wan" inputmode="tel" placeholder="Ej: 3541 633175 (sin 0 ni 15)" value="${esc(ev.whatsapp ? fmtWA(ev.whatsapp) : '')}"></label>
    <div id="waerr" class="small mt12" style="color:#f87171"></div><button class="btn red big block mt16" id="waok">Guardar</button>`);
  $('#waok', m.el).onclick = async () => {
    const t = $('#wan', m.el).value.trim(); const n = normalizarWA(t);
    if (t && !n) return $('#waerr', m.el).textContent = 'Número no válido: código de área y número, sin 0 ni 15.';
    try { await db.setWhatsappEvento(ev.id, n); if (n) localStorage.setItem('etac_wa_mesa', t); toast(n ? 'WhatsApp de la Mesa guardado' : 'WhatsApp quitado'); m.close(); } catch (er) { $('#waerr', m.el).textContent = errorMsg(er); }
  };
}

function modalResponder(eid, r) {
  if (!r) return;
  const rapidas = ['Recibido', 'En camino', 'Enviamos recursos', 'Esperar indicaciones', 'Trasladar al puesto sanitario'];
  const m = modal(`<h2>Responder a ${esc(r.autorNombre)}</h2><div class="small muted mt8" style="white-space:pre-wrap">${esc(r.texto)}</div>
    <div class="chips mt16">${rapidas.map(t => `<button class="chip" data-q="${t}">${t}</button>`).join('')}</div>
    <label class="field"><span class="label">Respuesta (la ve en su celular)</span><textarea class="input" id="rtx" rows="3" maxlength="500">${esc(r.respuesta || '')}</textarea></label>
    <label class="row mt12 small"><input type="checkbox" id="rres"> Marcar como resuelto</label>
    <button class="btn red big block mt16" id="rok">Enviar respuesta</button>`);
  m.el.onclick = async e => {
    const qb = e.target.closest('[data-q]'); if (qb) { $('#rtx', m.el).value = qb.dataset.q; return; }
    if (e.target.closest('#rok')) {
      const txt = $('#rtx', m.el).value.trim(); if (!txt) return;
      try { await db.actualizarReporte(eid, r.id, { respuesta: txt, respPor: st.user.nombre || 'Mesa de Comando', estado: $('#rres', m.el).checked ? 'resuelto' : (r.estado === 'nuevo' ? 'visto' : r.estado) }); toast('Respuesta enviada'); m.close(); }
      catch (er) { toast(esc(errorMsg(er)), 'err'); }
    }
  };
}

/* ---------- ASIGNAR SECTOR / TAREA ---------- */
function modalAsignar(ev, ids, asig, regs, alTerminar, titulo) {
  if (!ids.length) return;
  const uno = ids.length === 1 ? asig[ids[0]] : null;
  const det = { ...(uno?.det || {}) }; let tarea = uno?.tarea || ''; let punto = uno?.punto || null;
  const nombres = ids.map(id => regs.find(r => r.id === id)?.nombre).filter(Boolean);
  const hayAsignados = ids.some(id => asig[id]);
  const m = modal(`<h2>Asignar sector / tarea</h2>${titulo ? `<div class="bb mt8" style="color:#93c5fd">${esc(titulo)}</div>` : ''}
    <div class="small muted mt8">${nombres.slice(0, 4).map(esc).join(' · ')}${nombres.length > 4 ? ` y ${nombres.length - 4} más` : ''}</div>
    <div id="asg"></div>`, { wide: true });
  const grupo = (titulo, items, campo, valor = x => x, texto = x => x) => `<div class="label mt16">${titulo}</div><div class="chips mt8">${items.map(x => `<button class="chip ${det[campo] === valor(x) ? 'on' : ''}" data-c="${campo}" data-v="${esc(valor(x))}">${esc(texto(x))}</button>`).join('')}</div>`;
  function pinta() {
    const propios = ev.sectores || [];
    const etiqueta = etiquetaSector(det);
    $('#asg', m.el).innerHTML = `
      <div class="card pad mt16" style="background:#0f0f12"><div class="label">Queda así</div>
        <div class="bb mt8" style="font-size:20px;color:${etiqueta ? colorTexto(etiqueta) : 'var(--m)'}">${etiqueta ? esc(etiqueta) : 'Sin sector'}</div>
        <div class="small muted" style="margin-top:2px">${tarea ? 'Tarea: ' + esc(tarea) : 'Sin tarea'}</div></div>
      ${grupo('Sector', SECTORES_NUM, 's', x => String(x), x => 'Sector ' + x)}
      ${det.s ? grupo('Subdividir Sector ' + det.s + ' (opcional)', SUBSECTORES, 'sub', x => x, x => det.s + x) : ''}
      ${grupo('Parte del incendio', PARTES_INCENDIO, 'parte')}
      ${grupo('Punto cardinal', CARDINALES, 'card')}
      <div class="label mt16">Sectores propios de este evento</div>
      <div class="chips mt8">${propios.map(x => `<button class="chip ${det.propio === x ? 'on' : ''}" data-c="propio" data-v="${esc(x)}">${esc(x)}</button>`).join('')}
        <span class="row" style="gap:6px"><input class="input" id="nprop" placeholder="Nuevo: ej. Puesto sanitario" maxlength="40" style="width:220px;padding:8px 12px;font-size:14px"><button class="btn ghost sm" data-addprop>${ic.plus(15)} Agregar</button></span></div>
      <div class="label mt20">Tarea</div>
      <div class="chips mt8">${TAREAS.map(t => `<button class="chip ${tarea === t ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <input class="input mt12" id="ntarea" maxlength="80" placeholder="O escribí la tarea" value="${esc(TAREAS.includes(tarea) ? '' : tarea)}">
      <div class="label mt20">📍 Punto de trabajo en el mapa <span class="muted2">(opcional)</span></div>
      ${punto ? `<div class="row mt8" style="gap:10px;padding:10px 12px;border-radius:12px;background:rgba(56,189,248,.1);border:1px solid #0369a1"><div class="grow"><b style="color:#7dd3fc">${esc(fmtCoord(punto))}</b>${punto.nombre ? ` · ${esc(punto.nombre)}` : ''}<div class="xs muted">El efectivo lo ve con el botón “Cómo llegar”.</div></div><a class="btn ghost sm" target="_blank" rel="noopener" href="${linkMapa(punto)}">Ver</a><button class="btn ghost sm" data-pquitar>Quitar</button></div>` : ''}
      <div class="row wrap mt8" style="gap:8px"><button class="btn ghost sm" data-pmapa>${ic.pin(15)} ${punto ? 'Cambiar en el mapa' : 'Marcar en el mapa'}</button>
        <input class="input" id="pcoord" placeholder="O pegá coordenadas o un link de Google Maps" style="flex:1;min-width:220px;padding:8px 12px;font-size:14px"><button class="btn ghost sm" data-pusar>Usar</button></div>
      <div id="aerr" class="small mt12" style="color:#f87171"></div>
      <div class="row wrap mt16" style="gap:10px;justify-content:flex-end">
        ${hayAsignados ? `<button class="btn ghost" data-quitar2>Quitar asignación</button>` : ''}
        <button class="btn red" data-ok>${ic.pin(16)} Asignar a ${ids.length} efectivo${ids.length > 1 ? 's' : ''}</button></div>`;
    $('#ntarea', m.el).oninput = e => { tarea = e.target.value; const p = $('#asg .small.muted', m.el); if (p) p.textContent = tarea ? 'Tarea: ' + tarea : 'Sin tarea'; };
  }
  pinta();
  m.el.onclick = async e => {
    const c = e.target.closest('[data-c]');
    if (c) { const k = c.dataset.c, v = c.dataset.v; det[k] = det[k] === v ? '' : v; if (k === 's') det.sub = ''; pinta(); return; }
    const t = e.target.closest('[data-t]'); if (t) { tarea = tarea === t.dataset.t ? '' : t.dataset.t; pinta(); return; }
    if (e.target.closest('[data-pquitar]')) { punto = null; pinta(); return; }
    if (e.target.closest('[data-pusar]')) { const c = leerCoordenadas($('#pcoord', m.el).value); if (!c) { $('#aerr', m.el).textContent = 'No entendí las coordenadas. Ej: -31.41, -64.45 o un link de Google Maps.'; return; } punto = c; pinta(); return; }
    if (e.target.closest('[data-pmapa]')) { elegirPunto(punto, regs, p => { punto = p; pinta(); }); return; }
    if (e.target.closest('[data-addprop]')) {
      const n = limpiaNombre($('#nprop', m.el).value); if (!n) return;
      const l = [...new Set([...(ev.sectores || []), n])];
      try { await db.setSectoresEvento(ev.id, l); ev.sectores = l; det.propio = n; pinta(); } catch (er) { $('#aerr', m.el).textContent = errorMsg(er); }
      return;
    }
    const guardar = async datos => {
      try {
        await db.asignar(ev.id, ids, datos, st.user.nombre || 'Mesa');
        const quien = titulo || (nombres.length === 1 ? nombres[0] : `${nombres.length} efectivos`);
        db.addBitacora(ev.id, { tipo: 'asignacion', texto: datos.sector || datos.tarea || datos.punto ? `${quien} → ${[datos.sector, datos.tarea, datos.punto ? 'punto ' + fmtCoord(datos.punto) : ''].filter(Boolean).join(' · ')}` : `${quien}: se quitó la asignación`, por: st.user.nombre || 'Mesa' }).catch(() => {});
        toast(datos.sector || datos.tarea || datos.punto ? `Asignado: ${esc(datos.sector || datos.tarea || 'punto en el mapa')}` : 'Asignación quitada', datos.sector || datos.tarea || datos.punto ? 'ok' : 'info'); m.close(); alTerminar && alTerminar(); }
      catch (er) { $('#aerr', m.el).textContent = errorMsg(er); }
    };
    if (e.target.closest('[data-quitar2]')) return guardar({});
    if (e.target.closest('[data-ok]')) {
      tarea = limpiaNombre(tarea);
      const sector = etiquetaSector(det);
      if (!sector && !tarea && !punto) return $('#aerr', m.el).textContent = 'Elegí un sector, una tarea o un punto en el mapa.';
      const d = Object.fromEntries(Object.entries(det).filter(([, v]) => v));
      return guardar({ sector, tarea, det: d, punto: punto || null });
    }
  };
}

/* ---------- BITÁCORA: entradas automáticas + anotadas ---------- */
// Devuelve una lista ordenada por hora: {hora, tipo, color, html, texto, por, id?}
const COLOR_BITA = { equipo: '#2dd4bf', salida: '#a78bfa', mapa: '#38bdf8', evento: '#e3241b', llegada: '#22c55e', reporte: '#f59e0b', respuesta: '#60a5fa', asignacion: '#a78bfa', movil: '#38bdf8', nota: '#f4f4f5', estado: '#e3241b' };
function itemsBitacora(ev, regs, reps, bita) {
  if (!ev) return [];
  const it = [];
  const add = (hora, tipo, texto, por, id) => hora && it.push({ hora, tipo, color: COLOR_BITA[tipo] || '#888', texto, html: esc(texto), por, id });
  add(ev.inicio, 'evento', `${ev.categoria === 'capacitacion' ? 'Capacitación abierta' : 'Evento abierto'}: ${ev.nombre}${ev.apoyoUid ? ` · abierto por ${ev.apoyoCargo || ''} Base ${ev.apoyoBaseNombre || ''} · ${ev.apoyoNombre || ''}, en apoyo a Base ${ev.baseNombre}` : ''}`, ev.creadoPor);
  // Llegadas agrupadas por quien registró y minuto
  const grupos = {};
  regs.forEach(r => { if (!r.hora) return; const k = (r.porId || r.id) + '|' + Math.floor(r.hora.getTime() / 60000); (grupos[k] = grupos[k] || []).push(r); });
  Object.values(grupos).forEach(g => {
    const l = g.find(x => x.id === x.porId) || g[0];
    const mov = g.find(x => x.movilNombre)?.movilNombre;
    add(g[0].hora, 'llegada', `Llegó ${l.nombre}${g.length > 1 ? ` + ${g.length - 1} compañero${g.length > 2 ? 's' : ''}` : ''} (Base ${baseNombre(l.baseId)})${mov ? ' en ' + mov : ''}`, l.porId && l.porId.startsWith('mesa:') ? l.porNombre : '');
  });
  reps.forEach(r => {
    add(r.hora, 'reporte', `${tipoRep(r.tipo).t}${triageDe(r.triage) ? ' · ' + triageDe(r.triage).t : ''}${r.pacientes ? ` · ${r.pacientes} pac.` : ''} — ${r.autorNombre}: ${r.texto}`);
    if (r.respuesta && r.respHora) add(r.respHora, 'respuesta', `Respuesta a ${r.autorNombre}: ${r.respuesta}`, r.respPor);
  });
  bita.forEach(b => add(b.hora, b.tipo || 'nota', b.texto, b.por, b.tipo === 'nota' ? b.id : null));
  if (ev.cierre && !bita.some(b => b.tipo === 'estado' && /cerrad/i.test(b.texto))) add(ev.cierre, 'estado', ev.categoria === 'capacitacion' ? 'Capacitación cerrada' : 'Evento cerrado');
  return it.sort((a, b) => a.hora - b.hora);
}

/* ---------- editar datos de una capacitación ---------- */
function modalEditarCapacitacion(ev) {
  const m = modal(`<h2>Datos de la capacitación</h2>
    <label class="field"><span class="label">Tema</span><input class="input" id="etema" maxlength="90" value="${esc(ev.nombre)}"></label>
    <label class="field"><span class="label">Instructor/a</span><input class="input" id="einst" maxlength="80" value="${esc(ev.instructor || '')}"></label>
    <div class="row" style="gap:12px;align-items:flex-start"><label class="field grow"><span class="label">Lugar</span><input class="input" id="elug" maxlength="80" value="${esc(ev.lugar || '')}"></label>
      <label class="field" style="width:130px"><span class="label">Duración (h)</span><input class="input" id="ehoras" type="number" min="0.5" max="200" step="0.5" value="${ev.horas || ''}"></label></div>
    <div id="eerr" class="small mt12" style="color:#f87171"></div>
    <button class="btn red block mt16" id="eok">Guardar</button>`);
  $('#eok', m.el).onclick = async () => {
    const nombre = limpiaNombre($('#etema', m.el).value), instructor = limpiaNombre($('#einst', m.el).value);
    if (!nombre || !instructor) return $('#eerr', m.el).textContent = 'Completá el tema y el instructor.';
    try { await db.editarEvento(ev.id, { nombre, instructor, lugar: limpiaNombre($('#elug', m.el).value), horas: Number($('#ehoras', m.el).value) || null }); m.close(); toast('Datos guardados'); }
    catch (er) { $('#eerr', m.el).textContent = errorMsg(er); }
  };
}

/* ---------- elegir un punto de trabajo en el mapa ---------- */
async function elegirPunto(actual, regs, alElegir) {
  const m = modal(`<h2>Marcar punto de trabajo</h2><div class="small muted mt8">Tocá el mapa donde tienen que ir. Los puntos de colores son los reportes con GPS.</div>
    <div id="pmap" style="height:min(60vh,460px);border-radius:14px;overflow:hidden;margin-top:14px;background:#0f0f12"></div>
    <label class="field"><span class="label">Nombre del punto <span class="muted2">(opcional)</span></span><input class="input" id="pnom" maxlength="40" placeholder="Ej: Puente viejo, curva del río" value="${esc(actual?.nombre || '')}"></label>
    <div class="row mt12" style="gap:10px"><span class="small muted grow" id="pinfo">${actual ? esc(fmtCoord(actual)) : 'Todavía no marcaste el punto.'}</span><button class="btn red" id="pok" ${actual ? '' : 'disabled'}>Usar este punto</button></div>`, { wide: true });
  if (!document.querySelector('link[data-leaflet]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/leaflet.css'; l.dataset.leaflet = '1'; document.head.appendChild(l); }
  const L = await import('./vendor/leaflet.esm.js');
  const mapa = L.map($('#pmap', m.el)).setView(actual ? [actual.lat, actual.lng] : [-31.4, -64.5], actual ? 15 : 9);
  const calle = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imágenes © Esri' });
  L.control.layers({ 'Calles': calle, 'Satélite': sat }, null, { position: 'topright', collapsed: false }).addTo(mapa);
  const repsGeo = (vistaRepsCache || []).filter(r => r.geo && isFinite(r.geo.lat));
  repsGeo.forEach(r => L.circleMarker([r.geo.lat, r.geo.lng], { radius: 6, color: tipoRep(r.tipo).c, weight: 2, fillOpacity: .6 }).bindTooltip(`${tipoRep(r.tipo).t} · ${r.autorNombre}`).addTo(mapa));
  if (!actual && repsGeo.length) mapa.fitBounds(L.latLngBounds(repsGeo.map(r => [r.geo.lat, r.geo.lng])).pad(0.4), { maxZoom: 15 });
  const icon = L.divIcon({ className: '', html: '<div style="font-size:30px;line-height:30px;transform:translate(-2px,-26px)">📍</div>', iconSize: [30, 30], iconAnchor: [14, 4] });
  let p = actual ? { lat: actual.lat, lng: actual.lng } : null; let mk = p ? L.marker([p.lat, p.lng], { icon }).addTo(mapa) : null;
  mapa.on('click', e => { p = { lat: Math.round(e.latlng.lat * 1e6) / 1e6, lng: Math.round(e.latlng.lng * 1e6) / 1e6 }; if (mk) mk.setLatLng(e.latlng); else mk = L.marker(e.latlng, { icon }).addTo(mapa); $('#pinfo', m.el).textContent = fmtCoord(p); $('#pok', m.el).disabled = false; });
  setTimeout(() => mapa.invalidateSize(), 200);
  $('#pok', m.el).onclick = () => { if (!p) return; const nombre = limpiaNombre($('#pnom', m.el).value); m.close(); alElegir(nombre ? { ...p, nombre } : p); };
}
let vistaRepsCache = [];

/* ---------- MAPA (Leaflet + OpenStreetMap, sin cuentas ni claves) ---------- */
// Capas oficiales de IDECOR (Gobierno de Córdoba) por WMS
const IDECOR_WMS = 'https://idecor-ws.mapascordoba.gob.ar/geoserver/ows';
const IDECOR_CAPAS = [
  { k: 'riesgo', n: 'idecor:riesgo_total', t: 'Riesgo local de incendio', d: 'Riesgo alto, medio y bajo en las localidades relevadas' },
  { k: 'zonas', n: 'idecor:zonas_riesgo_cuarteles', t: 'Zonificación de riesgo de incendio', d: 'Por zona de cuartel de bomberos, en toda la provincia' },
  { k: 'amenaza', n: 'idecor:riesgo_amenaza_total', t: 'Amenaza de incendio', d: 'Componente de amenaza del mapa de riesgo local' },
  { k: 'quemado', t: 'Áreas quemadas', d: 'Superficie afectada por incendios, por año (IDECOR publica desde 2021)' },
];
// Áreas quemadas por año: un año por vez (colores de IDECOR) o varios juntos (un color por año)
const QUEMADO_ANIOS = [2026, 2025, 2024, 2023, 2022, 2021];
const QUEMADO_COL = { 2026: ['#ef4444', -46], 2025: ['#f97316', -24], 2024: ['#eab308', 10], 2023: ['#22c55e', 92], 2022: ['#38bdf8', 166], 2021: ['#a855f7', -142] };   // color y giro de tono calibrado
const capaQuemado = a => `idecor:area_quemada_${a}`;
// Recolorea la imagen de IDECOR: pasa a gris, tiñe y gira el tono al color del año
const filtroAnio = a => `grayscale(1) brightness(.8) sepia(1) saturate(7) hue-rotate(${QUEMADO_COL[a][1]}deg)`;
const quemadoCfg = cfg => { const q = cfg.q || {}; return { modo: q.modo === 'varios' ? 'varios' : 'uno', anio: QUEMADO_ANIOS.includes(q.anio) ? q.anio : QUEMADO_ANIOS[0], anios: (q.anios || []).filter(a => QUEMADO_ANIOS.includes(a)) }; };
const aniosQuemado = cfg => { if (!cfg.on.includes('quemado')) return []; const q = quemadoCfg(cfg); return q.modo === 'varios' ? q.anios : [q.anio]; };
const leyendaIdecor = n => `${IDECOR_WMS}?service=WMS&version=1.1.1&request=GetLegendGraphic&format=image/png&transparent=false&width=18&height=18&layer=${encodeURIComponent(n)}&LEGEND_OPTIONS=fontColor:0x111111;fontAntiAliasing:true;bgColor:0xFFFFFF;fontSize:13;fontStyle:bold;dpi:110`;
const tarjetaLeyenda = (titulo, cuerpo) => `<div style="background:#fff;color:#111;border:1px solid #d4d4d8;border-radius:10px;padding:8px 10px;max-width:100%"><div style="font-size:12px;font-weight:800;color:#111;margin-bottom:4px">${titulo}</div>${cuerpo}</div>`;

async function crearMapa(el, leyenda, vacio, accion) {
  if (!document.querySelector('link[data-leaflet]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/leaflet.css'; l.dataset.leaflet = '1'; document.head.appendChild(l); }
  const L = await import('./vendor/leaflet.esm.js');
  const m = L.map(el, { zoomControl: true }).setView([-31.4, -64.5], 9);
  const calle = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imágenes © Esri' });
  L.control.layers({ 'Calles': calle, 'Satélite': sat }, null, { position: 'topright', collapsed: false }).addTo(m);
  const capa = L.layerGroup().addTo(m);
  let marcas = {}, abierto = null, ajustado = false, ultimos = [];
  m.on('popupopen', e => { abierto = e.popup._source?._rid || null; e.popup.getElement().onclick = ev => accion(ev); });
  m.on('popupclose', () => { abierto = null; });
  const colorDe = r => (r.tipo === 'atencion' && triageDe(r.triage)) ? triageDe(r.triage).c : tipoRep(r.tipo).c;
  const EST = { nuevo: ['NUEVO', '#ff3b30'], visto: ['VISTO', '#60a5fa'], resuelto: ['RESUELTO', '#22c55e'] };
  const popup = r => {
    const t = tipoRep(r.tipo), tr = triageDe(r.triage), [et, ec] = EST[r.estado] || EST.nuevo;
    return `<div style="min-width:220px"><div class="row wrap" style="gap:6px"><span class="tag" style="background:${t.c}">${esc(t.t.toUpperCase())}</span>${tr && r.tipo === 'atencion' ? `<span class="tag" style="background:${tr.c}">${tr.t.toUpperCase()}${r.pacientes ? ' · ' + r.pacientes : ''}</span>` : ''}<span class="tag" style="background:transparent;border:1px solid ${ec};color:${ec}">${et}</span></div>
      <div class="mt8"><b>${esc(r.autorNombre)}</b> <span class="muted xs">${hora(r.hora)} · Base ${esc(baseNombre(r.autorBaseId))}</span></div>
      <div class="mt8" style="white-space:pre-wrap">${esc(r.texto)}</div>${r.lugar ? `<div class="xs muted mt8">${esc(r.lugar)}</div>` : ''}
      ${r.respuesta ? `<div class="xs mt8" style="color:#86efac">↳ ${esc(r.respuesta)}</div>` : ''}
      <div class="row wrap mt12" style="gap:6px">${r.estado === 'nuevo' ? `<button class="btn ghost sm" data-rv="${r.id}">Visto</button>` : ''}<button class="btn ghost sm" data-rr="${r.id}">Responder</button>${r.estado !== 'resuelto' ? `<button class="btn ghost sm" data-rs="${r.id}">Resuelto</button>` : ''}
      <a class="btn ghost sm" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${r.geo.lat},${r.geo.lng}">Cómo llegar</a></div></div>`;
  };
  leyenda.innerHTML = TIPOS_REPORTE.filter(t => t.id !== 'atencion').map(t => `<span class="row" style="gap:6px"><span class="mk-dot" style="background:${t.c}"></span>${esc(t.t)}</span>`).join('')
    + TRIAGE.map(t => `<span class="row" style="gap:6px"><span class="mk-dot" style="background:${t.c}"></span>Atención ${esc(t.t.toLowerCase())}</span>`).join('')
    + `<button class="btn ghost sm right" data-centrar>${ic.pin(14)} Ver todos</button>`;
  leyenda.onclick = e => { if (e.target.closest('[data-centrar]')) ajustar(true); };
  function ajustar(forzar) {
    const con = ultimos.filter(r => r.geo); if (!con.length || (ajustado && !forzar)) return;
    m.fitBounds(L.latLngBounds(con.map(r => [r.geo.lat, r.geo.lng])).pad(0.3), { maxZoom: 16 }); ajustado = true;
  }
  function pintar(reps = ultimos) {
    const reabrir = abierto; ultimos = reps; capa.clearLayers(); marcas = {};
    const con = reps.filter(r => r.geo && isFinite(r.geo.lat) && isFinite(r.geo.lng));
    vacio.classList.toggle('hide', con.length > 0);
    vacio.innerHTML = 'Todavía no hay reportes con ubicación GPS.<br><span class="muted">Aparecen acá apenas un efectivo envía uno.</span>';
    for (const r of con.slice().sort((a, b) => a.hora - b.hora)) {
      const c = colorDe(r); const urg = r.estado === 'nuevo' && (r.tipo === 'urgente' || r.triage === 'rojo');
      if (r.geo.acc && r.geo.acc < 1500) capa.addLayer(L.circle([r.geo.lat, r.geo.lng], { radius: r.geo.acc, color: c, weight: 1, opacity: .5, fillOpacity: .07, interactive: false }));
      const icon = L.divIcon({ className: '', html: `<div class="mk ${urg ? 'pulse' : ''} ${r.estado === 'resuelto' ? 'ok' : ''}" style="--c:${c}"></div>`, iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -12] });
      const mk = L.marker([r.geo.lat, r.geo.lng], { icon, zIndexOffset: urg ? 1000 : r.estado === 'resuelto' ? -100 : 0, title: `${tipoRep(r.tipo).t} · ${r.autorNombre}` }).bindPopup(popup(r), { maxWidth: 320 });
      mk._rid = r.id; capa.addLayer(mk); marcas[r.id] = mk;
    }
    ajustar(false);
    if (reabrir && marcas[reabrir]) marcas[reabrir].openPopup();
  }
  function enfocar(id) { const mk = marcas[id]; if (!mk) return; m.setView(mk.getLatLng(), Math.max(m.getZoom(), 16)); mk.openPopup(); }
  // Capas cargadas por la Mesa (KML/GPX, zonas, ubicaciones de WhatsApp)
  const capaC = L.layerGroup().addTo(m); let capasPts = [];
  function capas(lista = [], ocultas = new Set(), ajustarVista = false) {
    capasPts = dibujarCapas(L, capaC, lista, ocultas);
    if (capasPts.length) vacio.classList.add('hide');
    if (ajustarVista && capasPts.length && !ultimos.some(r => r.geo)) m.fitBounds(L.latLngBounds(capasPts).pad(0.2), { maxZoom: 16 });
  }
  function enfocarCapa(cp) { const pts = []; featsDe(cp).forEach(f => pts.push(...f.c)); if (pts.length === 1) m.setView(pts[0], 16); else if (pts.length) m.fitBounds(L.latLngBounds(pts).pad(0.2), { maxZoom: 17 }); }
  // Puntos de trabajo asignados por la Mesa
  const capaP = L.layerGroup().addTo(m);
  function puntos(asig = {}, regs = []) {
    capaP.clearLayers(); const g = {};
    Object.entries(asig).forEach(([pid, a]) => { if (!a.punto || !isFinite(a.punto.lat)) return; const k = a.punto.lat + ',' + a.punto.lng; const x = g[k] = g[k] || { p: a.punto, nombres: [], sector: a.sector || a.tarea || '' }; const r = regs.find(z => z.id === pid); if (r) x.nombres.push(r.nombre); });
    Object.values(g).forEach(x => {
      const icon = L.divIcon({ className: '', html: '<div style="font-size:28px;line-height:28px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.6))">📍</div>', iconSize: [28, 28], iconAnchor: [14, 26] });
      L.marker([x.p.lat, x.p.lng], { icon, zIndexOffset: 500 }).bindPopup(`<b>${esc(x.p.nombre || 'Punto de trabajo')}</b>${x.sector ? `<div class="small">${esc(x.sector)}</div>` : ''}<div class="xs muted mt8">${x.nombres.length} efectivo${x.nombres.length === 1 ? '' : 's'}: ${x.nombres.slice(0, 8).map(esc).join(', ')}${x.nombres.length > 8 ? '…' : ''}</div><a class="btn ghost sm mt8" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${x.p.lat},${x.p.lng}">Ver en Google Maps</a>`).addTo(capaP);
    });
    if (Object.keys(g).length) vacio.classList.add('hide');
  }
  setTimeout(() => m.invalidateSize(), 50);
  // IDECOR: prende o apaga capas WMS y ajusta la transparencia
  const wms = {};
  function idecor(cfg) {
    const capa = (k, n, on, filtro) => {
      if (on && !wms[k]) wms[k] = L.tileLayer.wms(IDECOR_WMS, { layers: n, format: 'image/png', transparent: true, version: '1.1.1', opacity: cfg.op, maxZoom: 19, attribution: 'IDECOR · Gobierno de Córdoba', zIndex: 5 });
      if (!wms[k]) return;
      wms[k].setOpacity(cfg.op);
      on ? (!m.hasLayer(wms[k]) && wms[k].addTo(m)) : (m.hasLayer(wms[k]) && m.removeLayer(wms[k]));
      const ct = wms[k].getContainer?.(); if (ct) ct.style.filter = on && filtro ? filtro : '';
    };
    IDECOR_CAPAS.filter(c => c.n).forEach(c => capa(c.k, c.n, cfg.on.includes(c.k)));
    const anios = aniosQuemado(cfg), varios = quemadoCfg(cfg).modo === 'varios';
    QUEMADO_ANIOS.forEach(a => capa('q' + a, capaQuemado(a), anios.includes(a), varios ? filtroAnio(a) : ''));
  }
  return { L, m, pintar, enfocar, puntos, capas, enfocarCapa, idecor };
}

/* ---------- QR ---------- */
function modalQR(ev) {
  const link = linkRegistro(ev.id);
  const texto = `🚨 CONVOCATORIA ETAC – ${ev.tipo.toUpperCase()}\n${ev.nombre}\nAl llegar al puesto de comando registrate acá:\n${link}`;
  const m = modal(`<div style="text-align:center"><span class="live"><i></i>EVENTO ABIERTO · ${esc(ev.id)}</span>
    <h2 style="padding:0;margin-top:14px">${esc(ev.nombre)}</h2>
    <div class="qrbox mt20" style="width:300px;max-width:100%" id="qrbig"><div class="spinner"></div></div>
    <div class="small mt16" style="background:#0f0f12;border:1px solid var(--b);border-radius:10px;padding:10px;word-break:break-all">${esc(link)}</div>
    <div class="row wrap mt16" style="justify-content:center">
      <a class="btn green" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(texto)}">${ic.share()} Compartir por WhatsApp</a>
      <button class="btn ghost" data-q="copiar">${ic.copy()} Copiar link</button>
      <button class="btn ghost" data-q="png">${ic.dl()} Descargar QR</button>
      <button class="btn ghost" data-q="full">${ic.full()} Pantalla completa</button>
    </div></div>`);
  dibujarQR($('#qrbig', m.el), link, 600).catch(() => { $('#qrbig', m.el).innerHTML = '<div style="color:#000;padding:20px">No se pudo generar el QR (sin conexión). Compartí el link.</div>'; });
  m.el.onclick = async e => {
    const q = e.target.closest('[data-q]')?.dataset.q; if (!q) return;
    if (q === 'copiar') { try { await navigator.clipboard.writeText(link); toast('Link copiado'); } catch { prompt('Copiá el link:', link); } }
    if (q === 'png') descargarCartelQR(ev, $('#qrbig canvas', m.el));
    if (q === 'full') qrPantallaCompleta(ev, link);
  };
}
function qrPantallaCompleta(ev, link) {
  const d = document.createElement('div'); d.className = 'qrfull';
  d.innerHTML = `<img src="assets/etac.png" style="height:56px"><div><div class="bb" style="font-size:clamp(22px,3.5vw,40px)">Escaneá para registrarte</div><div class="muted" style="font-size:clamp(15px,2vw,22px);margin-top:6px">${esc(ev.tipo)} · ${esc(ev.nombre)}</div></div>
    <div class="qrbox" id="qrf"></div><div class="muted small">${esc(link)}</div><button class="btn ghost" id="qrx">${ic.x()} Cerrar</button>`;
  document.body.appendChild(d);
  dibujarQR($('#qrf', d), link, 900);
  d.requestFullscreen?.().catch(() => {});
  const cerrar = () => { document.fullscreenElement && document.exitFullscreen?.(); d.remove(); };
  $('#qrx', d).onclick = cerrar;
}
function descargarCartelQR(ev, qrCanvas) {
  if (!qrCanvas) return toast('El QR todavía no está listo', 'err');
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const x = c.getContext('2d');
  x.fillStyle = '#0a0a0b'; x.fillRect(0, 0, 1080, 1350);
  x.fillStyle = '#E3241B'; x.fillRect(0, 0, 1080, 14);
  const logo = new Image(); logo.src = 'assets/etac.png';
  const jmm = new Image(); jmm.src = 'assets/jmm.png';
  Promise.all([logo.decode(), jmm.decode()]).catch(() => {}).finally(() => {
    try { const h = 110, w = logo.width * h / logo.height; x.drawImage(logo, (1080 - w) / 2, 70, w, h); } catch {}
    x.textAlign = 'center'; x.fillStyle = '#ff6b62'; x.font = '800 34px Inter, Arial';
    x.fillText(ev.tipo.toUpperCase(), 540, 260);
    x.fillStyle = '#fff'; x.font = '800 46px Inter, Arial';
    const words = ev.nombre.split(' '); let line = '', y = 320;
    for (const w of words) { if (x.measureText(line + w).width > 960) { x.fillText(line.trim(), 540, y); line = ''; y += 56; } line += w + ' '; }
    x.fillText(line.trim(), 540, y);
    x.fillStyle = '#fff'; x.beginPath(); x.roundRect(200, y + 50, 680, 680, 30); x.fill();
    x.drawImage(qrCanvas, 240, y + 90, 600, 600);
    x.fillStyle = '#fff'; x.font = '800 44px Inter, Arial'; x.fillText('Escaneá para registrarte', 540, y + 810);
    x.fillStyle = '#8b93a7'; x.font = '24px Inter, Arial'; x.fillText('Desarrollado por JMM Gestiones y Tecnologías', 540, 1310);
    try { const h = 34, w = jmm.width * h / jmm.height; x.drawImage(jmm, 540 - w / 2, 1240, w, h); } catch {}
    const a = document.createElement('a'); a.download = `QR_ETAC_${ev.id}.png`; a.href = c.toDataURL('image/png'); a.click();
  });
}

/* ---------- registro manual desde la Mesa ---------- */
function modalRegistroManual(ev, getRegs, op = {}) {
  const m = modal(`<h2>Registrar efectivo</h2><div class="muted small mt8">Para quien no tiene celular o señal. Queda registrado por la Mesa de Comando.</div>
    <div class="search mt16">${ic.search()}<input class="input" id="mq" placeholder="Apellido o DNI" autocomplete="off"></div><div id="mres" class="mt12"></div>`);
  const pintar = async () => {
    const qv = $('#mq', m.el).value; const d = soloDigitos(qv);
    let r = [];
    if (d.length >= 7 && d.length === qv.replace(/[\s.]/g, '').length) { const id = await personaId(d); if (st.pmap[id]) r = [st.pmap[id]]; }
    else if (qv.trim().length >= 2) r = st.padron.filter(p => p.activo !== false && coincide(p.nombreBusq, qv)).slice(0, 10);
    const regs = Object.fromEntries(getRegs().map(x => [x.id, x]));
    $('#mres', m.el).innerHTML = r.length ? `<div class="card list" style="overflow:hidden">${r.map(p => `<div class="item">${avatar(p.nombre, col(p.baseId))}<div class="grow"><div class="b">${esc(p.nombre)}</div><div class="xs muted">Base ${esc(baseNombre(p.baseId))} · DNI ${esc(fmtDni(st.dni[p.id] || '') || '***' + p.dniFin)}</div></div>
      ${regs[p.id] ? (op.reingreso && ev.categoria !== 'capacitacion' && ev.categoria !== 'despliegue' && ev.estado === 'abierto' ? `<button class="btn sm" data-rein="${p.id}" style="background:#6d28d9;border-color:#6d28d9">Nuevo ingreso</button>` : `<span class="xs" style="color:#4ade80">Registrado ${hora(regs[p.id].hora)}</span>`) : `<button class="btn green sm" data-reg="${p.id}">Registrar</button>`}</div>`).join('')}</div>` : (qv.trim() ? '<div class="muted small">Sin coincidencias en el padrón.</div>' : '');
  };
  $('#mq', m.el).oninput = pintar; setTimeout(() => $('#mq', m.el).focus(), 50);
  m.el.onclick = async e => {
    const ri = e.target.closest('[data-rein]'); if (ri) { op.reingreso(ri.dataset.rein, () => setTimeout(pintar, 300)); return; }
    const b = e.target.closest('[data-reg]'); if (!b) return;
    const p = st.pmap[b.dataset.reg]; b.disabled = true; b.textContent = '…';
    const [r] = await db.registrar(ev.id, [{ id: p.id, nombre: p.nombre, baseId: p.baseId, baseNombre: baseNombre(p.baseId) }], { id: 'mesa:' + st.user.uid, nombre: (st.user.nombre || 'Jefe') + ' (Mesa)' });
    toast(r.ok ? `${esc(p.nombre)} registrado` : r.duplicado ? 'Ya estaba registrado' : 'No se pudo registrar', r.ok ? 'ok' : 'err');
    setTimeout(pintar, 300);
  };
}

/* ---------- exportar / imprimir ---------- */
function filasEvento(regs, asig = {}) {
  return regs.slice().sort((a, b) => a.hora - b.hora).map((r, i) => [i + 1, fecha(r.hora), hora(r.hora), r.nombre, st.dni[r.id] || '', origen(r), st.pmap[r.id]?.guardia || '', st.pmap[r.id]?.cargo || '', r.movilNombre || '', r.chofer ? 'Sí' : '', asig[r.id]?.sector || '', asig[r.id]?.tarea || '', r.porId === r.id ? 'Él/ella mismo/a' : (r.porNombre || '')]);
}
const CAB_EV = ['N°', 'Fecha', 'Hora', 'Apellido y nombre', 'DNI', 'Base / institución', 'Guardia', 'Cargo', 'Móvil', 'Chofer', 'Sector', 'Tarea', 'Registrado por'];
function filasReportes(reps) {
  return reps.slice().sort((a, b) => a.hora - b.hora).map(r => [fecha(r.hora), hora(r.hora), tipoRep(r.tipo).t, triageDe(r.triage)?.t || '', r.pacientes ?? '', r.autorNombre, baseNombre(r.autorBaseId), r.texto, r.lugar || '', r.geo ? `${r.geo.lat},${r.geo.lng}` : '', r.estado, r.respuesta || '', r.respPor || '']);
}
async function exportarEvento(ev, regs, reps = [], asig = {}, extra = {}) {
  const des = ev.categoria === 'despliegue';
  const datos = filasEvento(regs, asig);
  const nombreArch = `ETAC_${ev.tipo}_${ev.id}${ev.parcial ? '_parcial_desde_' + hora(ev.inicio).replace(':', 'h') : ''}_${fecha(ev.inicio).replace(/\//g, '-')}`.replace(/\s+/g, '_');
  try {
    await cargarScript(LIB_XLSX);
    const X = window.XLSX;
    const aoa = [[`ETAC · ${ev.tipo} · ${ev.nombre}`], [`Base que convoca: ${ev.baseNombre} · Inicio: ${fechaHora(ev.inicio)}${ev.cierre ? ' · Cierre: ' + fechaHora(ev.cierre) : ''}`], [`Total de efectivos: ${regs.length}`], [], CAB_EV, ...datos];
    const ws = X.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 5 }, { wch: 11 }, { wch: 7 }, { wch: 34 }, { wch: 12 }, { wch: 20 }, { wch: 8 }, { wch: 18 }, { wch: 12 }, { wch: 7 }, { wch: 26 }, { wch: 20 }, { wch: 28 }];
    const cnt = {}; regs.forEach(r => { const b = baseNombre(r.baseId); cnt[b] = (cnt[b] || 0) + 1; });
    const ws2 = X.utils.aoa_to_sheet([['Base', 'Efectivos'], ...Object.entries(cnt).sort((a, b) => b[1] - a[1]), ['TOTAL', regs.length]]);
    const ws3 = X.utils.aoa_to_sheet([['Fecha', 'Hora', 'Tipo', 'Triage', 'Pacientes', 'Efectivo', 'Base', 'Detalle', 'Lugar', 'GPS', 'Estado', 'Respuesta', 'Respondió'], ...filasReportes(reps)]);
    ws3['!cols'] = [{ wch: 11 }, { wch: 7 }, { wch: 20 }, { wch: 9 }, { wch: 9 }, { wch: 28 }, { wch: 16 }, { wch: 60 }, { wch: 26 }, { wch: 22 }, { wch: 10 }, { wch: 40 }, { wch: 20 }];
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Registros'); X.utils.book_append_sheet(wb, ws2, 'Por base');
    if (ev.categoria !== 'capacitacion') {
      X.utils.book_append_sheet(wb, ws3, 'Reportes');
      const dm = {}; regs.forEach(r => { if (!r.movilId) return; const d = dm[r.movilId] = dm[r.movilId] || { n: r.movilNombre, ch: '', dot: [] }; d.dot.push(r.nombre); if (r.chofer) d.ch = r.nombre; });
      const ws4 = X.utils.aoa_to_sheet([['Móvil', 'Tipo', 'Estado en el operativo', 'Chofer', 'Dotación', 'Integrantes'], ...Object.entries(dm).map(([id, d]) => [d.n, st.mmap[id]?.tipo || '', ({ operativo: 'Operativo', fuera_servicio: 'Fuera de servicio', en_base: 'Volvió a base' })[extra.movEst?.[id]?.estado || 'operativo'], d.ch, d.dot.length, d.dot.join(', ')])]);
      ws4['!cols'] = [{ wch: 14 }, { wch: 8 }, { wch: 20 }, { wch: 28 }, { wch: 9 }, { wch: 90 }];
      X.utils.book_append_sheet(wb, ws4, 'Móviles');
    }
    if (!des && ev.categoria !== 'capacitacion' && conSalidas(extra.est)) {
      const finT = (ev.cierre || new Date()).getTime(); const ft = [];
      regs.slice().sort((x, y) => x.nombre.localeCompare(y.nombre)).forEach(r => { const t = turnosDe(r, extra.est); t.forEach((x, i) => ft.push([i ? '' : r.nombre, i ? '' : (st.dni[r.id] || ''), i ? '' : baseNombre(r.baseId), i + 1, fechaHora(new Date(x.desde)), x.hasta ? fechaHora(new Date(x.hasta)) : 'Sin salida (hasta el cierre)', Math.round((((x.hasta || finT) - x.desde) / 3600000) * 10) / 10, i ? '' : Math.round(horasDe(r, extra.est, finT) * 10) / 10])); });
      const wst = X.utils.aoa_to_sheet([['Apellido y nombre', 'DNI', 'Base', 'Turno', 'Ingreso', 'Salida', 'Horas del turno', 'Total horas'], ...ft]);
      wst['!cols'] = [{ wch: 34 }, { wch: 12 }, { wch: 18 }, { wch: 7 }, { wch: 17 }, { wch: 26 }, { wch: 14 }, { wch: 11 }];
      X.utils.book_append_sheet(wb, wst, 'Turnos');
    }
    if ((extra.equipo || []).length) {
      const filasQ = extra.equipo.slice().sort((a, b) => a.efNombre.localeCompare(b.efNombre) || a.hora - b.hora).map(x => [x.efNombre, baseNombre(x.baseId), x.tipo, x.detalle || '', x.estado === 'declarado' ? 'Declarado (sin validar)' : x.devuelto ? 'Devuelto' : 'Sin devolver', fechaHora(new Date(x.hora)), x.devuelto ? fechaHora(new Date(x.devuelto)) : '', x.por || x.validadoPor || 'El efectivo']);
      const wsq = X.utils.aoa_to_sheet([['Efectivo', 'Base', 'Equipo', 'Detalle', 'Estado', 'Entregado', 'Devuelto', 'Registró'], ...filasQ]);
      wsq['!cols'] = [{ wch: 32 }, { wch: 18 }, { wch: 22 }, { wch: 22 }, { wch: 22 }, { wch: 17 }, { wch: 17 }, { wch: 26 }];
      X.utils.book_append_sheet(wb, wsq, 'Equipamiento');
    }
    if (extra.capas?.length) {
      const filasC = extra.capas.map(cp => { const f = featsDe(cp); const p = f.find(x => x.t === 'punto'); return [tipoCapa(cp.tipo, cp.tipoTxt).t === 'Otro' && cp.tipoTxt ? cp.tipoTxt : tipoCapa(cp.tipo, cp.tipoTxt).t, cp.nombre, cp.efectivo?.nombre || cp.enviadoPor || '', cp.km || '', cp.desde ? fechaHora(new Date(cp.desde)) : '', cp.hasta ? fechaHora(new Date(cp.hasta)) : '', p ? `${p.c[0][0]}, ${p.c[0][1]}` : '', (cp.origen || '').toUpperCase()]; });
      const wsc = X.utils.aoa_to_sheet([['Tipo', 'Nombre', 'Efectivo / enviado por', 'Km', 'Desde', 'Hasta', 'Coordenadas', 'Origen'], ...filasC]);
      wsc['!cols'] = [{ wch: 24 }, { wch: 36 }, { wch: 28 }, { wch: 7 }, { wch: 16 }, { wch: 16 }, { wch: 24 }, { wch: 10 }];
      X.utils.book_append_sheet(wb, wsc, 'Mapa');
    }
    if (des) {
      const hasta = ev.cierre || new Date();
      const filas = regs.slice().sort((x, y) => relevoDe(x, ev) - relevoDe(y, ev) || x.nombre.localeCompare(y.nombre)).map(r => { const pe = periodosDe(r, extra.est || {}); return [r.nombre, st.dni[r.id] || '', baseNombre(r.baseId), relevoDe(r, ev), pe.map(x => fmtDia(x.salida)).join(' / '), pe.map(x => x.regreso ? fmtDia(x.regreso) : 'Sigue allá').join(' / '), diasDe(r, extra.est || {}, hasta)]; });
      const wsd = X.utils.aoa_to_sheet([[`Despliegue · ${ev.nombre} · A cargo: ${ev.responsable?.nombre || ''}`], [], ['Apellido y nombre', 'DNI', 'Base', 'Relevo', 'Salida de la base', 'Regreso', 'Días'], ...filas]);
      wsd['!cols'] = [{ wch: 34 }, { wch: 12 }, { wch: 20 }, { wch: 8 }, { wch: 18 }, { wch: 18 }, { wch: 7 }];
      X.utils.book_append_sheet(wb, wsd, 'Días por efectivo');
    }
    if (extra.bitacora?.length) { const ws5 = X.utils.aoa_to_sheet([['Fecha', 'Hora', 'Tipo', 'Detalle', 'Por'], ...extra.bitacora.map(b => [fecha(b.hora), hora(b.hora), b.tipo, b.texto, b.por || ''])]); ws5['!cols'] = [{ wch: 11 }, { wch: 7 }, { wch: 12 }, { wch: 90 }, { wch: 24 }]; X.utils.book_append_sheet(wb, ws5, 'Bitácora'); }
    X.writeFile(wb, nombreArch + '.xlsx');
  } catch {
    const csv = [CAB_EV, ...datos].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = nombreArch + '.csv'; a.click();
    toast('Sin conexión a la librería de Excel: se descargó en CSV', 'info');
  }
}
function imprimirEvento(ev, regs, reps = [], asig = {}) {
  const cnt = {}; regs.forEach(r => { const b = baseNombre(r.baseId); cnt[b] = (cnt[b] || 0) + 1; });
  const pac = reps.filter(r => r.tipo === 'atencion').reduce((s, r) => s + (r.pacientes || 0), 0);
  $('#print').innerHTML = `<div class="phead"><img src="assets/etac.png"><div><div style="font-size:18px;font-weight:800">${esc(ev.tipo)} · ${esc(ev.nombre)}</div>
    <div>Base que convoca: ${esc(ev.baseNombre)} · Inicio: ${fechaHora(ev.inicio)}${ev.cierre ? ' · Cierre: ' + fechaHora(ev.cierre) : ''} · Código ${esc(ev.id)}</div>
    <div><b>Total de efectivos: ${regs.length}</b> — ${Object.entries(cnt).map(([b, n]) => esc(b) + ': ' + n).join(' · ')}</div></div></div>
    <table><thead><tr>${CAB_EV.map(c => `<th>${c}</th>`).join('')}</tr></thead>
    <tbody>${filasEvento(regs, asig).map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    ${reps.length ? `<h3 style="margin:16px 0 6px">Reportes de campo (${reps.length}) · ${pac} pacientes atendidos</h3>
    <table><thead><tr><th>Hora</th><th>Tipo</th><th>Triage</th><th>Pac.</th><th>Efectivo</th><th>Detalle</th><th>Lugar</th><th>Estado / respuesta</th></tr></thead>
    <tbody>${filasReportes(reps).map(r => `<tr><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td><td>${esc(r[4])}</td><td>${esc(r[5])}</td><td>${esc(r[7])}</td><td>${esc(r[8])}</td><td>${esc(r[10])}${r[11] ? ' — ' + esc(r[11]) : ''}</td></tr>`).join('')}</tbody></table>` : ''}
    <div style="margin-top:14px;font-size:10px;color:#555">Impreso ${fechaHora(new Date())} · Desarrollado por JMM Gestiones y Tecnologías · Maldonado Jorge Matias</div>`;
  setTimeout(() => window.print(), 300);
}

/* =========================================================
   PADRÓN
   ========================================================= */
const CARGOS = ['OPERATIVO', 'ADMINISTRATIVO', 'JEFE DE GUARDIA', 'CHOFER', 'ENFERMERO/A', 'MÉDICO/A', 'RESCATISTA'];
const pestanasPadron = act => `<div class="chips" style="margin-bottom:14px"><a class="chip ${act === 'personal' ? 'on' : ''}" href="#/padron" style="padding:9px 16px;font-size:15px;text-decoration:none">${ic.users(16)} Personal</a><a class="chip ${act === 'moviles' ? 'on' : ''}" href="#/padron/moviles" style="padding:9px 16px;font-size:15px;text-decoration:none">🚒 Móviles</a></div>`;
function vistaPadron(root, param) {
  if (param === 'moviles') return vistaMoviles(root);
  let q = '', fb = esDirector() ? '' : (st.user.baseId || ''), fg = '';
  root.innerHTML = `${pestanasPadron('personal')}<div class="evhead"><div><h1>Padrón de personal</h1><div class="muted small" style="margin-top:4px">DNI · Apellido y nombre · Base · Guardia · Cargo</div></div>
    <div class="row wrap right">
      <button class="btn ghost sm" data-p="plantilla">${ic.dl()} Plantilla Excel</button>
      <button class="btn ghost sm" data-p="exportar">${ic.dl()} Exportar</button>
      <label class="btn ghost sm" style="cursor:pointer">${ic.up()} Importar Excel/CSV<input type="file" id="pfile" accept=".xlsx,.xls,.csv" hidden></label>
      <button class="btn red sm" data-p="nuevo">${ic.plus()} Agregar efectivo</button></div></div>
    <div class="card" style="overflow:hidden">
      <div class="row wrap" style="padding:14px 16px;border-bottom:1px solid var(--b);gap:12px">
        <div class="search" style="width:300px;max-width:100%">${ic.search()}<input class="input" id="pq" style="padding-top:10px;padding-bottom:10px;font-size:15px" placeholder="Buscar por nombre o DNI…" autocomplete="off"></div>
        <select class="input" id="pfb" style="width:auto;padding-top:10px;padding-bottom:10px;font-size:15px"></select>
        <select class="input" id="pfg" style="width:auto;padding-top:10px;padding-bottom:10px;font-size:15px"><option value="">Todas las guardias</option>${GUARDIAS.map(g => `<option value="${g}">Guardia ${g}</option>`).join('')}<option value="-">Sin guardia</option></select>
        <div id="pinfo" class="small muted right"></div></div>
      <div class="tablewrap" style="max-height:calc(100vh - 260px)"><table><thead><tr><th>Apellido y nombre</th><th>DNI</th><th>Base</th><th>Guardia</th><th class="col-m-hide">Cargo</th><th class="col-m-hide" title="Grupo y factor · alergias (sólo lo ve la Mesa)">GS y RH</th><th></th></tr></thead><tbody id="prows"></tbody></table></div>
    </div>`;
  $('#pq').oninput = e => { q = e.target.value; filas(); };
  $('#pfb').onchange = e => { fb = e.target.value; filas(); };
  $('#pfg').onchange = e => { fg = e.target.value; filas(); };
  $('#pfile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importar(f); };

  function selector() {
    const cnt = {}; st.padron.forEach(p => cnt[p.baseId] = (cnt[p.baseId] || 0) + 1);
    $('#pfb').innerHTML = `<option value="">Todas las bases (${st.padron.length})</option>` + st.bases.map(b => `<option value="${b.id}" ${fb === b.id ? 'selected' : ''}>${esc(b.nombre)} (${cnt[b.id] || 0})</option>`).join('');
  }
  function filas() {
    const d = soloDigitos(q); const porDni = d.length >= 3 && d.length === q.replace(/[\s.]/g, '').length;
    const lista = st.padron.filter(p => (!fb || p.baseId === fb) && (!fg || (fg === '-' ? !p.guardia : p.guardia === fg)) && (!q.trim() || (porDni ? (st.dni[p.id] || '').includes(d) : coincide(p.nombreBusq, q))));
    $('#pinfo').textContent = `${lista.length} efectivo${lista.length === 1 ? '' : 's'}`;
    if (!st.cargado.padron) { $('#prows').innerHTML = '<tr><td colspan="7"><div class="spinner"></div></td></tr>'; return; }
    $('#prows').innerHTML = lista.slice(0, 800).map(p => `<tr><td><button class="row" style="gap:10px;text-align:left" data-ficha="${p.id}" title="Ver ficha del efectivo">${avatar(p.nombre, col(p.baseId))}<span class="b" style="text-decoration:underline;text-decoration-color:#3f3f46;text-underline-offset:3px">${esc(p.nombre)}</span></button></td>
      <td style="color:#c4c4cc">${st.dni[p.id] ? fmtDni(st.dni[p.id]) : '***' + esc(p.dniFin)}</td>
      <td><span class="row" style="gap:7px"><span style="width:9px;height:9px;border-radius:50%;background:${col(p.baseId)}"></span>${esc(baseNombre(p.baseId))}</span></td>
      <td>${p.guardia ? `<span class="gchip">${esc(p.guardia)}</span>` : '<span class="muted">—</span>'}</td>
      <td class="col-m-hide muted small">${esc(p.cargo || '')}</td>
      <td class="col-m-hide small">${st.salud?.[p.id]?.gs ? `<b>${esc(st.salud[p.id].gs)}</b>${st.salud[p.id].alergias && !/^no$/i.test(st.salud[p.id].alergias) ? ` <span title="${esc(st.salud[p.id].alergias)}" style="color:#fca5a5">⚠ alergia</span>` : ''}` : '<span class="muted2">—</span>'}</td>
      <td style="text-align:right;white-space:nowrap">${puedeBase(p.baseId) ? `<button class="iconbtn" data-ed="${p.id}" title="Editar">${ic.edit()}</button><button class="iconbtn" data-bo="${p.id}" title="Eliminar">${ic.trash()}</button>` : ''}</td></tr>`).join('')
      || `<tr><td colspan="7" class="muted" style="padding:30px;text-align:center">${st.padron.length ? 'Sin coincidencias.' : 'El padrón está vacío. Cargá personal con “Agregar efectivo” o importá un Excel.'}</td></tr>`;
  }
  root.onclick = async e => {
    const a = e.target.closest('[data-p]')?.dataset.p;
    if (a === 'nuevo') modalPersona();
    if (a === 'plantilla') plantilla();
    if (a === 'exportar') exportarPadron();
    const fi = e.target.closest('[data-ficha]'); if (fi) { fichaEfectivo(ctx(), fi.dataset.ficha); return; }
    const ed = e.target.closest('[data-ed]'); if (ed) modalPersona(st.pmap[ed.dataset.ed]);
    const bo = e.target.closest('[data-bo]');
    if (bo) {
      const p = st.pmap[bo.dataset.bo];
      if (await confirmar(`¿Eliminar a ${esc(p.nombre)} del padrón?`, { ok: 'Eliminar', peligro: true })) {
        try { await db.deletePersona(p.id); if (st.salud?.[p.id] && puedeSalud(p.baseId)) { try { await db.deleteSalud(p.id); } catch {} } toast('Eliminado del padrón', 'info'); } catch (er) { toast(esc(errorMsg(er)), 'err'); }
      }
    }
  };
  selector(); filas();
  return { update() { selector(); filas(); } };
}

/* ---------- MÓVILES (padrón de vehículos por base) ---------- */
const TIPOS_MOVIL = ['Simple', 'Kit', 'Cisterna', 'Ambulancia', 'Camioneta', 'Otro'];
const EST_PADRON_MOVIL = { en_servicio: ['En servicio', '#22c55e'], fuera_servicio: ['Fuera de servicio', '#ef4444'] };
function vistaMoviles(root) {
  let fb = esDirector() ? '' : (st.user.baseId || '');
  root.innerHTML = `${pestanasPadron('moviles')}<div class="evhead"><div><h1>Móviles</h1><div class="muted small" style="margin-top:4px">Número de móvil · Tipo · Estado · Base. El efectivo elige su móvil al registrarse.</div></div>
    <div class="row wrap right">
      <button class="btn ghost sm" data-m="plantilla">${ic.dl()} Plantilla</button>
      <label class="btn ghost sm" style="cursor:pointer">${ic.up()} Importar Excel/CSV<input type="file" id="mfile" accept=".xlsx,.xls,.csv" hidden></label>
      <button class="btn red sm" data-m="nuevo">${ic.plus()} Agregar móvil</button></div></div>
    <div class="row wrap" style="gap:12px;margin-bottom:14px"><select class="input" id="mfb" style="width:auto;padding-top:10px;padding-bottom:10px;font-size:15px"></select><div id="minfo" class="small muted"></div></div>
    <div class="evgrid" id="mlist"></div>`;
  $('#mfb').onchange = e => { fb = e.target.value; pintar(); };
  $('#mfile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importarMovilesArchivo(f, fb || st.user.baseId); };
  function pintar() {
    const cnt = {}; st.moviles.forEach(m => cnt[m.baseId] = (cnt[m.baseId] || 0) + 1);
    $('#mfb').innerHTML = `${esDirector() ? `<option value="">Todas las bases (${st.moviles.length})</option>` : ''}` + st.bases.filter(b => esDirector() || b.id === st.user.baseId).map(b => `<option value="${b.id}" ${fb === b.id ? 'selected' : ''}>${esc(b.nombre)} (${cnt[b.id] || 0})</option>`).join('');
    const l = st.moviles.filter(m => !fb || m.baseId === fb);
    const ens = l.filter(m => m.estado !== 'fuera_servicio').length;
    $('#minfo').innerHTML = `<b style="color:#86efac">${ens} en servicio</b> · <span style="color:#fca5a5">${l.length - ens} fuera de servicio</span>`;
    $('#mlist').innerHTML = l.map(m => { const [et, ec] = EST_PADRON_MOVIL[m.estado] || EST_PADRON_MOVIL.en_servicio; const pu = puedeBase(m.baseId); return `<div class="card pad" style="${m.estado === 'fuera_servicio' ? 'opacity:.75' : ''}">
      <div class="row"><div class="bb" style="font-size:22px">${esc(m.nombre)}</div><span class="tag right" style="background:${m.tipo === 'Kit' ? '#b45309' : '#3f3f46'}">${esc((m.tipo || 'Sin tipo').toUpperCase())}</span></div>
      <div class="small muted mt8">Base ${esc(baseNombre(m.baseId))}${m.patente ? ' · Patente ' + esc(m.patente) : ''}${m.modelo ? ' · ' + esc(m.modelo) : ''}</div>
      <div class="row mt12" style="gap:8px">${pu ? `<button class="chip" data-mest="${m.id}" style="border-color:${ec};color:${ec}">● ${et}</button>` : `<span class="xs" style="color:${ec};font-weight:700">● ${et}</span>`}
        ${pu ? `<button class="iconbtn right" data-med="${m.id}" title="Editar">${ic.edit()}</button><button class="iconbtn" data-mbo="${m.id}" title="Eliminar">${ic.trash()}</button>` : ''}</div></div>`; }).join('')
      || `<div class="card pad muted">${st.cargado.moviles ? 'No hay móviles cargados para esta base. Tocá “Agregar móvil” o importá una planilla.' : 'Cargando…'}</div>`;
  }
  root.onclick = async e => {
    const a = e.target.closest('[data-m]')?.dataset.m;
    if (a === 'nuevo') modalMovilPadron(null, fb);
    if (a === 'plantilla') plantillaMoviles();
    const ed = e.target.closest('[data-med]'); if (ed) modalMovilPadron(st.mmap[ed.dataset.med]);
    const es = e.target.closest('[data-mest]');
    if (es) { const m = st.mmap[es.dataset.mest]; try { await db.saveMovil({ ...m, estado: m.estado === 'fuera_servicio' ? 'en_servicio' : 'fuera_servicio' }); } catch (er) { toast(esc(errorMsg(er)), 'err'); } }
    const bo = e.target.closest('[data-mbo]');
    if (bo) { const m = st.mmap[bo.dataset.mbo]; if (await confirmar(`¿Eliminar el ${esc(m.nombre)}?`, { ok: 'Eliminar', peligro: true })) { try { await db.deleteMovil(m.id); toast('Móvil eliminado', 'info'); } catch (er) { toast(esc(errorMsg(er)), 'err'); } } }
  };
  pintar();
  return { update() { pintar(); } };
}
const nombreMovil = t => { const v = limpiaNombre(String(t || '')); return /^\d+$/.test(v) ? 'Móvil ' + v : v.replace(/^m[oó]vil\s*/i, 'Móvil '); };
function modalMovilPadron(mv, baseSel) {
  const m = modal(`<h2>${mv ? 'Editar móvil' : 'Agregar móvil'}</h2>
    <label class="field"><span class="label">Número de móvil</span><input class="input" id="mnum" maxlength="30" placeholder="Ej: 445" value="${esc(mv ? mv.nombre.replace(/^Móvil\s*/i, '') : '')}"></label>
    <div class="label mt16">Tipo</div><div class="chips mt8" id="mtipo">${TIPOS_MOVIL.map(t => `<button class="chip ${(mv?.tipo || 'Simple') === t ? 'on' : ''}" data-t="${t}">${t}</button>`).join('')}</div>
    <div class="label mt16">Estado</div><div class="chips mt8" id="mest">${Object.entries(EST_PADRON_MOVIL).map(([k, [t]]) => `<button class="chip ${(mv?.estado || 'en_servicio') === k ? 'on' : ''}" data-e="${k}">${t}</button>`).join('')}</div>
    <div class="row" style="gap:12px;align-items:flex-start">
      <label class="field" style="width:150px"><span class="label">Patente / dominio <span class="muted2">(opcional)</span></span><input class="input" id="mpat" maxlength="12" value="${esc(mv?.patente || '')}"></label>
      <label class="field grow"><span class="label">Modelo <span class="muted2">(opcional)</span></span><input class="input" id="mmod" maxlength="40" placeholder="TOYOTA HILUX" value="${esc(mv?.modelo || '')}"></label></div>
    <label class="field"><span class="label">Base</span><select class="input" id="mbase">${opcionesBase(mv?.baseId || baseSel || st.user.baseId)}</select></label>
    <div id="merr" class="small mt12" style="color:#f87171"></div><button class="btn red block mt16" id="mok">Guardar</button>`);
  let tipo = mv?.tipo || 'Simple', estado = mv?.estado || 'en_servicio';
  m.el.onclick = async e => {
    const t = e.target.closest('[data-t]'); if (t) { tipo = t.dataset.t; $$('#mtipo .chip', m.el).forEach(c => c.classList.toggle('on', c === t)); return; }
    const es = e.target.closest('[data-e]'); if (es) { estado = es.dataset.e; $$('#mest .chip', m.el).forEach(c => c.classList.toggle('on', c === es)); return; }
    if (!e.target.closest('#mok')) return;
    const nombre = nombreMovil($('#mnum', m.el).value), baseId = $('#mbase', m.el).value;
    if (!nombre) return $('#merr', m.el).textContent = 'Escribí el número de móvil.';
    if (st.moviles.some(x => x.id !== mv?.id && x.baseId === baseId && norm(x.nombre) === norm(nombre))) return $('#merr', m.el).textContent = 'Ese móvil ya está cargado en la base.';
    try { await db.saveMovil({ id: mv?.id, nombre, baseId, tipo, estado, patente: limpiaNombre($('#mpat', m.el).value).toUpperCase(), modelo: limpiaNombre($('#mmod', m.el).value).toUpperCase() }); m.close(); toast(mv ? 'Móvil actualizado' : 'Móvil agregado'); }
    catch (er) { $('#merr', m.el).textContent = errorMsg(er); }
  };
}
async function plantillaMoviles() {
  const filas = [['Móvil', 'Tipo', 'Estado', 'Patente', 'Modelo', 'Base'], ['445', 'Simple', 'En servicio', '', 'TOYOTA HILUX', baseNombre(st.user.baseId) !== '—' ? baseNombre(st.user.baseId) : 'Punilla'], ['481', 'Kit', 'Fuera de servicio', '', '', '']];
  try { const X = await xlsx(); const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(filas), 'Móviles'); X.writeFile(wb, 'Plantilla_moviles_ETAC.xlsx'); }
  catch { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + filas.map(r => r.join(';')).join('\n')], { type: 'text/csv' })); a.download = 'Plantilla_moviles_ETAC.csv'; a.click(); }
}
async function importarMovilesArchivo(file, baseDef) {
  let filas;
  try { filas = await leerArchivo(file); } catch (er) { return toast('No se pudo leer el archivo: ' + esc(errorMsg(er)), 'err'); }
  if (!filas?.length) return toast('El archivo está vacío.', 'err');
  const cab = filas[0].map(c => norm(String(c)));
  const ix = k => cab.findIndex(c => c.includes(k));
  const iM = ix('movil') >= 0 ? ix('movil') : 0, iT = ix('tipo'), iE = ix('estado'), iP = ix('patente') >= 0 ? ix('patente') : ix('dominio'), iB = ix('base'), iMo = ix('modelo');
  const buscaBase = buscadorBase();
  const nuevos = [], errores = [];
  filas.slice(1).forEach((f, i) => {
    const nombre = nombreMovil(f[iM]); if (!nombre) return;
    const bTxt = iB >= 0 ? String(f[iB] || '').trim() : '';
    const baseId = bTxt ? buscaBase(bTxt)?.id : baseDef;
    if (!baseId) return errores.push(`Fila ${i + 2}: base “${bTxt}” no encontrada`);
    if (!puedeBase(baseId)) return errores.push(`Fila ${i + 2}: no podés cargar móviles de otra base`);
    const ex = st.moviles.find(x => x.baseId === baseId && norm(x.nombre) === norm(nombre));
    const tipoTxt = iT >= 0 ? limpiaNombre(String(f[iT] || '')) : '';
    const tipo = TIPOS_MOVIL.find(t => norm(t) === norm(tipoTxt)) || tipoTxt || 'Simple';
    const estado = iE >= 0 && /fuera/i.test(String(f[iE] || '')) ? 'fuera_servicio' : 'en_servicio';
    nuevos.push({ id: ex?.id, nombre, baseId, tipo, estado, patente: iP >= 0 ? String(f[iP] || '').trim().toUpperCase() : (ex?.patente || ''), modelo: iMo >= 0 ? String(f[iMo] || '').trim().toUpperCase() : (ex?.modelo || '') });
  });
  if (!nuevos.length) return toast(esc(errores[0]) || 'No se encontraron móviles en el archivo.', 'err');
  if (!await confirmar(`Se van a cargar o actualizar <b>${nuevos.length}</b> móviles.${errores.length ? `<div class="small mt8" style="color:#fca5a5">${errores.slice(0, 5).map(esc).join('<br>')}</div>` : ''}`, { ok: 'Importar' })) return;
  try { await db.importarMoviles(nuevos); toast(`${nuevos.length} móviles importados`); } catch (er) { toast(esc(errorMsg(er)), 'err'); }
}

function opcionesBase(sel) {
  const bs = esDirector() ? st.bases : st.bases.filter(b => b.id === st.user.baseId);
  return bs.map(b => `<option value="${b.id}" ${b.id === sel ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('');
}
function modalPersona(p) {
  if (!st.bases.length) return toast(esAdmin() ? 'Primero cargá las bases en “Administración”.' : 'No hay bases cargadas.', 'err');
  const m = modal(`<h2>${p ? 'Editar efectivo' : 'Agregar efectivo'}</h2>
    <label class="field"><span class="label">DNI</span><input class="input" id="fdni" inputmode="numeric" placeholder="Sin puntos" value="${esc(p ? st.dni[p.id] || '' : '')}"></label>
    <label class="field"><span class="label">Apellido y nombre</span><input class="input" id="fnom" placeholder="PÉREZ JUAN CARLOS" value="${esc(p?.nombre || '')}"></label>
    <div class="row" style="gap:12px;align-items:flex-start">
      <label class="field grow"><span class="label">Base</span><select class="input" id="fbase">${opcionesBase(p?.baseId || st.user.baseId)}</select></label>
      <label class="field" style="width:120px"><span class="label">Guardia</span><select class="input" id="fgua"><option value="">—</option>${GUARDIAS.map(g => `<option ${(p ? p.guardia : st.user.guardia) === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label></div>
    <label class="field"><span class="label">Cargo</span><input class="input" id="fcar" list="lcargos" value="${esc(p?.cargo || 'OPERATIVO')}"><datalist id="lcargos">${CARGOS.map(c => `<option value="${c}">`).join('')}</datalist></label>
    <div class="card pad mt16" style="border-color:#3f3f46" id="fsal"><div class="row" style="gap:8px"><b class="small">Datos para la nómina de despliegue</b><span class="xs muted right">Sólo los ve la Mesa</span></div>
      <div class="row" style="gap:12px;align-items:flex-start">
        <label class="field" style="width:120px"><span class="label">Grupo y factor</span><select class="input" id="fgs"><option value="">—</option>${GRUPOS_SANGRE.map(g => `<option ${st.salud?.[p?.id]?.gs === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
        <label class="field grow"><span class="label">Alergias</span><input class="input" id="fale" maxlength="120" placeholder="NO" value="${esc(st.salud?.[p?.id]?.alergias || '')}"></label></div>
      <div class="xs muted" id="fsalinfo"></div></div>
    <div id="ferr" class="small mt12" style="color:#f87171"></div>
    <button class="btn red big block mt16" id="fok">Guardar</button>`);
  setTimeout(() => $('#fdni', m.el).focus(), 50);
  // Grupo y factor / alergias: editables sólo por el Jefe o Sub Jefe de esa base, o la Dirección
  const salOk = () => puedeSalud($('#fbase', m.el).value);
  const salUI = () => { const ok = salOk(); $('#fgs', m.el).disabled = !ok; $('#fale', m.el).disabled = !ok; $('#fsalinfo', m.el).textContent = ok ? '' : 'Los carga el Jefe o Sub Jefe de la base.'; };
  $('#fbase', m.el).onchange = salUI; salUI();
  $('#fok', m.el).onclick = async () => {
    const dni = soloDigitos($('#fdni', m.el).value), nombre = limpiaNombre($('#fnom', m.el).value), baseId = $('#fbase', m.el).value;
    const guardia = $('#fgua', m.el).value, cargo = limpiaNombre($('#fcar', m.el).value).toUpperCase();
    const err = t => $('#ferr', m.el).textContent = t;
    if (dni.length < 7 || dni.length > 8) return err('El DNI debe tener 7 u 8 números.');
    if (nombre.length < 3) return err('Escribí el apellido y nombre.');
    if (!baseId) return err('Elegí la base.');
    const id = await personaId(dni);
    if (st.pmap[id] && id !== p?.id) return err(`Ese DNI ya está cargado: ${st.pmap[id].nombre} (Base ${baseNombre(st.pmap[id].baseId)}).`);
    try {
      const nid = await db.savePersona({ dni, nombre, baseId, guardia, cargo }, p?.id);
      const gs = $('#fgs', m.el).value, alergias = limpiaNombre($('#fale', m.el).value);
      const ant = st.salud?.[p?.id] || {};
      if (salOk() && (gs || alergias || ant.gs || ant.alergias) && (gs !== (ant.gs || '') || alergias !== (ant.alergias || '') || nid !== p?.id || ant.baseId !== baseId)) {
        await db.saveSalud(nid, { gs, alergias, baseId }, st.user?.nombre);
        if (p?.id && nid !== p.id && st.salud?.[p.id]) { try { await db.deleteSalud(p.id); } catch {} }
      }
      toast(p ? 'Cambios guardados' : 'Efectivo agregado'); m.close();
    }
    catch (er) { err(errorMsg(er)); }
  };
}

async function xlsx() { await cargarScript(LIB_XLSX); return window.XLSX; }
async function plantilla() {
  try {
    const X = await xlsx();
    const ej = st.bases[0]?.nombre || 'Punilla';
    const ws = X.utils.aoa_to_sheet([['DNI', 'Apellido y nombre', 'Base', 'Guardia', 'Cargo', 'Grupo y factor', 'Alergias'], ['30418456', 'PÉREZ JUAN CARLOS', ej, 'A', 'OPERATIVO', '0+', 'NO'], ['33902117', 'ACOSTA ROMINA', ej, 'B', 'ADMINISTRATIVO', 'A+', 'Penicilina']]);
    ws['!cols'] = [{ wch: 12 }, { wch: 34 }, { wch: 22 }, { wch: 9 }, { wch: 18 }, { wch: 14 }, { wch: 26 }];
    const ws2 = X.utils.aoa_to_sheet([['Bases válidas (escribir igual)'], ...st.bases.map(b => [b.nombre])]);
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Padrón'); X.utils.book_append_sheet(wb, ws2, 'Bases');
    X.writeFile(wb, 'Plantilla_Padron_ETAC.xlsx');
  } catch { toast('No se pudo cargar la librería de Excel (sin conexión).', 'err'); }
}
async function exportarPadron() {
  try {
    const X = await xlsx();
    const ws = X.utils.aoa_to_sheet([['DNI', 'Apellido y nombre', 'Base', 'Guardia', 'Cargo', 'Grupo y factor', 'Alergias'], ...st.padron.map(p => [st.dni[p.id] || '', p.nombre, baseNombre(p.baseId), p.guardia || '', p.cargo || '', st.salud?.[p.id]?.gs || '', st.salud?.[p.id]?.alergias || ''])]);
    ws['!cols'] = [{ wch: 12 }, { wch: 34 }, { wch: 22 }, { wch: 9 }, { wch: 18 }, { wch: 14 }, { wch: 26 }];
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Padrón');
    X.writeFile(wb, `Padron_ETAC_${fecha(new Date()).replace(/\//g, '-')}.xlsx`);
  } catch { toast('No se pudo cargar la librería de Excel (sin conexión).', 'err'); }
}

function leerCSV(txt) {
  const lineas = txt.replace(/^﻿/, '').split(/\r?\n/);
  const sep = (lineas[0].match(/;/g) || []).length >= (lineas[0].match(/,/g) || []).length ? ';' : ',';
  return lineas.map(l => { const out = []; let cur = '', q = false;
    for (let i = 0; i < l.length; i++) { const ch = l[i];
      if (ch === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; }
    out.push(cur); return out; });
}
async function leerArchivo(file) {
  try {
    const X = await xlsx();
    const wb = X.read(await file.arrayBuffer(), { type: 'array' });
    return X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
  } catch {
    if (!/\.csv$/i.test(file.name)) throw new Error('Sin conexión no se pueden leer archivos Excel. Probá con un CSV.');
    return leerCSV(await file.text());
  }
}
function buscadorBase() {
  const porNombre = Object.fromEntries(st.bases.map(b => [norm(b.nombre), b]));
  return v => {
    const n = norm(v); if (!n) return null;
    if (porNombre[n]) return porNombre[n];
    const c = st.bases.filter(b => norm(b.nombre).includes(n) || n.includes(norm(b.nombre)));
    return c.length === 1 ? c[0] : null;
  };
}

async function importar(file) {
  let filasX; try { filasX = await leerArchivo(file); } catch (e) { return toast(esc(e.message), 'err'); }
  const hi = filasX.findIndex(r => r.some(c => norm(c).startsWith('dni')));
  if (hi < 0) return toast('No encontré la columna “DNI”. Usá la plantilla.', 'err');
  const h = filasX[hi].map(norm);
  const iDni = h.findIndex(x => x.startsWith('dni'));
  let iNom = h.findIndex(x => x.includes('apellido') && x.includes('nombre'));
  const iAp = iNom < 0 ? h.findIndex(x => x.startsWith('apellido')) : -1;
  const iNo = iNom < 0 ? h.findIndex(x => x.startsWith('nombre')) : -1;
  if (iNom < 0 && iAp < 0) iNom = h.findIndex(x => x.includes('nombre'));
  const iBase = h.findIndex(x => x.startsWith('base'));
  const iGua = h.findIndex(x => x.startsWith('guardia'));
  const iCar = h.findIndex(x => x.startsWith('cargo') || x.startsWith('funcion') || x.startsWith('jerarquia'));
  // Opcionales para la nómina de despliegue: grupo y factor, alergias
  const iGs = h.findIndex(x => x.startsWith('grupo') || x.startsWith('gs') || x.includes('sangu') || x === 'factor' || x.startsWith('rh'));
  const iAle = h.findIndex(x => x.startsWith('alerg'));
  const gsDe = v => { const t = String(v || '').toUpperCase().replace(/\s+/g, '').replace(/RH/g, '').replace(/POSITIVO|POS/, '+').replace(/NEGATIVO|NEG/, '-').replace(/O/g, '0'); return GRUPOS_SANGRE.find(g => g === t) || ''; };
  if (iNom < 0 && iAp < 0) return toast('No encontré la columna “Apellido y nombre”.', 'err');

  // Sin columna Base: se elige una base para todo el archivo
  let baseFija = null;
  if (iBase < 0) {
    if (!esDirector()) baseFija = st.bases.find(b => b.id === st.user.baseId);
    else {
      if (!st.bases.length) return toast('Primero cargá las bases en “Administración”.', 'err');
      baseFija = await new Promise(res => {
        const m = modal(`<h2>¿De qué base es este personal?</h2><div class="small muted mt8">El archivo no tiene columna “Base”. Todo el personal se carga en la base que elijas.</div>
          <select class="input mt16" id="ibase">${st.bases.map(b => `<option value="${b.id}">${esc(b.nombre)}</option>`).join('')}</select>
          <button class="btn red big block mt16" id="iok">Continuar</button>`, { onClose: () => res(null) });
        $('#iok', m.el).onclick = () => { const b = st.bases.find(x => x.id === $('#ibase', m.el).value); res(b); m.close(); };
      });
      if (!baseFija) return;
    }
  }
  const buscarBase = buscadorBase();
  const ok = [], errores = [], faltan = new Set(), vistos = new Map();
  for (let i = hi + 1; i < filasX.length; i++) {
    const r = filasX[i]; if (!r.some(c => String(c).trim())) continue;
    const fila = i + 1;
    const dni = soloDigitos(r[iDni]);
    const nombre = limpiaNombre(iNom >= 0 ? r[iNom] : `${String(r[iAp]).trim()} ${String(r[iNo] || '').trim()}`).toUpperCase();
    const guardia = iGua >= 0 ? String(r[iGua] || '').trim().toUpperCase().replace(/^GUARDIA\s*/, '') : '';
    const cargo = iCar >= 0 ? limpiaNombre(r[iCar]).toUpperCase() : '';
    if (dni.length < 7 || dni.length > 8) { errores.push(`Fila ${fila}: ${esc(nombre || '(sin nombre)')} — DNI ${r[iDni] ? 'inválido (“' + esc(r[iDni]) + '”)' : 'vacío'}`); continue; }
    if (nombre.replace(/[ ,]/g, '').length < 3) { errores.push(`Fila ${fila}: falta el nombre`); continue; }
    if (guardia && !GUARDIAS.includes(guardia)) { errores.push(`Fila ${fila}: ${esc(nombre)} — guardia “${esc(guardia)}” no válida (A, B o C)`); continue; }
    let base = baseFija;
    if (!base) {
      const bTxt = String(r[iBase] || '').trim();
      base = buscarBase(bTxt);
      if (!base) { if (esAdmin() && bTxt) { faltan.add(limpiaNombre(bTxt)); ok.push({ dni, nombre, guardia, cargo, baseTxt: limpiaNombre(bTxt), fila }); } else errores.push(`Fila ${fila}: base “${esc(bTxt)}” no existe`); continue; }
    }
    if (!puedeBase(base.id)) { errores.push(`Fila ${fila}: ${esc(nombre)} es de otra base (${esc(base.nombre)})`); continue; }
    ok.push({ dni, nombre, guardia, cargo, baseId: base.id, fila, gs: iGs >= 0 ? gsDe(r[iGs]) : undefined, alergias: iAle >= 0 ? limpiaNombre(String(r[iAle] || '')) : undefined });
  }
  for (const p of ok) { p.id = await personaId(p.dni); if (vistos.has(p.id)) errores.push(`Fila ${p.fila}: DNI repetido (también en fila ${vistos.get(p.id)})`); vistos.set(p.id, p.fila); }
  const validos = ok.filter((p, i) => ok.findIndex(x => x.id === p.id) === i);
  const nuevos = validos.filter(p => !st.pmap[p.id]).length, act = validos.length - nuevos;
  const porG = GUARDIAS.map(g => `G${g}: ${validos.filter(p => p.guardia === g).length}`).join(' · ');

  const m = modal(`<h2>Importar padrón</h2><div class="muted small mt8">${esc(file.name)}${baseFija ? ' · Base ' + esc(baseFija.nombre) : ''}</div>
    <div class="row wrap mt16" style="gap:10px"><span class="chip" style="color:#86efac;border-color:#14532d">${nuevos} nuevos</span><span class="chip">${act} se actualizan</span><span class="chip" style="${errores.length ? 'color:#fca5a5;border-color:#7f1d1d' : ''}">${errores.length} con error</span><span class="chip">${porG}</span></div>
    ${faltan.size ? `<div class="card pad mt16 small" style="border-color:#6b4e0a;background:#1d1606;color:#fcd34d">Estas bases no existen y se van a crear: <b>${[...faltan].map(esc).join(', ')}</b></div>` : ''}
    ${errores.length ? `<div class="card pad mt16 small" style="max-height:200px;overflow:auto;line-height:1.6;color:#fca5a5">${errores.slice(0, 50).join('<br>')}${errores.length > 50 ? '<br>…' : ''}</div><div class="xs muted mt8">Las filas con error no se importan. Corregilas y volvé a importar (no se duplica nada).</div>` : ''}
    <div id="iprog" class="small muted mt12"></div>
    <div class="row mt20" style="justify-content:flex-end"><button class="btn ghost" data-no>Cancelar</button><button class="btn green" data-si ${validos.length ? '' : 'disabled'}>Importar ${validos.length}</button></div>`, { wide: true });
  m.el.querySelector('[data-no]').onclick = m.close;
  m.el.querySelector('[data-si]').onclick = async e => {
    e.target.disabled = true;
    try {
      const nuevasBases = {};
      for (const n of faltan) nuevasBases[norm(n)] = await db.saveBase({ nombre: n });
      validos.forEach(p => { if (!p.baseId) p.baseId = nuevasBases[norm(p.baseTxt)]; });
      await db.importarPadron(validos.map(({ id, dni, nombre, baseId, guardia, cargo }) => ({ id, dni, nombre, baseId, guardia, cargo })), n => $('#iprog', m.el).textContent = `Guardando… ${n} de ${validos.length}`);
      const sal = validos.filter(p => (p.gs || p.alergias) && puedeSalud(p.baseId)).map(p => ({ id: p.id, gs: p.gs ?? st.salud?.[p.id]?.gs ?? '', alergias: p.alergias ?? st.salud?.[p.id]?.alergias ?? '', baseId: p.baseId }));
      if (sal.length) { $('#iprog', m.el).textContent = 'Guardando grupo sanguíneo y alergias…'; await db.importarSalud(sal, st.user?.nombre); }
      toast(`Padrón importado: ${validos.length} efectivos`); m.close();
    } catch (er) { toast(esc(errorMsg(er)), 'err'); e.target.disabled = false; }
  };
}

/* =========================================================
   ADMINISTRACIÓN (sólo Administrador)
   ========================================================= */
const ROL_ORDEN = ['admin', 'director', 'subdirector', 'jefe_base', 'subjefe_base', 'jefe_guardia'];
function vistaConfig(root) {
  root.innerHTML = `<div class="evhead"><div><h1>Administración</h1><div class="muted small" style="margin-top:4px">Sólo el Administrador da de alta bases, directores, jefes y jefes de guardia.</div></div></div>
    <div class="pgrid" style="grid-template-columns:minmax(280px,400px) 1fr">
      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card pad"><div class="row"><div class="bb" style="font-size:18px">Bases</div><button class="btn red sm right" data-c="base">${ic.plus()} Nueva</button></div><div id="cbases" class="mt12"></div></div>
        <div class="card pad"><div class="bb" style="font-size:18px">Guardias 24 × 48</div>
          <div class="small muted mt8">Turno de 08:00 a 08:00. Indicá qué guardia está de turno hoy y el sistema calcula el resto de los días.</div>
          <div class="row mt12" id="cturno"></div></div>
        <div class="card pad small muted">Si los efectivos no encuentran su nombre al registrarse: <button class="btn ghost sm mt12" data-c="sync">Sincronizar padrón del registro</button></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card" style="overflow:hidden"><div class="row wrap" style="padding:18px 18px 10px"><div class="bb" style="font-size:18px">Autoridades a dar de alta</div>
          <label class="btn ghost sm right" style="cursor:pointer">${ic.up()} Importar lista<input type="file" id="cprev" accept=".xlsx,.xls,.csv" hidden></label></div>
          <div class="small muted" style="padding:0 18px 12px">Lista de trabajo: tocá “Crear” y completá email y contraseña de cada uno.</div>
          <div id="cprevs"></div></div>
        <div class="card" style="overflow:hidden"><div class="row" style="padding:18px 18px 10px"><div class="bb" style="font-size:18px">Usuarios</div><button class="btn red sm right" data-c="user">${ic.plus()} Nuevo usuario</button></div>
          <div class="small muted" style="padding:0 18px 12px">Administrador, Director y Sub Director ven todas las bases. Jefes, Sub Jefes y Jefes de Guardia operan su base.</div>
          <div class="tablewrap"><table><thead><tr><th>Nombre</th><th class="col-m-hide">Email</th><th>Rol</th><th>Estado</th><th></th></tr></thead><tbody id="cusers"></tbody></table></div></div>
      </div>
    </div>`;
  $('#cprev').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importarPrevistos(f); };
  function pintar() {
    const cnt = {}; st.padron.forEach(p => cnt[p.baseId] = (cnt[p.baseId] || 0) + 1);
    const faltan = BASES_ETAC.filter(n => !st.bases.some(b => norm(b.nombre) === norm(n)));
    $('#cbases').innerHTML = (faltan.length ? `<button class="btn green sm block" data-c="preset" style="margin-bottom:10px">${ic.plus()} Cargar bases de ETAC (${faltan.length} faltan)</button>` : '')
      + (st.bases.length ? `<div class="list">${st.bases.map(b => `<div class="item" style="padding:10px 4px"><span style="width:11px;height:11px;border-radius:50%;background:${col(b.id)}"></span><div class="grow"><b>${esc(b.nombre)}</b><div class="xs muted">${cnt[b.id] || 0} efectivos</div></div>
      <button class="iconbtn" data-eb="${b.id}">${ic.edit()}</button>${cnt[b.id] ? '' : `<button class="iconbtn" data-bb="${b.id}">${ic.trash()}</button>`}</div>`).join('')}</div>` : '<div class="muted small">Todavía no hay bases.</div>');
    const t = guardiaDeTurno(st.config?.turnoRef);
    $('#cturno').innerHTML = `<span class="small">Hoy está de turno:</span>${GUARDIAS.map(g => `<button class="chip ${t === g ? 'on' : ''}" data-turno="${g}">Guardia ${g}</button>`).join('')}`;
    const usados = new Set(st.usuarios.map(u => norm(u.nombre)));
    const prev = st.previstos.slice().sort((a, b) => ROL_ORDEN.indexOf(a.rol) - ROL_ORDEN.indexOf(b.rol) || String(a.baseNombre || '').localeCompare(b.baseNombre || '') || a.nombre.localeCompare(b.nombre));
    $('#cprevs').innerHTML = prev.length ? `<div class="tablewrap" style="max-height:360px"><table><thead><tr><th>Nombre</th><th>Rol</th><th>Base</th><th></th></tr></thead><tbody>${prev.map(p => `<tr>
      <td><b>${esc(p.nombre)}</b>${usados.has(norm(p.nombre)) ? ' <span class="tag">YA CREADO</span>' : ''}</td><td>${esc(rolNombre(p.rol))}${p.guardia ? ' ' + esc(p.guardia) : ''}</td><td class="muted">${esc(p.baseNombre || (ROLES_GLOBALES.includes(p.rol) ? 'Todas' : '—'))}</td>
      <td style="text-align:right;white-space:nowrap"><button class="btn green sm" data-pc="${p.id}">Crear</button><button class="iconbtn" data-pd="${p.id}" title="Quitar de la lista">${ic.trash()}</button></td></tr>`).join('')}</tbody></table></div>`
      : `<div class="small muted" style="padding:0 18px 18px">Lista vacía. Importá un Excel/CSV con columnas: Nombre · Rol · Base · Guardia.</div>`;
    $('#cusers').innerHTML = st.usuarios.slice().sort((a, b) => ROL_ORDEN.indexOf(a.rol) - ROL_ORDEN.indexOf(b.rol) || String(a.nombre).localeCompare(b.nombre)).map(u => `<tr style="${u.activo === false ? 'opacity:.5' : ''}">
      <td><b>${esc(u.nombre)}</b>${u.id === st.user.uid ? ' <span class="tag gray">vos</span>' : ''}</td><td class="col-m-hide muted">${esc(u.email)}</td>
      <td>${ROLES_GLOBALES.includes(u.rol) ? `<span class="tag ${u.rol === 'admin' ? 'red' : ''}" style="${u.rol === 'admin' ? '' : 'background:#1e3a8a'}">${esc(rolNombre(u.rol).toUpperCase())}</span>` : esc(rolNombre(u.rol)) + (u.guardia ? ' ' + esc(u.guardia) : '') + ' · ' + esc(baseNombre(u.baseId))}</td>
      <td>${u.activo === false ? 'Desactivado' : 'Activo'}${u.permisos?.borrarEventos && u.rol !== 'admin' ? ' <span class="tag gray" title="Permiso especial">puede borrar eventos</span>' : ''}</td>
      <td style="text-align:right">${u.id === st.user.uid ? '' : `<button class="iconbtn" data-eu="${u.id}">${ic.edit()}</button>`}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Sin usuarios.</td></tr>';
  }
  root.onclick = async e => {
    const c = e.target.closest('[data-c]')?.dataset.c;
    if (c === 'base') modalBase();
    if (c === 'user') modalUsuario();
    if (c === 'preset') {
      const faltan = BASES_ETAC.filter(n => !st.bases.some(b => norm(b.nombre) === norm(n)));
      try { for (const n of faltan) await db.saveBase({ nombre: n }); toast(`${faltan.length} bases cargadas`); } catch (er) { toast(esc(errorMsg(er)), 'err'); }
    }
    if (c === 'sync') { try { await db.reconstruirPublico(st.padron); toast(`Padrón sincronizado (${st.padron.length} efectivos)`); } catch (er) { toast(esc(errorMsg(er)), 'err'); } }
    const tu = e.target.closest('[data-turno]');
    if (tu) { try { await db.saveConfig({ turnoRef: { fecha: isoDia(diaTurno()), guardia: tu.dataset.turno } }); toast(`Guardia ${tu.dataset.turno} de turno hoy`); } catch (er) { toast(esc(errorMsg(er)), 'err'); } }
    const eb = e.target.closest('[data-eb]'); if (eb) modalBase(st.bases.find(b => b.id === eb.dataset.eb));
    const bb = e.target.closest('[data-bb]');
    if (bb && await confirmar('¿Eliminar esta base?', { ok: 'Eliminar', peligro: true })) { try { await db.deleteBase(bb.dataset.bb); } catch (er) { toast(esc(errorMsg(er)), 'err'); } }
    const eu = e.target.closest('[data-eu]'); if (eu) modalUsuario(st.usuarios.find(u => u.id === eu.dataset.eu));
    const pc = e.target.closest('[data-pc]'); if (pc) { const p = st.previstos.find(x => x.id === pc.dataset.pc); modalUsuario(null, p); }
    const pd = e.target.closest('[data-pd]'); if (pd) { try { await db.deletePrevisto(pd.dataset.pd); } catch (er) { toast(esc(errorMsg(er)), 'err'); } }
  };
  pintar();
  return { update: pintar };
}
function rolDesdeTexto(t) {
  const n = norm(t);
  if (n.startsWith('admin')) return 'admin';
  if (n.includes('sub') && n.includes('director')) return 'subdirector';
  if (n.includes('director')) return 'director';
  if (n.includes('guardia')) return 'jefe_guardia';
  if (n.includes('sub')) return 'subjefe_base';
  if (n.includes('jefe')) return 'jefe_base';
  return '';
}
async function importarPrevistos(file) {
  let f; try { f = await leerArchivo(file); } catch (e) { return toast(esc(e.message), 'err'); }
  const hi = f.findIndex(r => r.some(c => norm(c).startsWith('nombre'))); if (hi < 0) return toast('Falta la columna “Nombre”.', 'err');
  const h = f[hi].map(norm); const iN = h.findIndex(x => x.startsWith('nombre') || x.startsWith('apellido')), iR = h.findIndex(x => x.startsWith('rol') || x.startsWith('cargo')), iB = h.findIndex(x => x.startsWith('base')), iG = h.findIndex(x => x.startsWith('guardia'));
  const buscarBase = buscadorBase(); const items = [], err = [];
  for (let i = hi + 1; i < f.length; i++) {
    const r = f[i]; if (!r.some(c => String(c).trim())) continue;
    const nombre = limpiaNombre(r[iN]); const rol = rolDesdeTexto(r[iR] || ''); const b = iB >= 0 ? buscarBase(r[iB]) : null; const guardia = iG >= 0 ? String(r[iG] || '').trim().toUpperCase() : '';
    if (!nombre || !rol) { err.push(`Fila ${i + 1}: falta nombre o rol`); continue; }
    if (!ROLES_GLOBALES.includes(rol) && !b) { err.push(`Fila ${i + 1}: ${nombre} — base “${r[iB] || ''}” no encontrada (cargá las bases primero)`); continue; }
    items.push({ nombre, rol, baseId: b?.id || null, baseNombre: b?.nombre || '', guardia: rol === 'jefe_guardia' ? guardia : '' });
  }
  if (!items.length) return toast(esc(err[0]) || 'No hay filas válidas', 'err');
  try { await db.importarPrevistos(items); toast(`${items.length} autoridades en la lista${err.length ? ` · ${err.length} con error` : ''}`, err.length ? 'info' : 'ok'); if (err.length) console.warn(err); } catch (er) { toast(esc(errorMsg(er)), 'err'); }
}
function modalBase(b) {
  const m = modal(`<h2>${b ? 'Renombrar base' : 'Nueva base'}</h2><label class="field"><span class="label">Nombre</span><input class="input" id="bn" value="${esc(b?.nombre || '')}" placeholder="Ej: Capilla del Monte"></label>
    <div id="berr" class="small mt12" style="color:#f87171"></div><button class="btn red big block mt16" id="bok">Guardar</button>`);
  setTimeout(() => $('#bn', m.el).focus(), 50);
  $('#bok', m.el).onclick = async () => {
    const nombre = limpiaNombre($('#bn', m.el).value);
    if (!nombre) return $('#berr', m.el).textContent = 'Escribí el nombre.';
    if (st.bases.some(x => norm(x.nombre) === norm(nombre) && x.id !== b?.id)) return $('#berr', m.el).textContent = 'Ya existe una base con ese nombre.';
    try { await db.saveBase({ id: b?.id, nombre }); m.close(); } catch (er) { $('#berr', m.el).textContent = errorMsg(er); }
  };
}
function modalUsuario(u, previsto) {
  const d = u || previsto || {};
  const m = modal(`<h2>${u ? 'Editar usuario' : 'Nuevo usuario'}</h2>
    <label class="field"><span class="label">Nombre</span><input class="input" id="un" value="${esc(d.nombre || '')}" placeholder="Ej: Apellido Nombre"></label>
    ${u ? `<div class="small muted mt12">${esc(u.email)}</div>` : `<label class="field"><span class="label">Email</span><input class="input" id="ue" type="email" autocomplete="off"></label>
    <label class="field"><span class="label">Contraseña inicial</span><input class="input" id="up" type="text" placeholder="Mínimo 6 caracteres" autocomplete="off"></label>`}
    <label class="field"><span class="label">Rol</span><select class="input" id="ur">${ROL_ORDEN.map(r => `<option value="${r}" ${(d.rol || 'jefe_base') === r ? 'selected' : ''}>${ROLES[r]}</option>`).join('')}</select></label>
    <div class="row" style="gap:12px;align-items:flex-start" id="ubw">
      <label class="field grow"><span class="label">Base</span><select class="input" id="ub"><option value="">Elegí…</option>${st.bases.map(b => `<option value="${b.id}" ${d.baseId === b.id ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select></label>
      <label class="field" style="width:120px" id="ugw"><span class="label">Guardia</span><select class="input" id="ug"><option value="">—</option>${GUARDIAS.map(g => `<option ${d.guardia === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label></div>
    <div class="card pad mt16" id="upw" style="border-color:#3f3f46"><b class="small">Permisos especiales</b>
      <label class="row mt8 small" style="gap:8px"><input type="checkbox" id="upbe" ${d.permisos?.borrarEventos ? 'checked' : ''} style="width:18px;height:18px"> Puede borrar eventos <span class="muted">(de su base; la Dirección, de todas)</span></label></div>
    ${u ? `<label class="row mt16 small"><input type="checkbox" id="ua" ${u.activo !== false ? 'checked' : ''}> Usuario activo</label>` : ''}
    <div id="uerr" class="small mt12" style="color:#f87171"></div><button class="btn red big block mt16" id="uok">${u ? 'Guardar' : 'Crear usuario'}</button>`);
  const rolCambio = () => { const r = $('#ur', m.el).value; $('#upw', m.el).classList.toggle('hide', r === 'admin'); $('#ubw', m.el).classList.toggle('hide', ROLES_GLOBALES.includes(r)); $('#ugw', m.el).classList.toggle('hide', r !== 'jefe_guardia'); };
  $('#ur', m.el).onchange = rolCambio; rolCambio();
  setTimeout(() => (u ? $('#un', m.el) : $('#ue', m.el)).focus(), 50);
  $('#uok', m.el).onclick = async () => {
    const err = t => $('#uerr', m.el).textContent = t;
    const nombre = limpiaNombre($('#un', m.el).value), rol = $('#ur', m.el).value;
    const global = ROLES_GLOBALES.includes(rol);
    const baseId = global ? null : $('#ub', m.el).value, guardia = rol === 'jefe_guardia' ? $('#ug', m.el).value : null;
    if (!nombre) return err('Escribí el nombre.');
    if (!global && !baseId) return err('Elegí la base.');
    if (rol === 'jefe_guardia' && !guardia) return err('Elegí la guardia.');
    if (u && u.id === st.user.uid && rol !== 'admin') return err('No podés quitarte el rol de Administrador.');
    const b = $('#uok', m.el); b.disabled = true;
    try {
      const permisos = { borrarEventos: rol !== 'admin' && $('#upbe', m.el).checked };
      if (u) await db.updateUsuario(u.id, { nombre, rol, baseId, guardia, activo: $('#ua', m.el).checked, permisos });
      else {
        await db.crearUsuario({ email: $('#ue', m.el).value, pass: $('#up', m.el).value, nombre, rol, baseId, guardia, permisos });
        if (previsto) await db.deletePrevisto(previsto.id);
      }
      toast(u ? 'Usuario actualizado' : 'Usuario creado. Pasale el email y la contraseña.'); m.close();
    } catch (er) { err(errorMsg(er)); b.disabled = false; }
  };
}
