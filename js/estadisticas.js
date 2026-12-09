// Estadísticas: general, por base y por efectivo · ficha individual del efectivo
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
// Director, Sub Director y Administrador ven todas las bases; los jefes sólo la suya.
import { $, $$, esc, norm, coincide, fmtDni, hora, fecha, fechaHora, avatar, modal, toast, cargarScript, LIB_XLSX, rolNombre, GUARDIAS, ic } from './util.js';
import { resumenEvento } from './resumen.js';
import { imprimirConstancias, fechaLarga } from './informes.js';

const cache = {};          // eid -> resumen calculado en este dispositivo
const n1 = x => (Math.round((x || 0) * 10) / 10).toLocaleString('es-AR');
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const C_OP = '#3b82f6', C_CAP = '#f59e0b', C_DES = '#a78bfa';

// Resumen disponible de un evento (guardado al cerrar, o calculado acá)
const resumenDe = ev => ev.resumen || cache[ev.id] || null;

// Calcula los resúmenes que faltan (eventos viejos o en curso) y los guarda si se puede
async function completarResumenes(c, eventos, alAvanzar) {
  const { db, st, puedeBase } = c;
  const faltan = eventos.filter(e => !e.resumen && !cache[e.id] || (e.estado === 'abierto' && !cache[e.id]));
  let hechos = 0;
  for (const ev of faltan.slice(0, 60)) {
    try {
      const d = await db.leerEventoCompleto(ev.id);
      const r = resumenEvento(ev, d.regs, d.reps, d.asig, id => st.pmap[id]?.guardia || '', d.estadia || {});
      cache[ev.id] = r;
      if (ev.estado !== 'abierto' && puedeBase(ev.baseId)) db.setResumenEvento(ev.id, r).catch(() => {});
    } catch { /* sin permiso o sin conexión: se omite */ }
    alAvanzar(++hechos, faltan.length);
  }
}

function rangoPeriodo(p, desde, hasta) {
  const hoy = new Date(); const y = hoy.getFullYear(), m = hoy.getMonth();
  if (p === 'mes') return [new Date(y, m, 1), null];
  if (p === '3m') return [new Date(y, m - 2, 1), null];
  if (p === 'anio') return [new Date(y, 0, 1), null];
  if (p === 'custom') return [desde ? new Date(desde + 'T00:00') : null, hasta ? new Date(hasta + 'T23:59:59') : null];
  return [null, null];
}

// Agrega participaciones: devuelve {eventos, porPersona, porBase, porMes, ...}
function agregar(c, { periodo, desde, hasta, base, cat }) {
  const { st } = c;
  const [d0, d1] = rangoPeriodo(periodo, desde, hasta);
  const evs = st.eventos.filter(e => (!d0 || e.inicio >= d0) && (!d1 || e.inicio <= d1) && (!cat || (e.categoria || 'operativo') === cat));
  const A = { eventos: [], op: 0, cap: 0, des: 0, partDes: 0, dias: 0, part: 0, partOp: 0, partCap: 0, hOp: 0, hCap: 0, pac: 0, reps: 0, urg: 0, sinDatos: 0, personas: {}, bases: {}, meses: {}, guardias: {}, tipos: {}, convoca: {} };
  for (const ev of evs) {
    const R = resumenDe(ev); if (!R) { A.sinDatos++; continue; }
    const capE = ev.categoria === 'capacitacion', desE = ev.categoria === 'despliegue';
    const pers = Object.entries(R.personas || {}).filter(([, [b]]) => !base || b === base);
    if (base && !pers.length && ev.baseId !== base) continue;
    A.eventos.push({ ev, R, n: pers.length });
    desE ? A.des++ : capE ? A.cap++ : A.op++;
    A.convoca[ev.baseId] = (A.convoca[ev.baseId] || 0) + 1;
    if (!capE && !desE) A.tipos[ev.tipo] = (A.tipos[ev.tipo] || 0) + 1;
    const mk = ev.inicio.getFullYear() * 12 + ev.inicio.getMonth();
    const M = A.meses[mk] = A.meses[mk] || { op: 0, cap: 0, des: 0, part: 0 }; desE ? M.des++ : capE ? M.cap++ : M.op++;
    if (!base || ev.baseId === base) { A.pac += R.pacientes || 0; A.reps += Object.values(R.reportes || {}).reduce((s, x) => s + x, 0); A.urg += R.reportes?.urgente || 0; }
    for (const [pid, [b, h, g, d = 0]] of pers) {
      A.part++; M.part++; desE ? (A.partDes++, A.dias += d) : capE ? (A.partCap++, A.hCap += h) : (A.partOp++, A.hOp += h);
      const P = A.personas[pid] = A.personas[pid] || { op: 0, cap: 0, des: 0, dias: 0, hOp: 0, hCap: 0, ultimo: null, baseId: b };
      desE ? (P.des++, P.dias += d) : capE ? (P.cap++, P.hCap += h) : (P.op++, P.hOp += h);
      if (!P.ultimo || ev.inicio > P.ultimo.inicio) P.ultimo = ev;
      const B = A.bases[b] = A.bases[b] || { part: 0, personas: new Set(), hOp: 0, hCap: 0, dias: 0 };
      B.part++; B.personas.add(pid); desE ? B.dias += d : capE ? B.hCap += h : B.hOp += h;
      if (desE) { B.desSet = B.desSet || new Set(); B.desSet.add(ev.id); B.des = B.desSet.size; }
      if (g) A.guardias[g] = (A.guardias[g] || 0) + 1;
    }
  }
  return A;
}

/* ---------- gráficos SVG simples (un eje, barras finas, tooltip por barra) ---------- */
function barrasH(items, { color = C_OP, fmt = v => v } = {}) {
  // items: [{t, v, c?}]
  if (!items.length) return '<div class="muted small">Sin datos en el período.</div>';
  const max = Math.max(1, ...items.map(i => i.v));
  return items.map(i => `<div class="baserow" title="${esc(i.t)}: ${fmt(i.v)}" style="cursor:default"><span class="n ellipsis" style="width:150px">${esc(i.t)}</span><div class="bar"><div style="width:${i.v / max * 100}%;background:${i.c || color}"></div></div><b>${fmt(i.v)}</b></div>`).join('');
}
function barrasMes(A) {
  const ks = Object.keys(A.meses).map(Number).sort((a, b) => a - b);
  if (!ks.length) return '<div class="muted small">Sin eventos en el período.</div>';
  const desde = ks[0], hasta = ks[ks.length - 1]; const meses = []; for (let k = Math.max(desde, hasta - 11); k <= hasta; k++) meses.push(k);
  const max = Math.max(1, ...meses.map(k => (A.meses[k]?.op || 0) + (A.meses[k]?.cap || 0) + (A.meses[k]?.des || 0)));
  const W = 560, H = 170, pb = 26, pt = 10, bw = Math.min(30, (W - 30) / meses.length - 10);
  const x = i => 30 + i * ((W - 30) / meses.length) + ((W - 30) / meses.length - bw) / 2;
  const y = v => H - pb - v / max * (H - pb - pt);
  const ticks = [...new Set([0, Math.ceil(max / 2), max])];
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block" role="img" aria-label="Eventos por mes">
    ${ticks.map(t => `<line x1="30" x2="${W}" y1="${y(t)}" y2="${y(t)}" stroke="#2a2a30" stroke-width="1"/><text x="24" y="${y(t) + 4}" text-anchor="end" font-size="10" fill="#9a9aa3">${t}</text>`).join('')}
    ${meses.map((k, i) => { const m = A.meses[k] || { op: 0, cap: 0, des: 0 }; const yo = y(m.op), yc = y(m.op + m.cap), yd = y(m.op + m.cap + (m.des || 0));
      return `<g><title>${MESES[k % 12]} ${Math.floor(k / 12)}: ${m.op} operativos, ${m.cap} capacitaciones, ${m.des || 0} despliegues</title>
        ${m.des ? `<rect x="${x(i)}" y="${yd}" width="${bw}" height="${Math.max(0, yc - yd - (m.op || m.cap ? 2 : 0))}" rx="3" fill="${C_DES}"/>` : ''}
        ${m.op ? `<rect x="${x(i)}" y="${yo}" width="${bw}" height="${H - pb - yo}" rx="3" fill="${C_OP}"/>` : ''}
        ${m.cap ? `<rect x="${x(i)}" y="${yc}" width="${bw}" height="${Math.max(0, yo - yc - (m.op ? 2 : 0))}" rx="3" fill="${C_CAP}"/>` : ''}
        <rect x="${x(i) - 4}" y="${pt}" width="${bw + 8}" height="${H - pb - pt}" fill="transparent"/>
        <text x="${x(i) + bw / 2}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#9a9aa3">${MESES[k % 12]}</text></g>`; }).join('')}
  </svg><div class="row small muted mt8" style="gap:16px"><span class="row" style="gap:6px"><span style="width:10px;height:10px;border-radius:3px;background:${C_OP}"></span>Operativos</span><span class="row" style="gap:6px"><span style="width:10px;height:10px;border-radius:3px;background:${C_CAP}"></span>Capacitaciones</span><span class="row" style="gap:6px"><span style="width:10px;height:10px;border-radius:3px;background:${C_DES}"></span>Despliegues</span></div>`;
}
const kpi = (v, l, sub = '') => `<div class="card pad" style="padding:14px 16px"><div class="bb" style="font-size:28px;letter-spacing:-.02em">${v}</div><div class="xs muted" style="text-transform:uppercase;letter-spacing:.06em;margin-top:2px">${l}</div>${sub ? `<div class="xs muted2 mt8">${sub}</div>` : ''}</div>`;

/* =========================================================
   VISTA
   ========================================================= */
export function vistaEstadisticas(root, c) {
  const { st, esDirector, baseNombre, col } = c;
  const f = { periodo: 'anio', desde: '', hasta: '', base: esDirector() ? '' : (st.user.baseId || ''), cat: '' };
  let tab = 'general', q = '', orden = 'hOp', calculando = '';
  root.innerHTML = `<div class="evhead"><div><h1>Estadísticas</h1><div class="muted small" style="margin-top:4px" id="esub"></div></div>
      <div class="row wrap right"><button class="btn ghost sm" data-x="excel">${ic.dl()} Excel</button><button class="btn ghost sm" data-x="print" style="border-color:#1e3a8a;color:#93c5fd">${ic.print()} Informe</button></div></div>
    <div class="card pad row wrap" style="gap:10px;padding:12px 14px" id="efil"></div>
    <div class="chips mt16" id="etabs"></div>
    <div id="eaviso" class="small mt12" style="color:#fcd34d"></div>
    <div id="ebody" class="mt16"></div>`;

  function filtros() {
    const bs = esDirector() ? st.bases : st.bases.filter(b => b.id === st.user.baseId);
    $('#efil').innerHTML = `<select class="input" id="fper" style="width:auto;padding:9px 36px 9px 12px;font-size:14.5px">${[['mes', 'Este mes'], ['3m', 'Últimos 3 meses'], ['anio', 'Este año'], ['todo', 'Todo el historial'], ['custom', 'Elegir fechas…']].map(([k, t]) => `<option value="${k}" ${f.periodo === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
      ${f.periodo === 'custom' ? `<input type="date" class="input" id="fdes" value="${esc(f.desde)}" style="width:auto;padding:8px 10px;font-size:14px"><span class="muted">a</span><input type="date" class="input" id="fhas" value="${esc(f.hasta)}" style="width:auto;padding:8px 10px;font-size:14px">` : ''}
      <select class="input" id="fbase" style="width:auto;padding:9px 36px 9px 12px;font-size:14.5px" ${esDirector() ? '' : 'disabled'}>${esDirector() ? '<option value="">Todas las bases</option>' : ''}${bs.map(b => `<option value="${b.id}" ${f.base === b.id ? 'selected' : ''}>Base ${esc(b.nombre)}</option>`).join('')}</select>
      <select class="input" id="fcat" style="width:auto;padding:9px 36px 9px 12px;font-size:14.5px"><option value="">Todos los eventos</option><option value="operativo" ${f.cat === 'operativo' ? 'selected' : ''}>Sólo operativos</option><option value="capacitacion" ${f.cat === 'capacitacion' ? 'selected' : ''}>Sólo capacitaciones</option><option value="despliegue" ${f.cat === 'despliegue' ? 'selected' : ''}>Sólo despliegues</option></select>`;
    $('#efil').onchange = e => {
      const t = e.target; if (t.id === 'fper') f.periodo = t.value; if (t.id === 'fdes') f.desde = t.value; if (t.id === 'fhas') f.hasta = t.value;
      if (t.id === 'fbase') f.base = t.value; if (t.id === 'fcat') f.cat = t.value; filtros(); pintar();
    };
  }
  function pintar() {
    $('#esub').textContent = esDirector() ? (f.base ? 'Base ' + baseNombre(f.base) : 'Todas las bases de ETAC') : `Base ${baseNombre(st.user.baseId)} · ${rolNombre(st.user.rol)}`;
    $('#etabs').innerHTML = [['general', 'General'], ['bases', esDirector() ? 'Por base' : 'Mi base'], ['efectivos', 'Por efectivo']].map(([k, t]) => `<button class="chip ${tab === k ? 'on' : ''}" data-tab="${k}" style="padding:9px 16px;font-size:15px">${t}</button>`).join('');
    const A = agregar(c, f);
    $('#eaviso').textContent = calculando || (A.sinDatos ? `${A.sinDatos} evento(s) sin datos disponibles.` : '');
    const body = $('#ebody');
    if (!st.cargado.eventos) { body.innerHTML = '<div class="spinner"></div>'; return; }
    if (tab === 'general') body.innerHTML = general(A);
    if (tab === 'bases') body.innerHTML = porBase(A);
    if (tab === 'efectivos') { body.innerHTML = porEfectivo(A); const i = $('#eq'); if (i) { i.value = q; i.oninput = e => { q = e.target.value; $('#etabla').innerHTML = filasEfectivos(A); }; } }
  }
  function general(A) {
    const pers = Object.keys(A.personas).length;
    const tipos = Object.entries(A.tipos).sort((a, b) => b[1] - a[1]).map(([t, v]) => ({ t, v }));
    const guard = GUARDIAS.map(g => ({ t: 'Guardia ' + g, v: A.guardias[g] || 0 }));
    const ult = A.eventos.slice().sort((a, b) => b.ev.inicio - a.ev.inicio).slice(0, 12);
    return `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px">
        ${kpi(A.op + A.cap + A.des, 'Eventos', `${A.op} operativos · ${A.cap} capacitaciones · ${A.des} despliegues`)}
        ${kpi(A.part, 'Participaciones', `${pers} efectivos distintos`)}
        ${kpi(n1(A.hOp), 'Horas en operativos', A.partOp ? `${n1(A.hOp / A.partOp)} h promedio por efectivo` : '')}
        ${kpi(n1(A.hCap), 'Horas de capacitación', A.partCap ? `${A.partCap} asistencias` : '')}
        ${kpi(A.des, 'Despliegues', A.partDes ? `${A.partDes} participaciones` : 'fuera de la base, varios días')}
        ${kpi(A.pac, 'Pacientes atendidos', `${A.reps} reportes · ${A.urg} urgencias`)}
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px" class="mt16">
        <div class="card pad"><div class="label" style="margin-bottom:10px">Eventos por mes</div>${barrasMes(A)}</div>
        <div class="card pad"><div class="label" style="margin-bottom:10px">Operativos por tipo</div>${barrasH(tipos, { color: '#e3241b' })}
          <div class="label mt20" style="margin-bottom:10px">Participaciones por guardia</div>${barrasH(guard, { color: '#71717a' })}</div>
      </div>
      <div class="card mt16" style="overflow:hidden"><div class="label" style="padding:14px 16px 0">Últimos eventos del período</div>
        <div class="tablewrap"><table><thead><tr><th>Fecha</th><th>Evento</th><th>Base</th><th>Efectivos</th><th class="col-m-hide">Duración</th><th class="col-m-hide">Pacientes</th></tr></thead>
        <tbody>${ult.map(({ ev, R, n }) => `<tr><td class="muted">${fecha(ev.inicio)}</td><td><a href="#/evento/${ev.id}" style="text-decoration:underline"><b>${esc(ev.nombre)}</b></a><div class="xs muted">${esc(ev.tipo)}${ev.estado === 'abierto' ? ' · <span style="color:#ff8a82">en curso</span>' : ''}</div></td><td>${esc(ev.baseNombre)}</td><td><b>${n}</b>${f.base && n !== R.total ? `<span class="xs muted"> de ${R.total}</span>` : ''}</td><td class="col-m-hide">${ev.categoria === 'despliegue' ? (R.duracionDias || 0) + ' días' : n1(R.duracionHoras) + ' h'}</td><td class="col-m-hide">${ev.categoria === 'capacitacion' ? '—' : R.pacientes || 0}</td></tr>`).join('') || '<tr><td colspan="6" class="muted" style="padding:20px;text-align:center">Sin eventos en el período.</td></tr>'}</tbody></table></div></div>`;
  }
  function porBase(A) {
    const bs = (esDirector() ? st.bases : st.bases.filter(b => b.id === st.user.baseId)).filter(b => !f.base || b.id === f.base);
    const padron = {}; st.padron.forEach(p => { if (p.activo !== false) padron[p.baseId] = (padron[p.baseId] || 0) + 1; });
    const filas = bs.map(b => { const B = A.bases[b.id] || { part: 0, personas: new Set(), hOp: 0, hCap: 0, dias: 0 }; return { b, B, pad: padron[b.id] || 0, pct: padron[b.id] ? Math.round(B.personas.size / padron[b.id] * 100) : 0 }; }).sort((x, y) => y.B.part - x.B.part);
    return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px">
        <div class="card pad"><div class="label" style="margin-bottom:10px">Participaciones por base</div>${barrasH(filas.map(x => ({ t: x.b.nombre, v: x.B.part, c: col(x.b.id) })))}</div>
        <div class="card pad"><div class="label" style="margin-bottom:10px">Horas en operativos por base</div>${barrasH(filas.map(x => ({ t: x.b.nombre, v: Math.round(x.B.hOp), c: col(x.b.id) })), { fmt: v => v + ' h' })}</div></div>
      <div class="card mt16" style="overflow:hidden"><div class="tablewrap"><table><thead><tr><th>Base</th><th>Convocó</th><th>Padrón</th><th>Participaron</th><th>% del padrón</th><th>Participaciones</th><th>Horas oper.</th><th>Horas capac.</th><th>Despliegues</th></tr></thead>
        <tbody>${filas.map(({ b, B, pad, pct }) => `<tr><td><span class="row" style="gap:7px"><span style="width:9px;height:9px;border-radius:50%;background:${col(b.id)}"></span><b>${esc(b.nombre)}</b></span></td><td>${A.convoca[b.id] || 0}</td><td>${pad}</td><td>${B.personas.size}</td><td>${pad ? pct + '%' : '—'}</td><td><b>${B.part}</b></td><td>${n1(B.hOp)}</td><td>${n1(B.hCap)}</td><td>${B.des || 0}</td></tr>`).join('')}</tbody></table></div></div>`;
  }
  function listaEfectivos(A) {
    // Personas del padrón (de la base filtrada) + quienes participaron
    const ids = new Set(Object.keys(A.personas));
    st.padron.forEach(p => { if (p.activo !== false && (!f.base || p.baseId === f.base) && (esDirector() || p.baseId === st.user.baseId)) ids.add(p.id); });
    return [...ids].map(id => ({ id, p: st.pmap[id], P: A.personas[id] || { op: 0, cap: 0, des: 0, dias: 0, hOp: 0, hCap: 0, ultimo: null, baseId: st.pmap[id]?.baseId } })).filter(x => x.p);
  }
  function filasEfectivos(A) {
    let l = listaEfectivos(A);
    if (q.trim()) l = l.filter(x => coincide(x.p.nombreBusq || norm(x.p.nombre), q));
    const k = { nombre: x => x.p.nombre, op: x => -x.P.op, hOp: x => -x.P.hOp, cap: x => -x.P.cap, hCap: x => -x.P.hCap, dias: x => -x.P.dias }[orden];
    l.sort((a, b) => { const va = k(a), vb = k(b); return typeof va === 'string' ? va.localeCompare(vb) : va - vb || a.p.nombre.localeCompare(b.p.nombre); });
    return l.slice(0, 600).map(({ id, p, P }) => `<tr><td><button class="row" data-ficha="${id}" style="gap:10px;text-align:left">${avatar(p.nombre, col(p.baseId))}<span class="b" style="text-decoration:underline;text-decoration-color:#3f3f46;text-underline-offset:3px">${esc(p.nombre)}</span></button></td>
      <td>${esc(baseNombre(p.baseId))}</td><td>${p.guardia ? `<span class="gchip">${esc(p.guardia)}</span>` : '—'}</td><td><b>${P.op}</b></td><td>${n1(P.hOp)}</td><td><b>${P.cap}</b></td><td>${n1(P.hCap)}</td><td>${P.des ? `<b>${P.dias}</b> <span class="xs muted">(${P.des})</span>` : '0'}</td>
      <td class="col-m-hide small muted">${P.ultimo ? `${fecha(P.ultimo.inicio)} · ${esc(P.ultimo.nombre)}` : '<span style="color:#fca5a5">Sin participación</span>'}</td></tr>`).join('') || '<tr><td colspan="9" class="muted" style="padding:20px;text-align:center">Sin coincidencias.</td></tr>';
  }
  function porEfectivo(A) {
    const l = listaEfectivos(A); const sin = l.filter(x => !x.P.op && !x.P.cap && !x.P.des).length;
    const th = (k, t) => `<th><button data-ord="${k}" style="text-transform:inherit;letter-spacing:inherit;font:inherit;color:${orden === k ? '#fff' : 'inherit'}">${t}${orden === k ? ' ▾' : ''}</button></th>`;
    return `<div class="row wrap" style="gap:12px;margin-bottom:12px"><div class="search" style="width:300px;max-width:100%">${ic.search()}<input class="input" id="eq" style="padding-top:10px;padding-bottom:10px;font-size:15px" placeholder="Buscar efectivo…" autocomplete="off"></div>
        <span class="small muted">${l.length} efectivos · <span style="color:#fca5a5">${sin} sin participación en el período</span></span></div>
      <div class="card" style="overflow:hidden"><div class="tablewrap" style="max-height:calc(100vh - 330px)"><table><thead><tr>${th('nombre', 'Apellido y nombre')}<th>Base</th><th>Guardia</th>${th('op', 'Operativos')}${th('hOp', 'Horas oper.')}${th('cap', 'Capacit.')}${th('hCap', 'Horas capac.')}${th('dias', 'Días despl.')}<th class="col-m-hide">Último evento</th></tr></thead><tbody id="etabla">${filasEfectivos(A)}</tbody></table></div></div>`;
  }

  async function excel() {
    const A = agregar(c, f);
    const ef = listaEfectivos(A).map(({ p, P }) => [p.nombre, st.dni[p.id] || '', baseNombre(p.baseId), p.guardia || '', P.op, Math.round(P.hOp * 10) / 10, P.cap, Math.round(P.hCap * 10) / 10, P.des, P.dias, P.ultimo ? fecha(P.ultimo.inicio) : '']);
    const evs = A.eventos.map(({ ev, R, n }) => [fecha(ev.inicio), ({ capacitacion: 'Capacitación', despliegue: 'Despliegue' })[ev.categoria] || 'Operativo', ev.tipo, ev.nombre, ev.baseNombre, n, R.total, R.duracionHoras, R.duracionDias || '', R.pacientes || 0, ev.estado]);
    const bases = Object.entries(A.bases).map(([b, B]) => [baseNombre(b), A.convoca[b] || 0, B.personas.size, B.part, Math.round(B.hOp), Math.round(B.hCap), B.des || 0]);
    const nom = `ETAC_estadisticas_${new Date().toISOString().slice(0, 10)}`;
    try {
      await cargarScript(LIB_XLSX); const X = window.XLSX; const wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Apellido y nombre', 'DNI', 'Base', 'Guardia', 'Operativos', 'Horas operativos', 'Capacitaciones', 'Horas capacitación', 'Despliegues', 'Días de despliegue', 'Último evento'], ...ef]), 'Por efectivo');
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Base', 'Eventos convocados', 'Efectivos que participaron', 'Participaciones', 'Horas operativos', 'Horas capacitación', 'Despliegues'], ...bases]), 'Por base');
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Fecha', 'Categoría', 'Tipo', 'Evento', 'Base que convoca', 'Efectivos (filtro)', 'Efectivos (total)', 'Duración (h)', 'Duración (días)', 'Pacientes', 'Estado'], ...evs]), 'Eventos');
      X.writeFile(wb, nom + '.xlsx');
    } catch {
      const csv = [['Apellido y nombre', 'DNI', 'Base', 'Guardia', 'Operativos', 'Horas operativos', 'Capacitaciones', 'Horas capacitación', 'Despliegues', 'Días de despliegue', 'Último evento'], ...ef].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = nom + '.csv'; a.click();
      toast('Sin conexión a la librería de Excel: se descargó en CSV', 'info');
    }
  }
  function imprimirInforme() {
    const A = agregar(c, f);
    const perTxt = { mes: 'Este mes', '3m': 'Últimos 3 meses', anio: 'Año ' + new Date().getFullYear(), todo: 'Todo el historial', custom: `${f.desde || '…'} a ${f.hasta || '…'}` }[f.periodo];
    const top = listaEfectivos(A).filter(x => x.P.op || x.P.cap || x.P.des).sort((a, b) => b.P.hOp + b.P.hCap - a.P.hOp - a.P.hCap).slice(0, 15);
    const bases = Object.entries(A.bases).sort((a, b) => b[1].part - a[1].part);
    const maxB = Math.max(1, ...bases.map(([, B]) => B.part));
    const html = `<div class="inf">
      <div class="banda"><img src="assets/etac.png"><div style="flex:1"><div class="t1">Equipo Técnico de Acción ante Catástrofes · Informe estadístico</div><div class="t2">${f.base ? 'Base ' + esc(baseNombre(f.base)) : 'Todas las bases'} · ${esc(perTxt)}</div><div class="t3">${f.cat === 'operativo' ? 'Sólo operativos' : f.cat === 'capacitacion' ? 'Sólo capacitaciones' : 'Operativos y capacitaciones'} · Emitido por ${esc(st.user.nombre || '')} (${esc(rolNombre(st.user.rol))})</div></div><img src="assets/jmm.png" style="height:34px"></div>
      <h3>Resumen</h3><p>En el período se registraron <b>${A.op} operativos</b>, <b>${A.cap} capacitaciones</b> y <b>${A.des} despliegues</b>, con <b>${A.part} participaciones</b> de ${Object.keys(A.personas).length} efectivos distintos. Se sumaron <b>${n1(A.hOp)} horas</b> de trabajo en operativos y <b>${n1(A.hCap)} horas</b> de capacitación. Se atendieron <b>${A.pac} pacientes</b> y se recibieron ${A.reps} reportes de campo, ${A.urg} de ellos urgentes.</p>
      <div class="kpis">${[[A.op + A.cap + A.des, 'Eventos'], [A.part, 'Participaciones'], [n1(A.hOp), 'Horas operativos'], [n1(A.hCap), 'Horas capacitación'], [Object.keys(A.personas).length, 'Efectivos'], [A.pac, 'Pacientes'], [A.urg, 'Urgencias']].map(([v, l]) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`).join('')}</div>
      <h3>Por base</h3><table><thead><tr><th>Base</th><th>Convocó</th><th>Efectivos</th><th>Particip.</th><th>Horas oper.</th><th>Horas capac.</th><th></th></tr></thead><tbody>${bases.map(([b, B]) => `<tr><td>${esc(baseNombre(b))}</td><td>${A.convoca[b] || 0}</td><td>${B.personas.size}</td><td><b>${B.part}</b></td><td>${n1(B.hOp)}</td><td>${n1(B.hCap)}</td><td><div class="bar"><i style="width:${B.part / maxB * 100}%"></i></div></td></tr>`).join('')}</tbody></table>
      <h3>Efectivos con más horas</h3><table><thead><tr><th>N°</th><th>Apellido y nombre</th><th>Base</th><th>Operativos</th><th>Horas oper.</th><th>Capacit.</th><th>Horas capac.</th></tr></thead><tbody>${top.map(({ p, P }, i) => `<tr><td>${i + 1}</td><td>${esc(p.nombre)}</td><td>${esc(baseNombre(p.baseId))}</td><td>${P.op}</td><td>${n1(P.hOp)}</td><td>${P.cap}</td><td>${n1(P.hCap)}</td></tr>`).join('')}</tbody></table>
      <h3>Eventos del período</h3><table><thead><tr><th>Fecha</th><th>Evento</th><th>Base</th><th>Efect.</th><th>Horas-persona / duración</th></tr></thead><tbody>${A.eventos.slice().sort((a, b) => a.ev.inicio - b.ev.inicio).map(({ ev, R, n }) => `<tr><td>${fecha(ev.inicio)}</td><td>${esc(ev.tipo)} · ${esc(ev.nombre)}</td><td>${esc(ev.baseNombre)}</td><td>${n}</td><td>${ev.categoria === 'despliegue' ? (R.duracionDias || 0) + ' días' : n1(R.horasPersona) + ' h'}</td></tr>`).join('')}</tbody></table>
      <div class="pie"><img src="assets/jmm.png"><span>Generado el ${fechaHora(new Date())} · Sistema de Registro de Personal ETAC · JMM Gestiones y Tecnologías · Maldonado Jorge Matias</span></div></div>`;
    import('./informes.js').then(m => m.imprimirHTML(html));
  }

  root.onclick = e => {
    const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; pintar(); return; }
    const o = e.target.closest('[data-ord]'); if (o) { orden = o.dataset.ord; $('#ebody').innerHTML = porEfectivo(agregar(c, f)); const i = $('#eq'); i.value = q; i.oninput = ev => { q = ev.target.value; $('#etabla').innerHTML = filasEfectivos(agregar(c, f)); }; return; }
    const fi = e.target.closest('[data-ficha]'); if (fi) { fichaEfectivo(c, fi.dataset.ficha); return; }
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'excel') excel(); if (x === 'print') imprimirInforme();
  };

  let iniciado = false;
  async function iniciar() {
    if (iniciado || !st.cargado.eventos) return; iniciado = true;
    await completarResumenes(c, st.eventos, (n, t) => { calculando = n < t ? `Calculando eventos anteriores… ${n} de ${t}` : ''; pintar(); });
  }
  filtros(); pintar(); iniciar();
  return { update(kind) { if (kind === 'bases' || kind === '*') filtros(); pintar(); iniciar(); } };
}

/* =========================================================
   FICHA DEL EFECTIVO (historial de operativos y capacitaciones)
   ========================================================= */
export async function fichaEfectivo(c, pid) {
  const { st, baseNombre, col, puedeBase } = c;
  const p = st.pmap[pid]; if (!p) return;
  const m = modal(`<div class="row" style="gap:14px">${avatar(p.nombre, col(p.baseId))}<div><h2 style="margin:0">${esc(p.nombre)}</h2><div class="small muted">Base ${esc(baseNombre(p.baseId))}${p.guardia ? ' · Guardia ' + esc(p.guardia) : ''}${p.cargo ? ' · ' + esc(p.cargo) : ''}${st.dni[pid] ? ' · DNI ' + fmtDni(st.dni[pid]) : ''}</div></div></div>
    <div id="fcont" class="mt16"><div class="spinner"></div></div>`, { wide: true });
  // Completa resúmenes faltantes antes de armar la ficha
  await completarResumenes(c, st.eventos, () => {});
  const part = st.eventos.map(ev => ({ ev, x: resumenDe(ev)?.personas?.[pid] })).filter(o => o.x).sort((a, b) => b.ev.inicio - a.ev.inicio);
  const ops = part.filter(o => !o.ev.categoria || o.ev.categoria === 'operativo'), caps = part.filter(o => o.ev.categoria === 'capacitacion'), dess = part.filter(o => o.ev.categoria === 'despliegue');
  const dd = l => l.reduce((t, o) => t + (o.x[3] || 0), 0);
  const h = l => l.reduce((s, o) => s + (o.x[1] || 0), 0);
  const anio = new Date().getFullYear(); const enAnio = l => l.filter(o => o.ev.inicio.getFullYear() === anio);
  $('#fcont', m.el).innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px">
      ${kpi(ops.length, 'Operativos', `${enAnio(ops).length} en ${anio}`)}${kpi(n1(h(ops)), 'Horas oper.', `${n1(h(enAnio(ops)))} h en ${anio}`)}
      ${kpi(caps.length, 'Capacitaciones', `${enAnio(caps).length} en ${anio}`)}${kpi(n1(h(caps)), 'Horas capac.', `${n1(h(enAnio(caps)))} h en ${anio}`)}
      ${kpi(dess.length, 'Despliegues', `${enAnio(dess).length} en ${anio}`)}${kpi(dd(dess), 'Días despl.', `${dd(enAnio(dess))} días en ${anio}`)}</div>
    <div class="label mt20">Historial</div>
    <div class="card list mt8" style="max-height:360px;overflow:auto">${part.map(({ ev, x }) => { const cap = ev.categoria === 'capacitacion', des = ev.categoria === 'despliegue'; return `<div class="item" style="padding:10px 12px">
      <span class="tag" style="background:${cap ? '#b45309' : des ? '#7c3aed' : '#1d4ed8'};flex:none">${cap ? 'CAPACIT.' : des ? 'DESPLIEG.' : 'OPERAT.'}</span>
      <div class="grow" style="min-width:0"><a href="#/evento/${ev.id}" class="b" style="text-decoration:underline">${esc(ev.nombre)}</a><div class="xs muted">${fecha(ev.inicio)} · ${esc(ev.tipo)} · ${des ? `${x[3] || 0} días · relevo ${x[4] || 1}` : `Base ${esc(ev.baseNombre)} · ${n1(x[1])} h`}</div></div>
      ${cap && ev.estado !== 'abierto' ? `<button class="btn ghost sm" data-const="${ev.id}">${ic.print(14)} Constancia</button>` : ''}</div>`; }).join('') || '<div class="muted small" style="padding:14px">Todavía no participó en eventos registrados.</div>'}</div>`;
  m.el.onclick = e => {
    if (e.target.closest('a[href^="#/evento/"]')) { m.close(); return; }
    const b = e.target.closest('[data-const]'); if (!b) return;
    const ev = st.eventos.find(x => x.id === b.dataset.const);
    imprimirConstancias(ev, [{ id: pid, nombre: p.nombre, dni: st.dni[pid] ? fmtDni(st.dni[pid]) : '', baseNombre: baseNombre(p.baseId) }]);
  };
}
