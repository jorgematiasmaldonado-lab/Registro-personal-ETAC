// Mesa de Comando · Director ETAC y Jefes de base
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import db from './db.js';
import { DEMO } from './config.js';
import {
  $, $$, esc, norm, ic, credit, avatar, colorBase, coincide, personaId, soloDigitos, fmtDni, limpiaNombre,
  hora, fecha, fechaHora, TIPOS, toast, modal, confirmar, cargarScript, LIB_XLSX, dibujarQR, linkRegistro, errorMsg,
} from './util.js';

const app = $('#app');
const st = { user: undefined, bases: [], eventos: [], padron: [], pmap: {}, dni: {}, usuarios: [], cargado: {} };
let dataSubs = [];
let vista = null; // {nombre, clave, update(kind), unmount()}

const esDirector = () => st.user?.rol === 'director';
const puedeBase = baseId => esDirector() || (st.user && st.user.baseId === baseId);
const baseNombre = id => st.bases.find(b => b.id === id)?.nombre || '—';
const col = id => colorBase(st.bases, id);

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
  const onErr = e => toast(errorMsg(e), 'err');
  const avisar = kind => { st.cargado[kind] = true; vista?.update?.(kind); };
  dataSubs.push(db.watchBases(b => { st.bases = b; const r = $('#urol'); if (r && st.user.rol !== 'director') r.textContent = 'Jefe · Base ' + baseNombre(st.user.baseId); avisar('bases'); }, onErr));
  dataSubs.push(db.watchEventos(e => { st.eventos = e; avisar('eventos'); }, onErr));
  dataSubs.push(db.watchPadron(p => { st.padron = p.sort((a, b) => a.nombre.localeCompare(b.nombre)); st.pmap = Object.fromEntries(p.map(x => [x.id, x])); avisar('padron'); }, onErr));
  dataSubs.push(db.watchPadronDni(m => { st.dni = m; avisar('dni'); }, onErr));
  if (esDirector()) dataSubs.push(db.watchUsuarios(u => { st.usuarios = u; avisar('usuarios'); }, onErr));
}
function pararDatos() { dataSubs.forEach(f => f && f()); dataSubs = []; st.cargado = {}; }
function desmontar() { vista?.unmount?.(); vista = null; }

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
        <b>Usuarios de prueba</b><br>Director: director@demo.com · demo<br>Jefe de base: jefe@demo.com · demo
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
      <nav class="nav"><a href="#/eventos" data-nav="eventos">Eventos</a><a href="#/padron" data-nav="padron">Padrón</a>${esDirector() ? '<a href="#/config" data-nav="config">Bases y usuarios</a>' : ''}</nav>
      <div class="user right"><div class="av" style="background:#262629;color:#fff">${esc((u.nombre || '?').split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase())}</div>
        <div class="hide-m"><b>${esc(u.nombre || u.email)}</b><br><span class="muted" id="urol">${u.rol === 'director' ? 'Director · todas las bases' : 'Jefe · Base ' + esc(baseNombre(u.baseId))}</span></div>
        <button class="btn ghost sm" id="salir">Salir</button></div>
    </div></header><main class="main" id="view"></main>${credit()}`;
  $('#salir').onclick = async () => { if (await confirmar('¿Cerrar sesión?', { ok: 'Salir' })) db.logout(); };
}
window.addEventListener('hashchange', () => st.user && !st.user.sinPerfil && route());

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [nombre, param] = h.split('/');
  let v = ['eventos', 'evento', 'padron', 'config'].includes(nombre) ? nombre : 'eventos';
  if (v === 'config' && !esDirector()) v = 'eventos';
  if (v === 'evento' && !param) v = 'eventos';
  const clave = v + '/' + (param || '');
  layout();
  if (vista && vista.clave === clave) { vista.update?.('*'); return; }
  desmontar();
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === (v === 'evento' ? 'eventos' : v)));
  const root = $('#view'); root.innerHTML = ''; root.onclick = null; root.oninput = null; root.onchange = null;
  vista = ({ eventos: vistaEventos, evento: vistaPanel, padron: vistaPadron, config: vistaConfig })[v](root, param) || {};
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
    const filtros = [['abiertos', `Abiertos (${ab})`], ['todos', `Todos (${st.eventos.length})`]];
    if (!esDirector()) filtros.push(['mibase', 'Mi base']);
    $('#efil').innerHTML = filtros.map(([k, t]) => `<button class="chip ${filtro === k ? 'on' : ''}" data-f="${k}">${t}</button>`).join('');
    let lista = st.eventos;
    if (filtro === 'abiertos') lista = lista.filter(e => e.estado === 'abierto');
    if (filtro === 'mibase') lista = lista.filter(e => e.baseId === st.user.baseId);
    if (!st.cargado.eventos) { $('#elist').innerHTML = '<div class="spinner"></div>'; return; }
    $('#elist').innerHTML = lista.length ? lista.map(e => {
      const ab = e.estado === 'abierto';
      return `<a class="card evcard ${ab ? 'abierto' : ''}" href="#/evento/${e.id}">
        <div class="row xs bb" style="letter-spacing:.08em;color:${ab ? '#ff8a82' : 'var(--m)'}">${ic.fire(15)} ${esc(e.tipo.toUpperCase())}<span class="right live ${ab ? '' : 'off'}"><i></i>${ab ? 'EN CURSO' : 'CERRADO'}</span></div>
        <div class="bb" style="font-size:19px;margin-top:8px">${esc(e.nombre)}</div>
        <div class="small muted mt8">Base ${esc(e.baseNombre)} · ${fechaHora(e.inicio)}${e.cierre ? ' → ' + hora(e.cierre) : ''}</div>
        ${ab ? `<div class="row mt12"><span class="bb" style="font-size:34px;letter-spacing:-.03em">${cuentas[e.id] ?? '…'}</span><span class="muted small">efectivos<br>registrados</span></div>` : ''}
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
  let tipo = TIPOS[0];
  const opBases = st.bases.map(b => `<option value="${b.id}" ${b.id === st.user.baseId ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('');
  const m = modal(`<h2>Abrir nuevo evento</h2><div class="muted small mt8">Se genera un QR y un link para que el personal se registre al llegar.</div>
    <div class="label mt20">Tipo de evento</div><div class="chips mt8" id="tipos"></div>
    <label class="field"><span class="label">Nombre / lugar</span><input class="input" id="nnom" placeholder="Ej: Incendio forestal Los Cocos" maxlength="90"></label>
    <label class="field"><span class="label">Base que convoca</span><select class="input" id="nbase" ${esDirector() ? '' : 'disabled'}>${esDirector() && !st.user.baseId ? '<option value="">Elegí una base…</option>' : ''}${opBases}</select></label>
    <div id="nerr" class="small mt12" style="color:#f87171"></div>
    <button class="btn red big block mt16" id="ncrear">${ic.qr()} Abrir evento y generar QR</button>`);
  const pintaTipos = () => { $('#tipos', m.el).innerHTML = TIPOS.map(t => `<button class="chip ${t === tipo ? 'on' : ''}" data-t="${t}">${t}</button>`).join(''); };
  pintaTipos();
  $('#tipos', m.el).onclick = e => { const b = e.target.closest('[data-t]'); if (b) { tipo = b.dataset.t; pintaTipos(); } };
  setTimeout(() => $('#nnom', m.el).focus(), 50);
  $('#ncrear', m.el).onclick = async () => {
    const nombre = limpiaNombre($('#nnom', m.el).value);
    const baseId = esDirector() ? $('#nbase', m.el).value : st.user.baseId;
    if (!nombre) return $('#nerr', m.el).textContent = 'Escribí el nombre o lugar del evento.';
    if (!baseId) return $('#nerr', m.el).textContent = 'Elegí la base que convoca.';
    const b = $('#ncrear', m.el); b.disabled = true; b.textContent = 'Creando…';
    try {
      const id = await db.crearEvento({ tipo, nombre, baseId, baseNombre: baseNombre(baseId), creadoPor: st.user.nombre || st.user.email });
      m.close(); sessionStorage.setItem('etac_abrir_qr', id); location.hash = '#/evento/' + id;
    } catch (er) { $('#nerr', m.el).textContent = errorMsg(er); b.disabled = false; b.innerHTML = 'Abrir evento y generar QR'; }
  };
}

/* =========================================================
   PANEL EN VIVO DEL EVENTO
   ========================================================= */
function vistaPanel(root, eid) {
  let ev = undefined, regs = [], primera = true, q = '', fb = '';
  const nuevos = new Map(); const vistos = new Set();
  root.innerHTML = `<div id="phead"><div class="spinner"></div></div><div id="pbody"></div>`;

  function cabecera() {
    if (ev === null) { $('#phead').innerHTML = `<div class="card pad mt20"><div class="bb" style="font-size:20px">Evento no encontrado</div><a class="btn ghost mt16" href="#/eventos">${ic.back()} Volver</a></div>`; $('#pbody').innerHTML = ''; return; }
    const ab = ev.estado === 'abierto'; const puede = puedeBase(ev.baseId);
    $('#phead').innerHTML = `<div class="evhead">
      <a href="#/eventos" class="iconbtn" title="Volver">${ic.back(22)}</a>
      <div class="grow" style="min-width:240px"><div class="row xs bb wrap" style="letter-spacing:.08em;color:${ab ? '#ff8a82' : 'var(--m)'}">${ic.fire(15)} ${esc(ev.tipo.toUpperCase())} · BASE ${esc(ev.baseNombre.toUpperCase())}
        <span class="live ${ab ? '' : 'off'}"><i></i>${ab ? 'EN CURSO · desde ' + hora(ev.inicio) : 'CERRADO · ' + fechaHora(ev.cierre)}</span></div>
        <h1 style="margin-top:6px">${esc(ev.nombre)}</h1></div>
      <div class="row wrap">
        ${ab ? `<button class="btn ghost sm" data-a="qr">${ic.qr()} Mostrar QR</button><button class="btn ghost sm" data-a="manual">${ic.plus()} Registrar efectivo</button>` : ''}
        ${DEMO && ab ? `<button class="btn ghost sm" data-a="simular" style="border-color:#6b4e0a;color:#fcd34d">Simular llegada</button>` : ''}
        <button class="btn ghost sm" data-a="excel">${ic.dl()} Excel</button>
        <button class="btn ghost sm" data-a="print">${ic.print()} Imprimir</button>
        ${puede ? (ab ? `<button class="btn red sm" data-a="cerrar">Cerrar evento</button>` : `<button class="btn ghost sm" data-a="reabrir">Reabrir</button>`) : ''}
      </div></div>`;
  }
  function esqueleto() {
    $('#pbody').innerHTML = `<div class="pgrid">
      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card pad hero"><div class="label" style="color:#ff8a82">Efectivos en el operativo</div>
          <div class="bigcount mt8" id="pcount">0</div><div class="chips mt12" id="psub"></div></div>
        <div class="card pad"><div class="label" style="margin-bottom:10px">Por base</div><div id="pbases"></div></div>
        <div class="card pad row" id="pqr" style="gap:14px;cursor:pointer" data-a="qr"></div>
      </div>
      <div class="card" style="overflow:hidden">
        <div class="row wrap" style="padding:14px 16px;border-bottom:1px solid var(--b);gap:12px">
          <div class="search" style="width:340px;max-width:100%">${ic.search()}<input class="input" id="fq" style="padding-top:10px;padding-bottom:10px;font-size:15px" placeholder="Buscar por nombre o DNI…" autocomplete="off"></div>
          <div class="chips" id="fchips"></div></div>
        <div id="finfo" class="small muted" style="padding:10px 16px"></div>
        <div class="tablewrap" style="max-height:calc(100vh - 230px)"><table><thead><tr><th>Hora</th><th>Apellido y nombre</th><th class="col-m-hide">DNI</th><th>Base</th><th class="col-m-hide">Registrado por</th><th></th></tr></thead><tbody id="rows"></tbody></table></div>
      </div></div>`;
    $('#fq').oninput = e => { q = e.target.value; filas(); };
  }
  function filtrados() {
    const d = soloDigitos(q); const porDni = d.length >= 3 && d.length === q.replace(/[\s.]/g, '').length;
    return regs.filter(r => (!fb || r.baseId === fb) && (!q.trim() || (porDni ? (st.dni[r.id] || '').includes(d) : coincide(norm(r.nombre), q))));
  }
  function resumen() {
    const n = regs.length;
    $('#pcount').textContent = n;
    const hace10 = Date.now() - 10 * 60000;
    const recientes = regs.filter(r => r.hora && r.hora.getTime() > hace10).length;
    const nb = new Set(regs.map(r => r.baseId)).size;
    $('#psub').innerHTML = `<span class="chip" style="color:#86efac;border-color:#14532d">▲ +${recientes} últimos 10 min</span><span class="chip">${nb} base${nb === 1 ? '' : 's'}</span>${regs.some(r => r.pendiente) ? '<span class="chip">sincronizando…</span>' : ''}`;
    const cnt = {}; regs.forEach(r => cnt[r.baseId] = (cnt[r.baseId] || 0) + 1);
    const max = Math.max(1, ...Object.values(cnt));
    const lista = [...st.bases].sort((a, b) => (cnt[b.id] || 0) - (cnt[a.id] || 0) || a.nombre.localeCompare(b.nombre));
    $('#pbases').innerHTML = lista.map(b => `<button class="baserow" data-fb="${b.id}" style="${fb && fb !== b.id ? 'opacity:.35' : ''}"><span class="n ellipsis">${esc(b.nombre)}</span><div class="bar"><div style="width:${(cnt[b.id] || 0) / max * 100}%;background:${col(b.id)}"></div></div><b>${cnt[b.id] || 0}</b></button>`).join('') || '<div class="muted small">Sin bases cargadas.</div>';
    $('#fchips').innerHTML = `<button class="chip ${fb ? '' : 'on'}" data-fb="">Todas (${n})</button>` + lista.filter(b => cnt[b.id] || fb === b.id).map(b => `<button class="chip ${fb === b.id ? 'on' : ''}" data-fb="${b.id}"><span class="dot" style="background:${fb === b.id ? '#fff' : col(b.id)}"></span>${esc(b.nombre)} (${cnt[b.id] || 0})</button>`).join('');
    const pq = $('#pqr');
    if (pq && ev && ev.estado === 'abierto' && !pq.dataset.ok) {
      pq.dataset.ok = '1';
      pq.innerHTML = `<div class="qrbox" style="padding:6px;border-radius:8px;width:92px;flex:none" id="pqrimg"></div><div class="small muted" style="line-height:1.5"><b style="color:#fff;font-size:14px">Link de registro</b><br>Código ${esc(eid)}<br><span style="color:#ff8a82;font-weight:700">Tocá para ampliar o compartir</span></div>`;
      dibujarQR($('#pqrimg'), linkRegistro(eid), 256).catch(() => { $('#pqrimg').innerHTML = '<div class="xs" style="color:#000">QR sin conexión</div>'; });
    } else if (pq && ev && ev.estado !== 'abierto') { pq.dataset.ok = ''; pq.innerHTML = `<div class="small muted">Evento cerrado · no acepta registros nuevos.</div>`; }
  }
  function filas() {
    const lista = filtrados().sort((a, b) => b.hora - a.hora);
    const ahora = Date.now();
    $('#finfo').innerHTML = `Mostrando <b style="color:#fff">${lista.length}</b> de ${regs.length} efectivos${q.trim() ? ` · búsqueda “${esc(q)}”` : ''}${fb ? ` · Base ${esc(baseNombre(fb))}` : ''}`;
    const puede = ev && puedeBase(ev.baseId);
    $('#rows').innerHTML = lista.map(r => {
      const nuevo = nuevos.has(r.id) && ahora - nuevos.get(r.id) < 90000;
      const por = r.porId === r.id ? 'Él/ella mismo/a' : (r.porNombre || '—');
      return `<tr class="${nuevo ? 'nuevo' : ''}"><td class="muted">${hora(r.hora)}</td>
        <td><div class="row" style="gap:10px">${avatar(r.nombre, col(r.baseId))}<span class="b">${esc(r.nombre)}</span>${nuevo ? '<span class="tag">NUEVO</span>' : ''}${r.pendiente ? '<span class="tag gray">enviando</span>' : ''}</div></td>
        <td class="col-m-hide" style="color:#c4c4cc">${st.dni[r.id] ? fmtDni(st.dni[r.id]) : '***' + esc(st.pmap[r.id]?.dniFin || '')}</td>
        <td><span class="row" style="gap:7px"><span style="width:9px;height:9px;border-radius:50%;background:${col(r.baseId)};flex:none"></span>${esc(baseNombre(r.baseId) !== '—' ? baseNombre(r.baseId) : r.baseNombre)}</span></td>
        <td class="col-m-hide muted">${esc(por)}</td>
        <td style="text-align:right">${puede ? `<button class="iconbtn" title="Quitar registro" data-del="${r.id}">${ic.trash()}</button>` : ''}</td></tr>`;
    }).join('') || `<tr><td colspan="6" class="muted" style="padding:30px;text-align:center">${regs.length ? 'Sin coincidencias.' : 'Todavía no se registró nadie. Compartí el QR o el link.'}</td></tr>`;
  }
  function todo() { if (ev === undefined) return; cabecera(); if (ev === null) return; if (!$('#pcount')) esqueleto(); resumen(); filas(); }

  const unEv = db.watchEvento(eid, e => { ev = e; todo(); if (e && sessionStorage.getItem('etac_abrir_qr') === eid) { sessionStorage.removeItem('etac_abrir_qr'); modalQR(e); } }, er => toast(errorMsg(er), 'err'));
  const unRegs = db.watchRegistros(eid, r => {
    if (!primera) {
      const llegados = r.filter(x => !vistos.has(x.id));
      llegados.forEach(x => nuevos.set(x.id, Date.now()));
      const grupos = {};
      llegados.forEach(x => (grupos[x.porId || x.id] = grupos[x.porId || x.id] || []).push(x));
      Object.values(grupos).forEach(g => { const l = g.find(x => x.id === x.porId) || g[0]; toast(`<b>Nuevo registro · ${hora(l.hora)}</b><div class="small" style="color:#a7f3c0">${esc(l.nombre)}${g.length > 1 ? ` + ${g.length - 1} compañero${g.length > 2 ? 's' : ''}` : ''} · ${esc(baseNombre(l.baseId))}</div>`); });
    }
    r.forEach(x => vistos.add(x.id)); primera = false;
    regs = r; todo();
  }, er => toast(errorMsg(er), 'err'));
  const tick = setInterval(() => { if ($('#rows')) { filas(); resumen(); } }, 30000);

  root.onclick = async e => {
    const f = e.target.closest('[data-fb]'); if (f) { fb = f.dataset.fb === fb ? '' : f.dataset.fb; resumen(); filas(); return; }
    const d = e.target.closest('[data-del]');
    if (d) {
      const r = regs.find(x => x.id === d.dataset.del);
      if (await confirmar(`¿Quitar a ${esc(r?.nombre)} del operativo?`, { ok: 'Quitar', peligro: true })) {
        try { await db.borrarRegistro(eid, d.dataset.del); toast('Registro quitado', 'info'); } catch (er) { toast(errorMsg(er), 'err'); }
      }
      return;
    }
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a || !ev) return;
    if (a === 'qr') modalQR(ev);
    if (a === 'manual') modalRegistroManual(ev, () => regs);
    if (a === 'simular') db.simularLlegada(eid);
    if (a === 'excel') exportarEvento(ev, regs);
    if (a === 'print') imprimirEvento(ev, regs);
    if (a === 'cerrar' && await confirmar('¿Cerrar el evento? Ya no se aceptarán registros nuevos.', { ok: 'Cerrar evento', peligro: true })) {
      try { await db.setEstadoEvento(eid, 'cerrado'); toast('Evento cerrado', 'info'); } catch (er) { toast(errorMsg(er), 'err'); }
    }
    if (a === 'reabrir' && await confirmar('¿Reabrir el evento para aceptar registros?', { ok: 'Reabrir' })) {
      try { await db.setEstadoEvento(eid, 'abierto'); } catch (er) { toast(errorMsg(er), 'err'); }
    }
  };
  return {
    update(kind) { if (['bases', 'padron', 'dni', '*'].includes(kind)) todo(); },
    unmount() { unEv(); unRegs(); clearInterval(tick); },
  };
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
function modalRegistroManual(ev, getRegs) {
  const m = modal(`<h2>Registrar efectivo</h2><div class="muted small mt8">Para quien no tiene celular o señal. Queda registrado por la Mesa de Comando.</div>
    <div class="search mt16">${ic.search()}<input class="input" id="mq" placeholder="Apellido o DNI" autocomplete="off"></div><div id="mres" class="mt12"></div>`);
  const pintar = async () => {
    const qv = $('#mq', m.el).value; const d = soloDigitos(qv);
    let r = [];
    if (d.length >= 7 && d.length === qv.replace(/[\s.]/g, '').length) { const id = await personaId(d); if (st.pmap[id]) r = [st.pmap[id]]; }
    else if (qv.trim().length >= 2) r = st.padron.filter(p => p.activo !== false && coincide(p.nombreBusq, qv)).slice(0, 10);
    const regs = Object.fromEntries(getRegs().map(x => [x.id, x]));
    $('#mres', m.el).innerHTML = r.length ? `<div class="card list" style="overflow:hidden">${r.map(p => `<div class="item">${avatar(p.nombre, col(p.baseId))}<div class="grow"><div class="b">${esc(p.nombre)}</div><div class="xs muted">Base ${esc(baseNombre(p.baseId))} · DNI ${esc(fmtDni(st.dni[p.id] || '') || '***' + p.dniFin)}</div></div>
      ${regs[p.id] ? `<span class="xs" style="color:#4ade80">Registrado ${hora(regs[p.id].hora)}</span>` : `<button class="btn green sm" data-reg="${p.id}">Registrar</button>`}</div>`).join('')}</div>` : (qv.trim() ? '<div class="muted small">Sin coincidencias en el padrón.</div>' : '');
  };
  $('#mq', m.el).oninput = pintar; setTimeout(() => $('#mq', m.el).focus(), 50);
  m.el.onclick = async e => {
    const b = e.target.closest('[data-reg]'); if (!b) return;
    const p = st.pmap[b.dataset.reg]; b.disabled = true; b.textContent = '…';
    const [r] = await db.registrar(ev.id, [{ id: p.id, nombre: p.nombre, baseId: p.baseId, baseNombre: baseNombre(p.baseId) }], { id: 'mesa:' + st.user.uid, nombre: (st.user.nombre || 'Jefe') + ' (Mesa)' });
    toast(r.ok ? `${esc(p.nombre)} registrado` : r.duplicado ? 'Ya estaba registrado' : 'No se pudo registrar', r.ok ? 'ok' : 'err');
    setTimeout(pintar, 300);
  };
}

/* ---------- exportar / imprimir ---------- */
function filasEvento(regs) {
  return regs.slice().sort((a, b) => a.hora - b.hora).map((r, i) => [i + 1, fecha(r.hora), hora(r.hora), r.nombre, st.dni[r.id] || '', baseNombre(r.baseId) !== '—' ? baseNombre(r.baseId) : r.baseNombre, r.porId === r.id ? 'Él/ella mismo/a' : (r.porNombre || '')]);
}
async function exportarEvento(ev, regs) {
  const cab = ['N°', 'Fecha', 'Hora', 'Apellido y nombre', 'DNI', 'Base', 'Registrado por'];
  const datos = filasEvento(regs);
  const nombreArch = `ETAC_${ev.tipo}_${ev.id}_${fecha(ev.inicio).replace(/\//g, '-')}`.replace(/\s+/g, '_');
  try {
    await cargarScript(LIB_XLSX);
    const X = window.XLSX;
    const aoa = [[`ETAC · ${ev.tipo} · ${ev.nombre}`], [`Base que convoca: ${ev.baseNombre} · Inicio: ${fechaHora(ev.inicio)}${ev.cierre ? ' · Cierre: ' + fechaHora(ev.cierre) : ''}`], [`Total de efectivos: ${regs.length}`], [], cab, ...datos];
    const ws = X.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 5 }, { wch: 11 }, { wch: 7 }, { wch: 34 }, { wch: 12 }, { wch: 20 }, { wch: 28 }];
    const cnt = {}; regs.forEach(r => { const b = baseNombre(r.baseId); cnt[b] = (cnt[b] || 0) + 1; });
    const ws2 = X.utils.aoa_to_sheet([['Base', 'Efectivos'], ...Object.entries(cnt).sort((a, b) => b[1] - a[1]), ['TOTAL', regs.length]]);
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Registros'); X.utils.book_append_sheet(wb, ws2, 'Por base');
    X.writeFile(wb, nombreArch + '.xlsx');
  } catch {
    const csv = [cab, ...datos].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = nombreArch + '.csv'; a.click();
    toast('Sin conexión a la librería de Excel: se descargó en CSV', 'info');
  }
}
function imprimirEvento(ev, regs) {
  const cnt = {}; regs.forEach(r => { const b = baseNombre(r.baseId); cnt[b] = (cnt[b] || 0) + 1; });
  $('#print').innerHTML = `<div class="phead"><img src="assets/etac.png"><div><div style="font-size:18px;font-weight:800">${esc(ev.tipo)} · ${esc(ev.nombre)}</div>
    <div>Base que convoca: ${esc(ev.baseNombre)} · Inicio: ${fechaHora(ev.inicio)}${ev.cierre ? ' · Cierre: ' + fechaHora(ev.cierre) : ''} · Código ${esc(ev.id)}</div>
    <div><b>Total de efectivos: ${regs.length}</b> — ${Object.entries(cnt).map(([b, n]) => esc(b) + ': ' + n).join(' · ')}</div></div></div>
    <table><thead><tr><th>N°</th><th>Fecha</th><th>Hora</th><th>Apellido y nombre</th><th>DNI</th><th>Base</th><th>Registrado por</th></tr></thead>
    <tbody>${filasEvento(regs).map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <div style="margin-top:14px;font-size:10px;color:#555;display:flex;align-items:center;gap:8px">Impreso ${fechaHora(new Date())} · Desarrollado por JMM Gestiones y Tecnologías · Maldonado Jorge Matias</div>`;
  setTimeout(() => window.print(), 300);
}

/* =========================================================
   PADRÓN
   ========================================================= */
function vistaPadron(root) {
  let q = '', fb = esDirector() ? '' : (st.user.baseId || '');
  root.innerHTML = `<div class="evhead"><div><h1>Padrón de personal</h1><div class="muted small" style="margin-top:4px">DNI · Apellido y nombre · Base</div></div>
    <div class="row wrap right">
      <button class="btn ghost sm" data-p="plantilla">${ic.dl()} Plantilla Excel</button>
      <button class="btn ghost sm" data-p="exportar">${ic.dl()} Exportar</button>
      <label class="btn ghost sm" style="cursor:pointer">${ic.up()} Importar Excel/CSV<input type="file" id="pfile" accept=".xlsx,.xls,.csv" hidden></label>
      <button class="btn red sm" data-p="nuevo">${ic.plus()} Agregar efectivo</button></div></div>
    <div class="card" style="overflow:hidden">
      <div class="row wrap" style="padding:14px 16px;border-bottom:1px solid var(--b);gap:12px">
        <div class="search" style="width:320px;max-width:100%">${ic.search()}<input class="input" id="pq" style="padding-top:10px;padding-bottom:10px;font-size:15px" placeholder="Buscar por nombre o DNI…" autocomplete="off"></div>
        <select class="input" id="pfb" style="width:auto;padding-top:10px;padding-bottom:10px;font-size:15px"></select>
        <div id="pinfo" class="small muted right"></div></div>
      <div class="tablewrap" style="max-height:calc(100vh - 260px)"><table><thead><tr><th>Apellido y nombre</th><th>DNI</th><th>Base</th><th></th></tr></thead><tbody id="prows"></tbody></table></div>
    </div>`;
  $('#pq').oninput = e => { q = e.target.value; filas(); };
  $('#pfb').onchange = e => { fb = e.target.value; filas(); };
  $('#pfile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importar(f); };

  function selector() {
    const cnt = {}; st.padron.forEach(p => cnt[p.baseId] = (cnt[p.baseId] || 0) + 1);
    $('#pfb').innerHTML = `<option value="">Todas las bases (${st.padron.length})</option>` + st.bases.map(b => `<option value="${b.id}" ${fb === b.id ? 'selected' : ''}>${esc(b.nombre)} (${cnt[b.id] || 0})</option>`).join('');
  }
  function filas() {
    const d = soloDigitos(q); const porDni = d.length >= 3 && d.length === q.replace(/[\s.]/g, '').length;
    const lista = st.padron.filter(p => (!fb || p.baseId === fb) && (!q.trim() || (porDni ? (st.dni[p.id] || '').includes(d) : coincide(p.nombreBusq, q))));
    $('#pinfo').textContent = `${lista.length} efectivo${lista.length === 1 ? '' : 's'}`;
    if (!st.cargado.padron) { $('#prows').innerHTML = '<tr><td colspan="4"><div class="spinner"></div></td></tr>'; return; }
    $('#prows').innerHTML = lista.slice(0, 600).map(p => `<tr><td><div class="row" style="gap:10px">${avatar(p.nombre, col(p.baseId))}<span class="b">${esc(p.nombre)}</span></div></td>
      <td style="color:#c4c4cc">${st.dni[p.id] ? fmtDni(st.dni[p.id]) : '***' + esc(p.dniFin)}</td>
      <td><span class="row" style="gap:7px"><span style="width:9px;height:9px;border-radius:50%;background:${col(p.baseId)}"></span>${esc(baseNombre(p.baseId))}</span></td>
      <td style="text-align:right;white-space:nowrap">${puedeBase(p.baseId) ? `<button class="iconbtn" data-ed="${p.id}" title="Editar">${ic.edit()}</button><button class="iconbtn" data-bo="${p.id}" title="Eliminar">${ic.trash()}</button>` : ''}</td></tr>`).join('')
      || `<tr><td colspan="4" class="muted" style="padding:30px;text-align:center">${st.padron.length ? 'Sin coincidencias.' : 'El padrón está vacío. Cargá personal con “Agregar efectivo” o importá un Excel.'}</td></tr>`;
  }
  root.onclick = async e => {
    const a = e.target.closest('[data-p]')?.dataset.p;
    if (a === 'nuevo') modalPersona();
    if (a === 'plantilla') plantilla();
    if (a === 'exportar') exportarPadron();
    const ed = e.target.closest('[data-ed]'); if (ed) modalPersona(st.pmap[ed.dataset.ed]);
    const bo = e.target.closest('[data-bo]');
    if (bo) {
      const p = st.pmap[bo.dataset.bo];
      if (await confirmar(`¿Eliminar a ${esc(p.nombre)} del padrón?`, { ok: 'Eliminar', peligro: true })) {
        try { await db.deletePersona(p.id); toast('Eliminado del padrón', 'info'); } catch (er) { toast(errorMsg(er), 'err'); }
      }
    }
  };
  selector(); filas();
  return { update() { selector(); filas(); } };
}

function opcionesBase(sel) {
  const bs = esDirector() ? st.bases : st.bases.filter(b => b.id === st.user.baseId);
  return bs.map(b => `<option value="${b.id}" ${b.id === sel ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('');
}
function modalPersona(p) {
  if (!st.bases.length) return toast(esDirector() ? 'Primero creá las bases en “Bases y usuarios”.' : 'No hay bases cargadas.', 'err');
  const m = modal(`<h2>${p ? 'Editar efectivo' : 'Agregar efectivo'}</h2>
    <label class="field"><span class="label">DNI</span><input class="input" id="fdni" inputmode="numeric" placeholder="Sin puntos" value="${esc(p ? st.dni[p.id] || '' : '')}"></label>
    <label class="field"><span class="label">Apellido y nombre</span><input class="input" id="fnom" placeholder="PÉREZ, Juan Carlos" value="${esc(p?.nombre || '')}"></label>
    <label class="field"><span class="label">Base</span><select class="input" id="fbase">${opcionesBase(p?.baseId || st.user.baseId)}</select></label>
    <div class="xs muted mt8">Sugerencia: APELLIDO en mayúsculas, coma, y nombre.</div>
    <div id="ferr" class="small mt12" style="color:#f87171"></div>
    <button class="btn red big block mt16" id="fok">Guardar</button>`);
  setTimeout(() => $('#fdni', m.el).focus(), 50);
  $('#fok', m.el).onclick = async () => {
    const dni = soloDigitos($('#fdni', m.el).value), nombre = limpiaNombre($('#fnom', m.el).value), baseId = $('#fbase', m.el).value;
    const err = t => $('#ferr', m.el).textContent = t;
    if (dni.length < 7 || dni.length > 8) return err('El DNI debe tener 7 u 8 números.');
    if (nombre.length < 3) return err('Escribí el apellido y nombre.');
    if (!baseId) return err('Elegí la base.');
    const id = await personaId(dni);
    if (st.pmap[id] && id !== p?.id) return err(`Ese DNI ya está cargado: ${st.pmap[id].nombre} (Base ${baseNombre(st.pmap[id].baseId)}).`);
    try { await db.savePersona({ dni, nombre, baseId }, p?.id); toast(p ? 'Cambios guardados' : 'Efectivo agregado'); m.close(); }
    catch (er) { err(errorMsg(er)); }
  };
}

async function xlsx() { await cargarScript(LIB_XLSX); return window.XLSX; }
async function plantilla() {
  try {
    const X = await xlsx();
    const ej = st.bases[0]?.nombre || 'Nombre de la base';
    const ws = X.utils.aoa_to_sheet([['DNI', 'Apellido y nombre', 'Base'], ['30418456', 'PÉREZ, Juan Carlos', ej], ['33902117', 'ACOSTA, Romina', ej]]);
    ws['!cols'] = [{ wch: 12 }, { wch: 34 }, { wch: 22 }];
    const ws2 = X.utils.aoa_to_sheet([['Bases válidas (escribir igual)'], ...st.bases.map(b => [b.nombre])]);
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Padrón'); X.utils.book_append_sheet(wb, ws2, 'Bases');
    X.writeFile(wb, 'Plantilla_Padron_ETAC.xlsx');
  } catch { toast('No se pudo cargar la librería de Excel (sin conexión).', 'err'); }
}
async function exportarPadron() {
  try {
    const X = await xlsx();
    const ws = X.utils.aoa_to_sheet([['DNI', 'Apellido y nombre', 'Base'], ...st.padron.map(p => [st.dni[p.id] || '', p.nombre, baseNombre(p.baseId)])]);
    ws['!cols'] = [{ wch: 12 }, { wch: 34 }, { wch: 22 }];
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Padrón');
    X.writeFile(wb, `Padron_ETAC_${fecha(new Date()).replace(/\//g, '-')}.xlsx`);
  } catch { toast('No se pudo cargar la librería de Excel (sin conexión).', 'err'); }
}

function leerCSV(txt) {
  const lineas = txt.replace(/^\ufeff/, '').split(/\r?\n/);
  const sep = (lineas[0].match(/;/g) || []).length >= (lineas[0].match(/,/g) || []).length ? ';' : ',';
  return lineas.map(l => { const out = []; let cur = '', q = false;
    for (let i = 0; i < l.length; i++) { const ch = l[i];
      if (ch === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; }
    out.push(cur); return out; });
}
async function importar(file) {
  let filasX;
  try {
    const X = await xlsx();
    const wb = X.read(await file.arrayBuffer(), { type: 'array' });
    filasX = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
  } catch {
    if (!/\.csv$/i.test(file.name)) return toast('Sin conexión no se pueden leer archivos Excel. Probá con un CSV.', 'err');
    filasX = leerCSV(await file.text());
  }
  const hi = filasX.findIndex(r => r.some(c => norm(c) === 'dni'));
  if (hi < 0) return toast('No encontré la columna “DNI”. Usá la plantilla.', 'err');
  const h = filasX[hi].map(norm);
  const iDni = h.indexOf('dni');
  let iNom = h.findIndex(x => x.includes('apellido') && x.includes('nombre'));
  const iAp = iNom < 0 ? h.findIndex(x => x.startsWith('apellido')) : -1;
  const iNo = iNom < 0 ? h.findIndex(x => x.startsWith('nombre')) : -1;
  if (iNom < 0 && iAp < 0) iNom = h.findIndex(x => x.includes('nombre'));
  const iBase = h.findIndex(x => x.startsWith('base'));
  if (iNom < 0 && iAp < 0) return toast('No encontré la columna “Apellido y nombre”.', 'err');
  if (iBase < 0 && esDirector()) return toast('No encontré la columna “Base”.', 'err');

  const porNombre = Object.fromEntries(st.bases.map(b => [norm(b.nombre), b]));
  const buscarBase = v => {
    const n = norm(v); if (!n) return null;
    if (porNombre[n]) return porNombre[n];
    const c = st.bases.filter(b => norm(b.nombre).includes(n) || n.includes(norm(b.nombre)));
    return c.length === 1 ? c[0] : null;
  };
  const ok = [], errores = [], faltan = new Set(), vistos = new Map();
  for (let i = hi + 1; i < filasX.length; i++) {
    const r = filasX[i]; if (!r.some(c => String(c).trim())) continue;
    const fila = i + 1;
    const dni = soloDigitos(r[iDni]);
    const nombre = limpiaNombre(iNom >= 0 ? r[iNom] : `${String(r[iAp]).trim().toUpperCase()}, ${String(r[iNo] || '').trim()}`);
    const bTxt = iBase >= 0 ? String(r[iBase]).trim() : baseNombre(st.user.baseId);
    if (dni.length < 7 || dni.length > 8) { errores.push(`Fila ${fila}: DNI inválido (“${esc(r[iDni])}”)`); continue; }
    if (nombre.replace(/[ ,]/g, '').length < 3) { errores.push(`Fila ${fila}: falta el nombre`); continue; }
    const base = buscarBase(bTxt);
    if (!base) { if (esDirector() && bTxt) { faltan.add(limpiaNombre(bTxt)); ok.push({ dni, nombre, baseTxt: limpiaNombre(bTxt), fila }); } else errores.push(`Fila ${fila}: base “${esc(bTxt)}” no existe`); continue; }
    if (!puedeBase(base.id)) { errores.push(`Fila ${fila}: ${esc(nombre)} es de otra base (${esc(base.nombre)})`); continue; }
    ok.push({ dni, nombre, baseId: base.id, fila });
  }
  for (const p of ok) { p.id = await personaId(p.dni); if (vistos.has(p.id)) errores.push(`Fila ${p.fila}: DNI repetido (también en fila ${vistos.get(p.id)})`); vistos.set(p.id, p.fila); }
  const validos = ok.filter((p, i) => ok.findIndex(x => x.id === p.id) === i);
  const nuevos = validos.filter(p => !st.pmap[p.id]).length, act = validos.length - nuevos;

  const m = modal(`<h2>Importar padrón</h2><div class="muted small mt8">${esc(file.name)}</div>
    <div class="row wrap mt16" style="gap:10px"><span class="chip" style="color:#86efac;border-color:#14532d">${nuevos} nuevos</span><span class="chip">${act} se actualizan</span><span class="chip" style="${errores.length ? 'color:#fca5a5;border-color:#7f1d1d' : ''}">${errores.length} con error</span></div>
    ${faltan.size ? `<div class="card pad mt16 small" style="border-color:#6b4e0a;background:#1d1606;color:#fcd34d">Estas bases no existen y se van a crear: <b>${[...faltan].map(esc).join(', ')}</b></div>` : ''}
    ${errores.length ? `<div class="card pad mt16 small" style="max-height:200px;overflow:auto;line-height:1.6;color:#fca5a5">${errores.slice(0, 50).join('<br>')}${errores.length > 50 ? '<br>…' : ''}</div><div class="xs muted mt8">Las filas con error no se importan.</div>` : ''}
    <div id="iprog" class="small muted mt12"></div>
    <div class="row mt20" style="justify-content:flex-end"><button class="btn ghost" data-no>Cancelar</button><button class="btn green" data-si ${validos.length ? '' : 'disabled'}>Importar ${validos.length}</button></div>`, { wide: true });
  m.el.querySelector('[data-no]').onclick = m.close;
  m.el.querySelector('[data-si]').onclick = async e => {
    e.target.disabled = true;
    try {
      const nuevasBases = {};
      for (const n of faltan) nuevasBases[norm(n)] = await db.saveBase({ nombre: n });
      validos.forEach(p => { if (!p.baseId) p.baseId = nuevasBases[norm(p.baseTxt)]; });
      await db.importarPadron(validos.map(({ id, dni, nombre, baseId }) => ({ id, dni, nombre, baseId })), n => $('#iprog', m.el).textContent = `Guardando… ${n} de ${validos.length}`);
      toast(`Padrón importado: ${validos.length} efectivos`); m.close();
    } catch (er) { toast(errorMsg(er), 'err'); e.target.disabled = false; }
  };
}

/* =========================================================
   BASES Y USUARIOS (sólo Director)
   ========================================================= */
function vistaConfig(root) {
  root.innerHTML = `<div class="evhead"><h1>Bases y usuarios</h1></div>
    <div class="pgrid" style="grid-template-columns:minmax(280px,420px) 1fr">
      <div style="display:flex;flex-direction:column;gap:16px"><div class="card pad"><div class="row"><div class="bb" style="font-size:18px">Bases</div><button class="btn red sm right" data-c="base">${ic.plus()} Nueva</button></div><div id="cbases" class="mt12"></div></div>
      <div class="card pad small muted">Si los efectivos no encuentran su nombre al registrarse, tocá: <button class="btn ghost sm mt12" data-c="sync">Sincronizar padrón del registro</button></div></div>
      <div class="card" style="overflow:hidden"><div class="row" style="padding:18px 18px 10px"><div class="bb" style="font-size:18px">Usuarios</div><button class="btn red sm right" data-c="user">${ic.plus()} Nuevo usuario</button></div>
        <div class="small muted" style="padding:0 18px 12px">Directores ven y administran todo. Jefes abren eventos y cargan el padrón de su base.</div>
        <div class="tablewrap"><table><thead><tr><th>Nombre</th><th class="col-m-hide">Email</th><th>Rol</th><th>Estado</th><th></th></tr></thead><tbody id="cusers"></tbody></table></div></div>
    </div>`;
  function pintar() {
    const cnt = {}; st.padron.forEach(p => cnt[p.baseId] = (cnt[p.baseId] || 0) + 1);
    $('#cbases').innerHTML = st.bases.length ? `<div class="list">${st.bases.map(b => `<div class="item" style="padding:10px 4px"><span style="width:11px;height:11px;border-radius:50%;background:${col(b.id)}"></span><div class="grow"><b>${esc(b.nombre)}</b><div class="xs muted">${cnt[b.id] || 0} efectivos</div></div>
      <button class="iconbtn" data-eb="${b.id}">${ic.edit()}</button>${cnt[b.id] ? '' : `<button class="iconbtn" data-bb="${b.id}">${ic.trash()}</button>`}</div>`).join('')}</div>` : '<div class="muted small">Todavía no hay bases. Creá las 8 bases operativas.</div>';
    $('#cusers').innerHTML = st.usuarios.slice().sort((a, b) => (a.rol > b.rol ? 1 : -1) || String(a.nombre).localeCompare(b.nombre)).map(u => `<tr style="${u.activo === false ? 'opacity:.5' : ''}">
      <td><b>${esc(u.nombre)}</b>${u.id === st.user.uid ? ' <span class="tag gray">vos</span>' : ''}</td><td class="col-m-hide muted">${esc(u.email)}</td>
      <td>${u.rol === 'director' ? '<span class="tag red">DIRECTOR</span>' : 'Jefe · ' + esc(baseNombre(u.baseId))}</td>
      <td>${u.activo === false ? 'Desactivado' : 'Activo'}</td>
      <td style="text-align:right">${u.id === st.user.uid ? '' : `<button class="iconbtn" data-eu="${u.id}">${ic.edit()}</button>`}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Sin usuarios.</td></tr>';
  }
  root.onclick = async e => {
    const c = e.target.closest('[data-c]')?.dataset.c;
    if (c === 'base') modalBase();
    if (c === 'user') modalUsuario();
    if (c === 'sync') { try { await db.reconstruirPublico(st.padron); toast(`Padrón sincronizado (${st.padron.length} efectivos)`); } catch (er) { toast(errorMsg(er), 'err'); } }
    const eb = e.target.closest('[data-eb]'); if (eb) modalBase(st.bases.find(b => b.id === eb.dataset.eb));
    const bb = e.target.closest('[data-bb]');
    if (bb && await confirmar('¿Eliminar esta base?', { ok: 'Eliminar', peligro: true })) { try { await db.deleteBase(bb.dataset.bb); } catch (er) { toast(errorMsg(er), 'err'); } }
    const eu = e.target.closest('[data-eu]'); if (eu) modalUsuario(st.usuarios.find(u => u.id === eu.dataset.eu));
  };
  pintar();
  return { update: pintar };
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
function modalUsuario(u) {
  const m = modal(`<h2>${u ? 'Editar usuario' : 'Nuevo usuario'}</h2>
    <label class="field"><span class="label">Nombre</span><input class="input" id="un" value="${esc(u?.nombre || '')}" placeholder="Ej: Jefe Base Capilla"></label>
    ${u ? `<div class="small muted mt12">${esc(u.email)}</div>` : `<label class="field"><span class="label">Email</span><input class="input" id="ue" type="email"></label>
    <label class="field"><span class="label">Contraseña inicial</span><input class="input" id="up" type="text" placeholder="Mínimo 6 caracteres"></label>`}
    <label class="field"><span class="label">Rol</span><select class="input" id="ur"><option value="jefe" ${u?.rol !== 'director' ? 'selected' : ''}>Jefe de base</option><option value="director" ${u?.rol === 'director' ? 'selected' : ''}>Director</option></select></label>
    <label class="field" id="ubw"><span class="label">Base</span><select class="input" id="ub"><option value="">Elegí…</option>${st.bases.map(b => `<option value="${b.id}" ${u?.baseId === b.id ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select></label>
    ${u ? `<label class="row mt16 small"><input type="checkbox" id="ua" ${u.activo !== false ? 'checked' : ''}> Usuario activo</label>` : ''}
    <div id="uerr" class="small mt12" style="color:#f87171"></div><button class="btn red big block mt16" id="uok">Guardar</button>`);
  const rolCambio = () => $('#ubw', m.el).classList.toggle('hide', $('#ur', m.el).value === 'director');
  $('#ur', m.el).onchange = rolCambio; rolCambio();
  $('#uok', m.el).onclick = async () => {
    const err = t => $('#uerr', m.el).textContent = t;
    const nombre = limpiaNombre($('#un', m.el).value), rol = $('#ur', m.el).value, baseId = rol === 'director' ? null : $('#ub', m.el).value;
    if (!nombre) return err('Escribí el nombre.');
    if (rol === 'jefe' && !baseId) return err('Elegí la base del jefe.');
    const b = $('#uok', m.el); b.disabled = true;
    try {
      if (u) await db.updateUsuario(u.id, { nombre, rol, baseId, activo: $('#ua', m.el).checked });
      else await db.crearUsuario({ email: $('#ue', m.el).value, pass: $('#up', m.el).value, nombre, rol, baseId });
      toast(u ? 'Usuario actualizado' : 'Usuario creado. Pasale el email y la contraseña.'); m.close();
    } catch (er) { err(errorMsg(er)); b.disabled = false; }
  };
}
