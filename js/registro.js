// Pantalla del efectivo: registro en el operativo desde el celular
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import db from './db.js';
import { $, esc, ic, credit, avatar, colorBase, coincide, personaId, soloDigitos, hora, toast, errorMsg } from './util.js';

const eid = new URLSearchParams(location.search).get('e');
const app = $('#app');
const YO_KEY = 'etac_yo';

const st = {
  ev: undefined, bases: [], padron: [], pmap: {}, regs: {}, cargado: { ev: false, padron: false, regs: false, bases: false },
  paso: 'buscar', q: '', q2: '', yo: null, sel: new Set(), enviando: false, resultado: null, noSoyYo: false,
};

const baseNombre = id => st.bases.find(b => b.id === id)?.nombre || '—';
const col = id => colorBase(st.bases, id);
const listo = () => Object.values(st.cargado).every(Boolean);

function evBanner() {
  const e = st.ev; const abierto = e.estado === 'abierto';
  return `<div class="evbanner ${abierto ? '' : 'cerrado'}">
    <div class="row xs bb" style="letter-spacing:.08em;color:${abierto ? '#ff6b62' : 'var(--m)'}">${ic.fire(16)} ${esc(e.tipo.toUpperCase())}
      <span class="right live ${abierto ? '' : 'off'}"><i></i>${abierto ? 'ABIERTO' : 'CERRADO'}</span></div>
    <div class="bb" style="font-size:19px;margin-top:6px">${esc(e.nombre)}</div>
    <div class="small" style="color:#c9a9a6;margin-top:4px">Convocado por Base ${esc(e.baseNombre)} · ${hora(e.inicio)} hs</div>
  </div>`;
}
function marco(inner) {
  return `<div class="reg"><img class="logo" src="assets/etac.png" alt="ETAC">${inner}</div>${credit()}`;
}
function pantallaError(titulo, texto) {
  app.innerHTML = marco(`<div class="card pad mt20" style="text-align:center"><div class="bb" style="font-size:22px">${titulo}</div><div class="muted mt8">${texto}</div></div>`);
}

function regInfo(pid) {
  const r = st.regs[pid]; if (!r) return '';
  const por = r.porId === pid ? 'él/ella mismo/a' : (r.porNombre || 'Mesa de Comando');
  return `Ya registrado por ${esc(por.split(',')[0])} · ${hora(r.hora)}`;
}

function filaPersona(p, { modo = 'buscar', marcado = false } = {}) {
  const reg = !!st.regs[p.id];
  const sub = reg ? `<span style="color:#4ade80">${regInfo(p.id)}</span>` : `DNI ***${esc(p.dniFin)}`;
  if (modo === 'buscar') {
    return `<button class="item" data-pid="${p.id}">${avatar(p.nombre, col(p.baseId))}
      <div class="grow"><div class="b ellipsis">${esc(p.nombre)}</div><div class="xs muted">${sub}</div></div>
      <span class="chip xs" style="padding:4px 10px;border-color:${col(p.baseId)}66;color:${col(p.baseId)}">${esc(baseNombre(p.baseId))}</span></button>`;
  }
  return `<button class="item ${reg ? 'dis' : ''}" data-comp="${p.id}" ${reg ? 'disabled' : ''}>
    <div class="check ${reg ? 'done' : marcado ? 'on' : ''}">${reg ? ic.check('#22c55e', 15) : marcado ? ic.check('#fff', 15) : ''}</div>
    <div class="grow"><div class="b ellipsis" style="font-size:14.5px">${esc(p.nombre)}</div><div class="xs muted">${reg ? `<span style="color:#4ade80">${regInfo(p.id)}</span>` : 'Base ' + esc(baseNombre(p.baseId)) + ' · DNI ***' + esc(p.dniFin)}</div></div></button>`;
}

async function buscar(q, excluir = new Set()) {
  const d = soloDigitos(q);
  if (d.length >= 7 && d.length === q.replace(/[\s.]/g, '').length) {
    const id = await personaId(d);
    return st.pmap[id] && !excluir.has(id) ? [st.pmap[id]] : [];
  }
  if (q.trim().length < 2) return [];
  return st.padron.filter(p => !excluir.has(p.id) && coincide(p.nombreBusq, q)).slice(0, 25);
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
    <div id="res" class="mt12"></div>`;
}
async function pintarResultados() {
  const box = $('#res'); if (!box) return;
  const q = st.q;
  const r = await buscar(q);
  if (q !== st.q) return; // llegó otra búsqueda
  if (!q.trim()) { box.innerHTML = ''; return; }
  if (!r.length) {
    box.innerHTML = `<div class="card pad small muted">${soloDigitos(q).length >= 7 ? 'No encontramos ese DNI en el padrón.' : q.trim().length < 2 ? 'Seguí escribiendo…' : 'No hay coincidencias.'} Si no figurás, avisale al jefe a cargo.</div>`;
    return;
  }
  box.innerHTML = `<div class="card list" style="overflow:hidden">${r.slice(0, 8).map(p => filaPersona(p)).join('')}</div>${r.length > 8 ? `<div class="xs muted mt8">Hay más resultados, seguí escribiendo…</div>` : ''}`;
}

/* ---------- paso 2: compañeros ---------- */
function totalARegistrar() { return (st.regs[st.yo.id] ? 0 : 1) + [...st.sel].filter(id => !st.regs[id]).length; }
function pasoGrupo() {
  const yo = st.yo; const yaReg = !!st.regs[yo.id];
  return `${evBanner()}
    <div class="card mt16" style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-color:#14532d;background:rgba(22,163,74,.12)">
      ${avatar(yo.nombre, col(yo.baseId))}<div class="grow"><div class="bb ellipsis">${esc(yo.nombre)}</div>
      <div class="xs" style="color:#9fd6b0">${yaReg ? regInfo(yo.id) : 'Base ' + esc(baseNombre(yo.baseId)) + ' · DNI ***' + esc(yo.dniFin)}</div></div>
      <button class="xs muted" data-cambiar style="text-decoration:underline">Cambiar</button></div>
    <div class="bb mt24" style="font-size:19px">¿Viniste con compañeros?</div>
    <div class="small muted" style="margin-top:4px">Marcalos y los registrás a todos juntos. Si no, tocá el botón de abajo.</div>
    <div class="search mt12">${ic.search(18)}<input id="q2" class="input" style="font-size:15px;padding-top:10px;padding-bottom:10px" autocomplete="off" placeholder="Buscar compañero (cualquier base)" value="${esc(st.q2)}"></div>
    <div id="comp" class="mt12"></div>
    <div class="stick"><button class="btn red big block" id="enviar"></button></div>`;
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
    const misma = st.padron.filter(p => p.baseId === st.yo.baseId && !ex.has(p.id) && !st.sel.has(p.id))
      .sort((a, b) => (!!st.regs[a.id] - !!st.regs[b.id]) || a.nombre.localeCompare(b.nombre));
    lista = [...marcados, ...misma].slice(0, 60);
  }
  const titulo = st.q2.trim() ? '' : `<div class="label" style="margin:2px 0 8px">${st.sel.size ? 'Marcados y ' : ''}Base ${esc(baseNombre(st.yo.baseId))}</div>`;
  box.innerHTML = titulo + `<div class="card list" style="overflow:hidden">${lista.map(p => filaPersona(p, { modo: 'grupo', marcado: st.sel.has(p.id) })).join('')}</div>`;
  actualizarBoton();
}
function actualizarBoton() {
  const b = $('#enviar'); if (!b) return;
  const n = totalARegistrar();
  const cerrado = st.ev.estado !== 'abierto';
  b.disabled = st.enviando || n === 0 || cerrado;
  b.innerHTML = st.enviando ? 'Registrando…' : cerrado ? 'El evento está cerrado' : n === 0 ? 'Ya estás registrado · marcá compañeros' : `${ic.users()} Registrar ${n} efectivo${n > 1 ? 's' : ''}`;
}

async function enviar() {
  if (st.enviando) return;
  const ids = [st.yo.id, ...st.sel].filter(id => !st.regs[id]);
  if (!ids.length) return;
  st.enviando = true; actualizarBoton();
  try {
    const personas = ids.map(id => { const p = st.pmap[id]; return { id, nombre: p.nombre, baseId: p.baseId, baseNombre: baseNombre(p.baseId) }; });
    const res = await db.registrar(eid, personas, { id: st.yo.id, nombre: st.yo.nombre });
    localStorage.setItem(YO_KEY, st.yo.id);
    st.resultado = { res, hora: new Date() };
    st.paso = 'listo'; st.sel = new Set(); st.q2 = '';
    render();
  } catch (e) {
    toast(errorMsg(e), 'err');
  } finally { st.enviando = false; actualizarBoton(); }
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
    <div class="label mt20">${ic.fire(13)} ${esc(st.ev.tipo)} · ${esc(st.ev.nombre)}</div>
    <div class="card list mt8" style="overflow:hidden">
      ${ok.map(r => fila(r, ic.check('#22c55e', 18), esc(baseNombre(st.pmap[r.id]?.baseId)))).join('')}
      ${dup.map(r => fila(r, ic.check('#9a9aa3', 18), 'ya estaba registrado')).join('')}
      ${err.map(r => fila(r, ic.x(18), 'no se pudo registrar')).join('')}
    </div>
    <div class="small muted mt16" style="text-align:center;line-height:1.5">Ya figurás en la Mesa de Comando.<br>Esperá directivas del jefe a cargo.<br><b style="color:#fff">Total en el operativo: ${total}</b></div>
    ${err.length ? `<button class="btn red block mt16" data-reintentar>Reintentar los que fallaron</button>` : ''}
    <button class="btn ghost block mt16" data-mas>Registrar a otro compañero</button>`;
}

/* ---------- render ---------- */
function render() {
  if (!eid) return pantallaError('Link incompleto', 'Pedile al jefe a cargo el link o el QR del evento.');
  if (!listo()) return;
  if (st.ev === null) return pantallaError('Evento no encontrado', 'El link no es válido o el evento fue eliminado. Pedile el QR al jefe a cargo.');
  if (st.ev.estado !== 'abierto' && st.paso !== 'listo') {
    app.innerHTML = marco(`${evBanner()}<div class="card pad mt16" style="text-align:center"><div class="bb" style="font-size:20px">Este evento está cerrado</div><div class="muted mt8 small">Ya no se aceptan registros. Si tenés que registrarte, consultá con el jefe a cargo.</div></div>`);
    return;
  }
  if (st.paso === 'buscar') { app.innerHTML = marco(pasoBuscar()); bindBuscar(); pintarResultados(); }
  else if (st.paso === 'grupo') { app.innerHTML = marco(pasoGrupo()); bindGrupo(); pintarCompaneros(); }
  else if (st.paso === 'listo') { app.innerHTML = marco(pasoListo()); bindListo(); window.scrollTo(0, 0); }
}
function elegirYo(pid) { st.yo = st.pmap[pid]; st.paso = 'grupo'; st.sel = new Set(); st.q2 = ''; render(); window.scrollTo(0, 0); }

function bindBuscar() {
  const q = $('#q');
  if (q) {
    q.oninput = () => { st.q = q.value; pintarResultados(); };
    if (!matchMedia('(pointer:coarse)').matches || st.q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }
  app.onclick = e => {
    const b = e.target.closest('[data-pid],[data-soy],[data-nosoy]'); if (!b) return;
    if (b.dataset.nosoy !== undefined) { st.noSoyYo = true; render(); return; }
    elegirYo(b.dataset.pid || b.dataset.soy);
  };
}
function bindGrupo() {
  const q = $('#q2');
  q.oninput = () => { st.q2 = q.value; pintarCompaneros(); };
  app.onclick = e => {
    if (e.target.closest('[data-cambiar]')) { st.paso = 'buscar'; st.noSoyYo = true; st.q = ''; render(); return; }
    if (e.target.closest('#enviar')) { enviar(); return; }
    const c = e.target.closest('[data-comp]'); if (!c || c.disabled) return;
    const id = c.dataset.comp;
    st.sel.has(id) ? st.sel.delete(id) : st.sel.add(id);
    if (st.q2) { st.q2 = ''; q.value = ''; }
    pintarCompaneros();
  };
}
function bindListo() {
  app.onclick = e => {
    if (e.target.closest('[data-mas]')) { st.paso = 'grupo'; st.resultado = null; render(); }
    if (e.target.closest('[data-reintentar]')) {
      const fallidos = st.resultado.res.filter(r => !r.ok && !r.duplicado).map(r => r.id);
      st.paso = 'grupo'; fallidos.forEach(id => id !== st.yo.id && st.sel.add(id)); render(); enviar();
    }
  };
}

// Actualizaciones en vivo sin perder lo que se está escribiendo
function refrescar() {
  if (!listo()) return render();
  if (!$('.reg')) return render();
  if (st.ev && st.ev.estado !== 'abierto' && st.paso !== 'listo') return render();
  if (st.paso === 'buscar') pintarResultados();
  else if (st.paso === 'grupo') pintarCompaneros();
}

/* ---------- inicio ---------- */
async function iniciar() {
  if (!eid) return render();
  try { await db.ensureAnon(); } catch (e) { return pantallaError('Sin conexión', 'No se pudo conectar. Revisá la señal y volvé a abrir el link.'); }
  const fallo = e => pantallaError('No se pudo cargar', esc(errorMsg(e)));
  db.watchEvento(eid, ev => { const antes = st.ev; st.ev = ev; st.cargado.ev = true; (antes === undefined || !antes || antes.estado !== ev?.estado) ? render() : refrescar(); }, fallo);
  db.watchBases(b => { st.bases = b; st.cargado.bases = true; refrescar(); }, fallo);
  db.watchPadronPublico(p => { st.padron = p.filter(x => x.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre)); st.pmap = Object.fromEntries(st.padron.map(x => [x.id, x])); st.cargado.padron = true; refrescar(); }, fallo);
  db.watchRegistros(eid, r => { st.regs = Object.fromEntries(r.map(x => [x.id, x])); st.cargado.regs = true; refrescar(); }, fallo);
}
iniciar();
