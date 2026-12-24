// Informes imprimibles: informe ejecutivo del evento, lista de asistencia y constancias
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import { $, $$, esc, fmtDni, hora, fecha, fechaHora, modal, toast, rolNombre, tipoRep, triageDe, TRIAGE, TIPOS_REPORTE, isoDia, fmtDia, diasEntre, etiquetaInst, fmtCoord, diasDe, periodosDe, relevoDe, enDespliegue, turnosDe, horasDe, conSalidas, fmtHoras } from './util.js';
import { resumenEvento } from './resumen.js';
import { tipoCapa, featsDe } from './capas.js';
import { puntosDelInforme, mapasInforme, tablaPuntos } from './mapa-informe.js';
import { resumenEquipo, enUso, porEfectivo, txtEq } from './equipo.js';

const AZUL = '#0b2a5b', AZUL2 = '#1d4ed8', CELESTE = '#e8f0fe';
const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const fechaLarga = d => d ? `${d.getDate()} de ${meses[d.getMonth()]} de ${d.getFullYear()}` : '';
const n1 = x => (Math.round((x || 0) * 10) / 10).toLocaleString('es-AR');
const durTxt = h => { const m = Math.round((h || 0) * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`; };
const plural = (n, s, p) => `${n} ${n === 1 ? s : (p || s + 's')}`;

// Estilos del documento impreso (se inyectan junto al contenido en #print)
const ESTILO = `<style>
  @page{size:A4;margin:12mm}
  #print{padding:0!important;font-family:'Inter',Arial,sans-serif;color:#111}
  .inf{font-size:12px;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .inf .banda{background:${AZUL};color:#fff;border-radius:10px;padding:14px 18px;display:flex;align-items:center;gap:16px}
  .inf .banda img{height:46px;background:#000;border-radius:8px;padding:5px}
  .inf .banda .t1{font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#bcd0ff;font-weight:700}
  .inf .banda .t2{font-size:20px;font-weight:800;margin-top:2px}
  .inf .banda .t3{font-size:11.5px;color:#dbe6ff;margin-top:2px}
  .inf .meta{display:grid;grid-template-columns:1fr 1fr;gap:4px 20px;margin:12px 2px;font-size:12px}
  .inf .meta b{color:${AZUL}}
  .inf h3{color:${AZUL};font-size:13.5px;margin:16px 0 6px;padding-bottom:4px;border-bottom:2px solid ${AZUL2};text-transform:uppercase;letter-spacing:.06em}
  .inf .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px}
  .inf .kpi{background:${CELESTE};border-radius:8px;padding:8px 10px;border-left:4px solid ${AZUL2}}
  .inf .kpi .v{font-size:21px;font-weight:800;color:${AZUL}}
  .inf .kpi .l{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#334}
  .inf p{margin:6px 0;text-align:justify}
  .inf table{border-collapse:collapse;width:100%;margin-top:4px}
  .inf th{background:${AZUL}!important;color:#fff!important;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;text-align:left}
  .inf th,.inf td{border:1px solid #c9d3e6!important;padding:4px 7px!important;font-size:11px!important}
  .inf tr:nth-child(even) td{background:#f4f7fd!important}
  .inf .bar{height:8px;background:#dbe6ff;border-radius:4px;overflow:hidden;min-width:80px}
  .inf .bar i{display:block;height:100%;background:${AZUL2}}
  .inf .cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}
  .inf .obs{border:1px solid #c9d3e6;border-radius:8px;padding:8px 10px;min-height:40px;white-space:pre-wrap}
  .inf .firmas{display:flex;justify-content:space-around;margin-top:46px;text-align:center;font-size:11px}
  .inf .firmas div{border-top:1px solid #333;padding-top:4px;width:38%}
  .inf .pie{margin-top:18px;padding-top:6px;border-top:1px solid #c9d3e6;display:flex;align-items:center;gap:8px;font-size:9.5px;color:#555}
  .inf .pie img{height:18px;background:#000;border-radius:4px;padding:2px}
  .inf .salto{page-break-before:always}
  .inf .avoid{page-break-inside:avoid}
  .cons{page-break-after:always;border:3px solid ${AZUL};border-radius:14px;padding:26px 34px;min-height:245mm;position:relative;-webkit-print-color-adjust:exact;print-color-adjust:exact;font-family:'Inter',Arial,sans-serif;color:#111}
  .cons:last-child{page-break-after:auto}
  .cons .marco{position:absolute;inset:8px;border:1px solid ${AZUL2};border-radius:10px;pointer-events:none}
  .cons .logos{display:flex;justify-content:space-between;align-items:center}
  .cons .logos img{height:58px;background:#000;border-radius:10px;padding:6px}
  .cons h1{text-align:center;color:${AZUL};font-size:30px;letter-spacing:.12em;margin:40px 0 4px}
  .cons .sub{text-align:center;color:${AZUL2};letter-spacing:.3em;font-size:12px;font-weight:700}
  .cons .txt{font-size:16px;line-height:1.9;text-align:justify;margin:40px 10px 0}
  .cons .nom{font-size:24px;font-weight:800;color:${AZUL};text-align:center;margin:26px 0 6px}
  .cons .firmas{display:flex;justify-content:space-around;position:absolute;left:40px;right:40px;bottom:70px;text-align:center;font-size:12px}
  .cons .firmas div{border-top:1px solid #333;padding-top:5px;width:36%}
  .cons .cod{position:absolute;left:0;right:0;bottom:24px;text-align:center;font-size:10px;color:#666}
</style>`;

// Los avisos internos de "Reporte borrado" quedan en la bitácora del panel, pero no van en los informes
const esInterno = b => /^Reporte borrado/i.test(String(b.texto || ''));
const pie = () => `<div class="pie"><img src="assets/jmm.png" alt="JMM"><span>Generado el ${fechaHora(new Date())} con el Sistema de Registro de Personal de ETAC · Desarrollado por JMM Gestiones y Tecnologías · Maldonado Jorge Matias</span></div>`;
const banda = (t1, t2, t3) => `<div class="banda"><img src="assets/etac.png" alt="ETAC"><div style="flex:1"><div class="t1">${t1}</div><div class="t2">${t2}</div><div class="t3">${t3}</div></div><img src="assets/jmm.png" alt="JMM" style="height:34px"></div>`;
const barra = (v, max) => `<div class="bar"><i style="width:${max ? Math.round(v / max * 100) : 0}%"></i></div>`;

function imprimir(html) {
  $('#print').innerHTML = ESTILO + html;
  // Esperar a que carguen los logos antes de abrir el diálogo de impresión
  const imgs = $$('#print img');
  // (los mapas pueden tardar: se espera hasta 12 segundos como máximo)
  const hayMapa = !!$('#print .mapa-inf');
  if (hayMapa) toast('Cargando el mapa para el informe…');
  const cargas = Promise.all(imgs.map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; })));
  Promise.race([cargas, new Promise(r => setTimeout(r, hayMapa ? 12000 : 5000))]).then(() => setTimeout(() => window.print(), hayMapa ? 400 : 150));
}

/* =========================================================
   INFORME EJECUTIVO DEL EVENTO
   ========================================================= */
const DESTINOS = ['Sr. Director de ETAC', 'Sr. Sub Director de ETAC', 'Jefe de Cuartel de Bomberos Voluntarios', 'Jefe de Base', 'A quien corresponda'];

// Informe por período: recorta personal (por sus turnos), horas, móviles, reportes, mapa y bitácora
function recortarPeriodo(ev, datos, d, h, soloPresentes) {
  const fin = ev.cierre ? +ev.cierre : Date.now();
  const enCurso = h >= fin, H = Math.min(h, fin);
  const est = {}, regs = [];
  for (const r of datos.regs) {
    let t = turnosDe(r, datos.est);
    if (soloPresentes) { const u = t[t.length - 1]; if (u.hasta || ev.estado !== 'abierto') continue; t = [u]; }
    const c = t.map(x => ({ desde: Math.max(x.desde, d), hasta: x.hasta ? Math.min(x.hasta, H) : (enCurso ? null : H) }))
      .filter(x => x.desde <= H && (x.hasta ?? fin) > x.desde);
    if (!c.length) continue;
    regs.push(r); est[r.id] = { ...(datos.est[r.id] || {}), turnos: c, ingresos: [] };
  }
  const ids = new Set(regs.map(r => r.id)), en = ms => ms >= d && ms <= H;
  return {
    ev: { ...ev, inicio: new Date(d), cierre: enCurso ? ev.cierre : new Date(H), citacion: null, parcial: { desde: d, hasta: enCurso ? null : H, presentes: !!soloPresentes } },
    datos: {
      ...datos, regs, est,
      reps: datos.reps.filter(r => en(+r.hora)),
      capas: (datos.capas || []).filter(x => en(x.desde || +x.hora)),
      bitacora: (datos.bitacora || []).filter(b => en(+b.hora)),
      equipo: (datos.equipo || []).filter(x => ids.has(x.pid)),
      dotaciones: datos.dotaciones.map(x => ({ ...x, regs: x.regs.filter(r => ids.has(r.id)) })).filter(x => x.regs.length),
    },
  };
}

export function modalInforme(c, ev, datos) {
  const prev = JSON.parse(localStorage.getItem('etac_informe_dest') || '{}');
  let dest = prev.dest || DESTINOS[0], fondo = prev.fondo || 'calles';
  const hayMapa = (datos.capas || []).length > 0 || datos.reps.some(r => r.geo && isFinite(r.geo.lat));
  const conPeriodo = ev.categoria !== 'capacitacion' && ev.categoria !== 'despliegue';
  let per = 'todo';
  const loc = ms => { const x = new Date(ms); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const m = modal(`<h2>Informe ejecutivo</h2><div class="small muted mt8">Documento formal del operativo, listo para imprimir o guardar en PDF.</div>
    ${conPeriodo ? `<div class="label mt20">Período del informe</div><div class="chips mt8" id="iper">${[['todo', 'Todo el operativo'], ['desde', 'Desde una hora'], ['pres', 'Sólo presentes ahora']].map(([k, t]) => `<button class="chip ${k === 'todo' ? 'on' : ''}" data-per="${k}" ${k === 'pres' && ev.estado !== 'abierto' ? 'disabled style="opacity:.4"' : ''}>${t}</button>`).join('')}</div>
    <div id="iperdesde" class="hide"><div class="row mt12" style="gap:10px;align-items:flex-end"><label class="grow"><span class="label">Desde</span><input class="input mt8" id="ides" type="datetime-local"></label><label class="grow"><span class="label">Hasta <span class="muted2">(vacío = ahora)</span></span><input class="input mt8" id="ihas" type="datetime-local"></label></div>
      <div class="chips mt8">${[['noche', 'Esta noche 23:00'], ['6h', 'Últimas 6 h'], ['hoy', 'Hoy desde 00:00']].map(([k, t]) => `<button class="chip" data-atajo="${k}" style="padding:4px 10px">${t}</button>`).join('')}</div></div>
    <div id="iprev" class="card pad mt12 small hide" style="border-color:#1e40af;background:#0f172a"></div>` : ''}
    <div class="label mt20">Dirigido a</div><div class="chips mt8" id="idest">${DESTINOS.map(d => `<button class="chip ${dest === d ? 'on' : ''}" data-d="${esc(d)}">${esc(d)}</button>`).join('')}</div>
    <label class="field"><span class="label">Nombre y cargo del destinatario <span class="muted2">(opcional)</span></span><input class="input" id="inom" maxlength="120" placeholder="Ej: Cmdte. Juan Pérez — BBVV Bialet Massé" value="${esc(prev.nom || '')}"></label>
    <label class="field"><span class="label">Observaciones / conclusiones <span class="muted2">(opcional)</span></span><textarea class="input" id="iobs" rows="4" maxlength="1500" placeholder="Ej: Se controló el foco principal a las 18:40. Se recomienda reforzar la guardia de cenizas."></textarea></label>
    <label class="row mt12 small" style="gap:8px"><input type="checkbox" id="ianx" checked> Incluir anexo con el listado completo del personal</label>
    <label class="row mt8 small" style="gap:8px"><input type="checkbox" id="ibit" checked> Incluir cronología (bitácora)</label>
    ${hayMapa ? `<label class="row mt8 small" style="gap:8px"><input type="checkbox" id="imap" ${prev.mapa ? 'checked' : ''}> Incluir mapa de recorridos y puntos (uno por recorrido)</label>
    <div id="ifondo" class="row mt8 small ${prev.mapa ? '' : 'hide'}" style="gap:8px;padding-left:28px"><span class="muted">Fondo:</span>${[['calles', 'Calles'], ['satelite', 'Satélite']].map(([k, t]) => `<button class="chip ${fondo === k ? 'on' : ''}" data-fondo="${k}" style="padding:6px 12px;font-size:13px">${t}</button>`).join('')}</div>` : ''}
    <button class="btn red big block mt20" id="igen">Generar informe</button>`);
  // Período: arma el recorte según la opción elegida
  const periodo = () => {
    if (!conPeriodo || per === 'todo') return null;
    if (per === 'pres') { const pres = datos.regs.map(r => turnosDe(r, datos.est).at(-1)).filter(u => !u.hasta); return pres.length ? recortarPeriodo(ev, datos, Math.min(...pres.map(u => u.desde)), Infinity, true) : { vacio: true }; }
    const d = new Date($('#ides', m.el).value).getTime(), hv = $('#ihas', m.el).value, h = hv ? new Date(hv).getTime() : Infinity;
    if (!isFinite(d)) return { error: 'Indicá desde qué fecha y hora.' };
    if (h <= d) return { error: 'El “hasta” tiene que ser después del “desde”.' };
    return recortarPeriodo(ev, datos, d, h, false);
  };
  const prev2 = () => {
    const box = $('#iprev', m.el); if (!box) return;
    if (per === 'todo') { box.classList.add('hide'); return; }
    const p = periodo(); box.classList.remove('hide');
    box.innerHTML = p?.error ? `<span style="color:#f87171">${p.error}</span>` : p?.vacio ? 'No hay nadie presente ahora.' : `En ese período: <b>${p.datos.regs.length} efectivos</b> · <b>${p.datos.dotaciones.filter(x => x.id !== '-').length} móviles</b> · ${p.datos.reps.length} reportes · ${p.datos.reps.filter(r => r.tipo === 'urgente').length} urgencias
      <div class="mt8"><button class="btn ghost sm" data-xls>Descargar Excel del período</button></div>`;
  };
  m.el.addEventListener('input', e => { if (e.target.closest('#ides,#ihas')) prev2(); });
  m.el.onclick = e => {
    const pb = e.target.closest('[data-per]'); if (pb && !pb.disabled) { per = pb.dataset.per; $$('[data-per]', m.el).forEach(x => x.classList.toggle('on', x === pb)); $('#iperdesde', m.el).classList.toggle('hide', per !== 'desde'); if (per === 'desde' && !$('#ides', m.el).value) { const x = new Date(); if (x.getHours() < 23) x.setDate(x.getDate() - 1); x.setHours(23, 0, 0, 0); $('#ides', m.el).value = loc(Math.max(x.getTime(), +ev.inicio)); } prev2(); }
    const at = e.target.closest('[data-atajo]'); if (at) { const x = new Date(); if (at.dataset.atajo === 'noche') { if (x.getHours() < 23) x.setDate(x.getDate() - 1); x.setHours(23, 0, 0, 0); } else if (at.dataset.atajo === '6h') x.setTime(Date.now() - 6 * 3600000); else x.setHours(0, 0, 0, 0); $('#ides', m.el).value = loc(Math.max(x.getTime(), +ev.inicio)); $('#ihas', m.el).value = ''; prev2(); }
    if (e.target.closest('[data-xls]')) { const p = periodo(); if (p && !p.error && !p.vacio && datos.excel) datos.excel(p.ev, p.datos); }
    const d = e.target.closest('[data-d]'); if (d) { dest = d.dataset.d; $$('#idest .chip', m.el).forEach(x => x.classList.toggle('on', x === d)); }
    const f = e.target.closest('[data-fondo]'); if (f) { fondo = f.dataset.fondo; $$('[data-fondo]', m.el).forEach(x => x.classList.toggle('on', x === f)); }
  };
  const cm = $('#imap', m.el); if (cm) cm.onchange = () => $('#ifondo', m.el).classList.toggle('hide', !cm.checked);
  $('#igen', m.el).onclick = () => {
    const nom = $('#inom', m.el).value.trim();
    const mapa = !!$('#imap', m.el)?.checked;
    localStorage.setItem('etac_informe_dest', JSON.stringify({ dest, nom, mapa, fondo }));
    const op = { dest, nom, obs: $('#iobs', m.el).value.trim(), anexo: $('#ianx', m.el).checked, bitacora: $('#ibit', m.el).checked, mapa, fondo };
    const p = periodo();
    if (p?.error) { toast(p.error, 'err'); return; }
    if (p?.vacio) { toast('No hay nadie presente ahora.', 'err'); return; }
    m.close(); imprimir(p ? htmlInforme(c, p.ev, p.datos, op) : htmlInforme(c, ev, datos, op));
  };
}

function htmlInforme(c, ev, { regs, reps, asig, movEst, est = {}, capas = [], equipo = [], bitacora, dotaciones }, op) {
  const { st, baseNombre } = c;
  const guardiaDe = id => st.pmap[id]?.guardia || '';
  const R = resumenEvento(ev, regs, reps, asig, guardiaDe, est);
  const des = ev.categoria === 'despliegue';
  const hasta = ev.cierre || new Date();
  const abierto = ev.estado === 'abierto';
  const nb = Object.keys(R.porBase).length;
  const movs = dotaciones.filter(d => d.id !== '-');
  const nrep = reps.length;
  const urg = reps.filter(r => r.tipo === 'urgente');
  const primeros = regs.slice().sort((a, b) => a.hora - b.hora);
  const t50 = primeros.length ? primeros[Math.ceil(primeros.length / 2) - 1].hora : null;
  const baseMax = Object.entries(R.porBase).sort((a, b) => b[1] - a[1])[0];

  // Resumen narrativo armado con los datos
  const parr = [];
  if (des) {
    const nRel = Object.keys(R.relevos || {}).length, siguen = regs.filter(r => abierto && enDespliegue(r, est)).length;
    parr.push(`El ${fechaLarga(new Date(ev.salida + 'T12:00'))} partió el contingente de ETAC rumbo a <b>${esc(ev.nombre)}</b>${ev.convoca ? `, convocado por ${esc(ev.convoca)}` : ''}, a cargo de <b>${esc(ev.responsable?.nombre || '—')}</b>, en representación de la Institución. ${abierto ? `Al día de hoy el despliegue continúa: lleva <b>${R.duracionDias} días</b> y siguen en el lugar <b>${siguen} efectivos</b>.` : `El despliegue finalizó el ${fechaLarga(ev.cierre)}, con una duración de <b>${R.duracionDias} días</b>.`}`);
    parr.push(`Participaron <b>${plural(R.total, 'efectivo')}</b> de ${plural(nb, 'base')}${movs.length ? ` con ${plural(movs.length, 'móvil', 'móviles')}` : ''}, organizados en <b>${plural(nRel, 'relevo')}</b>${(ev.recambios || []).length ? ` (${plural(ev.recambios.length, 'recambio')} de personal)` : ''}. Los días de cada efectivo se cuentan desde la salida de su base hasta su regreso (ver anexo).`);
  } else
  if (ev.citacion) parr.push(`El personal fue citado para el ${fechaLarga(ev.citacion)} a las <b>${hora(ev.citacion)} h</b>${primeros.length ? `; el primero se registró a las ${hora(primeros[0].hora)} h` : ''}${primeros.length && primeros.some(r => r.hora > ev.citacion) ? ` y ${primeros.filter(r => r.hora > ev.citacion).length} llegaron después de la hora de citación` : ''}. La duración del evento se cuenta desde la citación.`);
  parr.push(`El ${fechaLarga(ev.inicio)}, a las ${hora(ev.inicio)} h, la Base ${esc(ev.baseNombre)} abrió el evento <b>${esc(ev.tipo)} — ${esc(ev.nombre)}</b>${ev.apoyoUid ? `, abierto en apoyo por ${esc(ev.apoyoCargo || '')} de Base ${esc(ev.apoyoBaseNombre || '')}, ${esc(ev.apoyoNombre || '')}` : ev.creadoPor ? `, a cargo de ${esc(ev.creadoPor)}` : ''}. ${abierto ? `Al momento de este informe (${hora(new Date())} h) el operativo continúa <b>en curso</b>, con ${durTxt(R.duracionHoras)} de duración.` : `El evento se cerró a las ${hora(ev.cierre)} h${ev.cierre && fecha(ev.cierre) !== fecha(ev.inicio) ? ` del ${fecha(ev.cierre)}` : ''}, con una duración total de ${durTxt(R.duracionHoras)}.`}`);
  const nExt = regs.filter(r => r.externo).length;
  if (nExt) parr.push(`Colaboraron además <b>${plural(nExt, 'persona')} de otras instituciones</b> (${[...new Set(regs.filter(r => r.externo).map(r => r.institucion))].map(esc).join(', ')}).`);
  if (R.total && !des) parr.push(`Se presentaron <b>${plural(R.total, 'efectivo')}</b> de ${plural(nb, 'base')}${movs.length ? ` en <b>${plural(movs.length, 'móvil', 'móviles')}</b>` : ''}. ${baseMax ? `La base con mayor presencia fue ${esc(baseNombre(baseMax[0]))} (${baseMax[1]}). ` : ''}${t50 ? `La mitad del personal ya estaba registrado a las ${hora(t50)} h. ` : ''}`);
  if (nrep) parr.push(`Desde el terreno se recibieron <b>${plural(nrep, 'reporte')}</b>${R.pacientes ? `, con <b>${plural(R.pacientes, 'paciente atendido', 'pacientes atendidos')}</b>` : ''}${urg.length ? ` y <b style="color:#b91c1c">${plural(urg.length, 'urgencia')}</b>` : ''}. ${reps.filter(r => r.estado !== 'resuelto').length ? `Quedan ${reps.filter(r => r.estado !== 'resuelto').length} reportes sin resolver.` : 'Todos los reportes quedaron resueltos.'}`);
  else parr.push('No se recibieron reportes de campo durante el evento.');

  const kpis = des ? [[R.total, 'Efectivos'], [nb, 'Bases'], [Object.keys(R.relevos || {}).length, 'Relevos'], [R.duracionDias + ' días', 'Duración'],
    [regs.filter(r => abierto && enDespliegue(r, est)).length, abierto ? 'Siguen en el lugar' : 'Regresaron todos'], [movs.length, 'Móviles'], [nrep, 'Reportes'], [R.pacientes, 'Pacientes']]
    : [[R.total, 'Efectivos'], [nb, 'Bases'], [movs.length, 'Móviles'], [durTxt(R.duracionHoras), ev.parcial ? 'Período' : 'Duración'],
    [nrep, 'Reportes'], [R.pacientes, 'Pacientes'], [urg.length, 'Urgencias']];
  // Despliegue: relevos y días por base
  const tRel = des ? Object.keys(R.relevos || {}).map(Number).sort((a, b) => a - b).map(n => { const rs = regs.filter(r => relevoDe(r, ev) === n); const desde = n === 1 ? ev.salida : (ev.recambios || []).find(x => x.n === n)?.dia; return `<tr><td><b>Relevo ${n}</b></td><td>${fmtDia(desde)}</td><td style="text-align:right">${rs.length}</td><td>${new Set(rs.map(r => r.baseId)).size}</td><td style="text-align:right">${rs.filter(r => !abierto || !enDespliegue(r, est)).length}</td></tr>`; }).join('') : '';

  const maxB = Math.max(1, ...Object.values(R.porBase));
  const tBases = Object.entries(R.porBase).sort((a, b) => b[1] - a[1]).map(([b, n]) => `<tr><td>${esc(baseNombre(b))}</td><td style="text-align:right"><b>${n}</b></td><td>${Math.round(n / R.total * 100)}%</td><td>${barra(n, maxB)}</td></tr>`).join('');
  const tGuard = ['A', 'B', 'C'].filter(g => R.porGuardia[g]).map(g => `<tr><td>Guardia ${g}</td><td style="text-align:right"><b>${R.porGuardia[g]}</b></td></tr>`).join('');
  const EST = { operativo: 'Operativo', fuera_servicio: 'Fuera de servicio', en_base: 'Volvió a base' };
  const tMov = movs.map(d => { const ch = d.regs.find(r => r.chofer); return `<tr><td style="white-space:nowrap"><b>${esc(d.nombre)}</b>${st.mmap[d.id]?.tipo ? ' · ' + esc(st.mmap[d.id].tipo) : ''}</td><td>${ch ? esc(ch.nombre) : '—'}</td><td style="text-align:right">${d.regs.length}</td><td>${EST[movEst[d.id]?.estado || 'operativo']}</td></tr>`; }).join('');
  const sinMov = dotaciones.find(d => d.id === '-')?.regs.length || 0;
  // Tramos de los móviles (recambio de dotación en el lugar)
  const nomR = id => regs.find(r => r.id === id)?.nombre || '—';
  const kmT = v => v ? Number(v).toLocaleString('es-AR') : '';
  const conTramos = Object.entries(movEst || {}).filter(([k, x]) => k !== '-' && (x?.tramos || []).length);
  const tTram = conTramos.map(([k, x]) => x.tramos.map((t, i) => `<tr><td style="white-space:nowrap">${i === 0 ? `<b>${esc(x.nombre || st.mmap[k]?.nombre || 'Móvil')}</b>` : ''}</td><td style="white-space:nowrap">${i === 0 ? 'Ida' : 'Tramo ' + (i + 1)}</td><td style="white-space:nowrap">${fechaHora(new Date(t.ini))} → ${t.fin ? hora(new Date(t.fin)) : 'en curso'}</td><td>${t.chofer ? esc(nomR(t.chofer)) : '—'}</td><td>${(t.dot || []).map(p => esc(nomR(p))).join(', ')}</td><td style="white-space:nowrap">${[kmT(t.kmIni), kmT(t.kmFin)].filter(Boolean).join(' → ')}</td></tr>`).join('')).join('');
  const tSect = Object.entries(R.sectores).sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true })).map(([s, n]) => `<tr><td>${esc(s)}</td><td style="text-align:right"><b>${n}</b></td></tr>`).join('');
  const sinSect = R.total - Object.values(R.sectores).reduce((a, b) => a + b, 0);
  const tRep = TIPOS_REPORTE.filter(t => R.reportes[t.id]).map(t => `<tr><td>${esc(t.t)}</td><td style="text-align:right"><b>${R.reportes[t.id]}</b></td></tr>`).join('');
  const tTri = TRIAGE.filter(t => R.triage[t.id]).map(t => `<tr><td><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${t.c};margin-right:6px"></span>${t.t}</td><td style="text-align:right"><b>${R.triage[t.id]}</b></td></tr>`).join('');
  const destacados = reps.filter(r => r.tipo === 'urgente' || r.triage === 'rojo' || r.tipo === 'recursos').sort((a, b) => a.hora - b.hora).slice(0, 12);
  const crono = (bitacora || []).filter(b => op.bitacora && b.tipo !== 'llegada' && !esInterno(b)).slice(-30);

  const de = `${esc(st.user.nombre || st.user.email)} — ${esc(rolNombre(st.user.rol))}${st.user.baseId ? ' · Base ' + esc(baseNombre(st.user.baseId)) : ''}`;
  return `<div class="inf">
    ${des ? banda('Equipo Técnico de Acción ante Catástrofes · Informe ejecutivo de despliegue', `${esc(ev.tipo)} · ${esc(ev.nombre)}`, `En representación de ETAC · A cargo: ${esc(ev.responsable?.nombre || '—')} · Salida ${fmtDia(ev.salida)}${ev.cierre ? ' → regreso ' + fecha(ev.cierre) : ' · en curso'} · Código ${esc(ev.id)}`)
    : banda(`Equipo Técnico de Acción ante Catástrofes · Informe ejecutivo${ev.parcial ? ' · INFORME PARCIAL' : ''}`, `${esc(ev.tipo)} · ${esc(ev.nombre)}`, `Base que convoca: ${esc(ev.baseNombre)} · ${fechaHora(ev.inicio)}${ev.cierre ? ' → ' + fechaHora(ev.cierre) : ' · en curso'} · Código ${esc(ev.id)}`)}
    <div class="meta"><div><b>Para:</b> ${esc(op.dest)}${op.nom ? '<br>' + esc(op.nom) : ''}</div><div><b>De:</b> ${de}</div>
      <div><b>Fecha del informe:</b> ${fechaLarga(new Date())}, ${hora(new Date())} h</div><div><b>Estado:</b> ${abierto ? 'En curso (informe parcial)' : 'Cerrado'}</div>
      ${!des && ev.categoria !== 'capacitacion' && (ev.aCargo || []).length ? `<div style="grid-column:1/-1"><b>A cargo del operativo:</b> ${ev.aCargo.map(x => esc([x.cargo, x.nombre].filter(Boolean).join(' · '))).join(' / ')}${(ev.aCargoHist || []).length > 1 ? `<div style="font-size:10.5px;color:#555;margin-top:2px">Cambios: ${ev.aCargoHist.map(h => `${fecha(new Date(h.hora)).slice(0, 5)} ${hora(new Date(h.hora))} ${esc(h.texto)}`).join(' → ')}</div>` : ''}</div>` : ''}
      ${des ? `<div><b>Responsable a cargo:</b> ${esc(ev.responsable?.nombre || '—')}${ev.responsable?.cargo ? ' (' + esc(ev.responsable.cargo) + ')' : ''}</div><div><b>Convoca:</b> ${esc(ev.convoca || '—')}</div>` : ''}</div>
    ${ev.parcial ? `<div class="avoid" style="background:#eff6ff;border-left:4px solid #1d4ed8;padding:8px 12px;margin-top:10px;font-size:12px"><b>Informe parcial · Período:</b> ${fechaHora(new Date(ev.parcial.desde))} → ${ev.parcial.hasta ? fechaHora(new Date(ev.parcial.hasta)) : fechaHora(new Date()) + ' (en curso)'}${ev.parcial.presentes ? ' · sólo personal presente al generar el informe' : ''}<br><span style="color:#555">${abierto ? 'El operativo continúa abierto. ' : ''}Este informe incluye sólo el personal, los móviles y las novedades de ese período. Las horas son las trabajadas dentro del período.</span></div>` : ''}
    <h3>Resumen</h3>${parr.map(p => `<p>${p}</p>`).join('')}
    <div class="kpis">${kpis.map(([v, l]) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`).join('')}</div>
    <div class="cols avoid">
      <div><h3>Personal por base</h3><table><thead><tr><th>Base</th><th>Efect.</th><th>%</th><th></th></tr></thead><tbody>${tBases || '<tr><td colspan="4">Sin registros</td></tr>'}</tbody></table>
        ${tGuard ? `<h3>Por guardia</h3><table><thead><tr><th>Guardia</th><th>Efect.</th></tr></thead><tbody>${tGuard}</tbody></table>` : ''}</div>
      <div><h3>Sectores asignados</h3><table><thead><tr><th>Sector</th><th>Efect.</th></tr></thead><tbody>${tSect}<tr><td style="color:#666">Sin sector asignado</td><td style="text-align:right">${sinSect}</td></tr></tbody></table></div>
    </div>
    ${(() => { const ex = regs.filter(r => r.externo || r.conInstitucion); if (!ex.length) return ''; const g = {}; ex.forEach(r => { const k = r.institucion || 'Otra institución'; const d = g[k] = g[k] || { n: 0, deps: {} }; d.n++; const dep = r.dependencia || '—'; const x = d.deps[dep] = d.deps[dep] || { n: 0, etac: 0 }; x.n++; if (r.conInstitucion) x.etac++; });
      return `<div class="avoid"><h3>Apoyo de otras instituciones</h3><table><thead><tr><th>Institución</th><th>Cuartel / dependencia</th><th>Personas</th></tr></thead><tbody>${Object.entries(g).sort((a, b) => b[1].n - a[1].n).map(([k, d]) => Object.entries(d.deps).map(([dep, x], i) => `<tr><td>${i ? '' : `<b>${esc(k)}</b>`}</td><td>${esc(dep)}${x.etac ? ` <span style="color:#555">(${x.etac} personal de ETAC)</span>` : ''}</td><td style="text-align:right">${x.n}</td></tr>`).join('')).join('')}</tbody></table><div style="font-size:10.5px;color:#555;margin-top:3px">Total: ${ex.length} persona${ex.length === 1 ? '' : 's'} con otras instituciones${ex.some(r => r.conInstitucion) ? ` (${ex.filter(r => r.conInstitucion).length} son personal de ETAC que vino con esa institución y no suma a su ficha)` : ''}, además de ${regs.length - ex.length} efectivos de ETAC.</div></div>`; })()}
    ${des ? `<div class="avoid"><h3>Relevos</h3><table><thead><tr><th>Relevo</th><th>Desde</th><th>Efectivos</th><th>Bases</th><th>Regresaron</th></tr></thead><tbody>${tRel}</tbody></table></div>` : ''}
    ${movs.length ? `<div class="avoid"><h3>Móviles y dotaciones</h3><table><thead><tr><th>Móvil</th><th>Conductor (chofer)</th><th>Dotación</th><th>Estado</th></tr></thead><tbody>${tMov}</tbody></table><div style="font-size:10.5px;color:#555;margin-top:3px">Conductor (chofer): quien maneja el móvil. No indica a cargo de la dotación.</div>${sinMov ? `<div style="font-size:10.5px;color:#555;margin-top:3px">${plural(sinMov, 'efectivo llegó', 'efectivos llegaron')} sin móvil o por sus propios medios.</div>` : ''}</div>` : ''}
    ${tTram ? `<div class="avoid"><h3>Tramos de los móviles (recambio de dotación)</h3><table><thead><tr><th>Móvil</th><th>Tramo</th><th>Horario</th><th>Chofer</th><th>Dotación</th><th>Km</th></tr></thead><tbody>${tTram}</tbody></table></div>` : ''}
    ${nrep ? `<div class="cols avoid"><div><h3>Reportes de campo</h3><table><thead><tr><th>Tipo</th><th>Cant.</th></tr></thead><tbody>${tRep}</tbody></table></div>
      <div><h3>Pacientes por triage</h3><table><thead><tr><th>Triage</th><th>Pac.</th></tr></thead><tbody>${tTri || '<tr><td colspan="2">Sin pacientes</td></tr>'}</tbody></table></div></div>` : ''}
    ${destacados.length ? `<div class="avoid"><h3>Reportes destacados</h3><table><thead><tr><th>Hora</th><th>Tipo</th><th>Efectivo</th><th>Detalle</th><th>Resolución</th></tr></thead><tbody>${destacados.map(r => `<tr><td>${hora(r.hora)}</td><td>${esc(tipoRep(r.tipo).t)}${triageDe(r.triage) ? ' · ' + triageDe(r.triage).t : ''}</td><td>${esc(r.autorNombre)}</td><td>${esc(r.texto)}${r.lugar ? ' — ' + esc(r.lugar) : ''}</td><td>${r.estado === 'resuelto' ? 'Resuelto' : 'Pendiente'}${r.respuesta ? ': ' + esc(r.respuesta) : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${resumenEquipo(equipo).length ? (() => { const rq = resumenEquipo(equipo), fq = porEfectivo(enUso(equipo));
      return `<div class="avoid"><h3>Equipamiento</h3><table><thead><tr><th>Equipo</th><th>Entregados</th><th>Devueltos</th><th>Sin devolver</th></tr></thead><tbody>${rq.map(x => `<tr><td>${esc(x.tipo)}</td><td style="text-align:right">${x.entregados}</td><td style="text-align:right">${x.devueltos}</td><td style="text-align:right">${x.fuera ? `<b style="color:#b91c1c">${x.fuera}</b>` : '0'}</td></tr>`).join('')}</tbody></table>
        ${fq.length ? `<div style="font-size:11px;margin-top:6px"><b>${abierto ? 'Equipo afuera al generar el informe' : 'Quedaron sin devolver'}:</b> ${fq.map(f => `${esc(f.nombre)} (${f.items.map(x => esc(txtEq(x))).join(', ')})`).join(' · ')}</div>` : `<div style="font-size:11px;margin-top:6px;color:#555">Todo el equipo entregado fue devuelto.</div>`}</div>`; })() : ''}
    ${capas.length || (op.mapa && reps.some(r => r.geo)) ? (() => {
      const rec = capas.filter(cp => cp.km); const pts = capas.filter(cp => !cp.km);
      const numerados = op.mapa ? puntosDelInforme(capas, reps) : [];
      const porEf = {}; rec.forEach(cp => { const k = cp.efectivo?.nombre || 'Sin indicar'; porEf[k] = (porEf[k] || 0) + cp.km; });
      return `<div class="${op.mapa ? '' : 'avoid'}"><h3>${op.mapa ? 'Mapa del operativo: recorridos y puntos' : 'Recorridos y puntos cargados en el mapa'}</h3>
        ${rec.length ? `<table><thead><tr><th>Recorrido</th><th>Efectivo</th><th>Horario</th><th>Km</th></tr></thead><tbody>${rec.map(cp => `<tr><td><b>${esc(cp.nombre)}</b> <span style="color:#555">· ${esc(cp.tipoTxt || tipoCapa(cp.tipo).t)}</span></td><td>${esc(cp.efectivo?.nombre || '—')}</td><td>${cp.desde ? hora(new Date(cp.desde)) + (cp.hasta ? '–' + hora(new Date(cp.hasta)) : '') : '—'}</td><td style="text-align:right">${String(cp.km).replace('.', ',')}</td></tr>`).join('')}</tbody></table>
          <div style="font-size:10.5px;color:#555;margin-top:3px">Total recorrido: ${String(Math.round(rec.reduce((s, x) => s + x.km, 0) * 100) / 100).replace('.', ',')} km${Object.keys(porEf).length > 1 ? ' · ' + Object.entries(porEf).map(([k, v]) => `${esc(k)}: ${String(Math.round(v * 100) / 100).replace('.', ',')} km`).join(' · ') : ''}</div>` : ''}
        ${op.mapa ? mapasInforme(capas, numerados, op.fondo) + (numerados.length ? `<div style="font-size:11.5px;margin-top:10px"><b>Puntos marcados en los mapas</b></div>` + tablaPuntos(numerados) : '') : ''}
        ${!op.mapa && pts.length ? `<table style="margin-top:8px"><thead><tr><th>Hora</th><th>Tipo</th><th>Detalle</th><th>Efectivo / enviado por</th><th>Coordenadas</th></tr></thead><tbody>${pts.map(cp => { const p = featsDe(cp).find(f => f.t === 'punto') || featsDe(cp)[0]; const c0 = p?.c?.[0]; return `<tr><td>${cp.desde ? hora(new Date(cp.desde)) : '—'}</td><td>${esc(cp.tipoTxt || tipoCapa(cp.tipo).t)}</td><td>${esc(cp.nombre)}</td><td>${esc(cp.efectivo?.nombre || cp.enviadoPor || '—')}</td><td>${c0 ? c0[0].toFixed(5) + ', ' + c0[1].toFixed(5) : ''}</td></tr>`; }).join('')}</tbody></table>` : ''}</div>`;
    })() : ''}
    ${crono.length ? `<h3>Cronología</h3><table><thead><tr><th style="width:62px">Hora</th><th>Novedad</th></tr></thead><tbody>${crono.map(b => `<tr><td>${fecha(b.hora) !== fecha(ev.inicio) ? fecha(b.hora).slice(0, 5) + ' ' : ''}${hora(b.hora)}</td><td>${esc(b.texto)}${b.por ? ` <span style="color:#666">· ${esc(b.por)}</span>` : ''}</td></tr>`).join('')}</tbody></table>` : ''}
<div class="avoid">    <h3>Observaciones</h3><div class="obs">${op.obs ? esc(op.obs) : '<span style="color:#888">Sin observaciones.</span>'}</div>
    <div class="firmas"><div>${esc(st.user.nombre || '')}<br>${esc(rolNombre(st.user.rol))}</div><div>Recibido por<br>${esc(op.nom || op.dest)}</div></div>
    ${pie()}</div>
    ${op.anexo && regs.length ? `<div class="salto">${banda('Anexo · Listado del personal', `${esc(ev.nombre)}`, `${plural(R.total, 'efectivo')} · ${fechaHora(ev.inicio)}`)}
      ${des ? `<table style="margin-top:10px"><thead><tr><th>N°</th><th>Apellido y nombre</th><th>DNI</th><th>Base</th><th>Relevo</th><th>Salida</th><th>Regreso</th><th>Días</th></tr></thead>
      <tbody>${primeros.slice().sort((a, b) => relevoDe(a, ev) - relevoDe(b, ev) || a.nombre.localeCompare(b.nombre)).map((r, i) => { const pe = periodosDe(r, est); return `<tr><td>${i + 1}</td><td>${esc(r.nombre)}${r.id === ev.responsable?.pid ? ' (a cargo)' : ''}</td><td>${st.dni[r.id] ? fmtDni(st.dni[r.id]) : '***' + esc(st.pmap[r.id]?.dniFin || '')}</td><td>${esc(r.externo ? etiquetaInst(r) : baseNombre(r.baseId))}</td><td>${relevoDe(r, ev)}</td><td>${pe.map(x => fmtDia(x.salida)).join(' / ')}</td><td>${pe.map(x => x.regreso ? fmtDia(x.regreso) : 'sigue').join(' / ')}</td><td style="text-align:right"><b>${diasDe(r, est, hasta)}</b></td></tr>`; }).join('')}</tbody></table>${pie()}</div>` : conSalidas(est) && ev.categoria !== 'capacitacion' ? (() => { const finT = (ev.cierre || new Date()).getTime(); const fh = ms => fecha(new Date(ms)).slice(0, 5) + ' ' + hora(new Date(ms));
        return `<table style="margin-top:10px"><thead><tr><th>N°</th><th>Apellido y nombre</th><th>DNI</th><th>Base</th><th>Móvil</th><th>Ingreso → salida</th><th>Horas</th></tr></thead>
      <tbody>${primeros.slice().sort((a, b) => a.nombre.localeCompare(b.nombre)).map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.nombre)}${r.chofer ? ' <span style="color:#555">· conduce</span>' : ''}${r.conInstitucion ? ` <span style="color:#555">· con ${esc(etiquetaInst(r))}</span>` : ''}</td><td>${st.dni[r.id] ? fmtDni(st.dni[r.id]) : '***' + esc(st.pmap[r.id]?.dniFin || '')}</td><td>${esc(r.externo ? etiquetaInst(r) : baseNombre(r.baseId))}</td><td>${esc((r.movilNombre || '').replace(/^Móvil\s*/i, ''))}</td><td style="white-space:nowrap">${turnosDe(r, est).map(t => `${fh(t.desde)} → ${t.hasta ? hora(new Date(t.hasta)) : 'cierre'}`).join('<br>')}</td><td style="text-align:right"><b>${fmtHoras(horasDe(r, est, finT))}</b></td></tr>`).join('')}</tbody></table>${pie()}</div>`; })() : `<table style="margin-top:10px"><thead><tr><th>N°</th><th>Hora</th><th>Apellido y nombre</th><th>DNI</th><th>Base</th><th>Guardia</th><th>Móvil</th><th>Sector / tarea</th></tr></thead>
      <tbody>${primeros.map((r, i) => `<tr><td>${i + 1}</td><td>${hora(r.hora)}</td><td>${esc(r.nombre)}${r.chofer ? ' <span style="color:#555">· conduce el móvil</span>' : ''}${r.conInstitucion ? ` <span style="color:#555">· con ${esc(etiquetaInst(r))}</span>` : ''}</td><td>${st.dni[r.id] ? fmtDni(st.dni[r.id]) : '***' + esc(st.pmap[r.id]?.dniFin || '')}</td><td>${esc(r.externo ? etiquetaInst(r) : baseNombre(r.baseId))}</td><td>${esc(guardiaDe(r.id))}</td><td>${esc((r.movilNombre || '').replace(/^Móvil\s*/i, ''))}</td><td>${esc([asig[r.id]?.sector, asig[r.id]?.tarea].filter(Boolean).join(' · '))}</td></tr>`).join('')}</tbody></table>${pie()}</div>`}` : ''}
  </div>`;
}

/* =========================================================
   PARTE DIARIO DE UN DESPLIEGUE
   ========================================================= */
export function modalParteDiario(c, ev, datos) {
  const hoy = isoDia(new Date()); const fin = ev.cierre ? isoDia(ev.cierre) : hoy;
  const m = modal(`<h2>Parte diario</h2><div class="small muted mt8">Quiénes estaban en el lugar ese día, altas y regresos, novedades de la bitácora y reportes.</div>
    <label class="field"><span class="label">Día</span><input class="input" type="date" id="pdia" value="${fin}" min="${ev.salida}" max="${fin}"></label>
    <label class="field"><span class="label">Novedades del responsable <span class="muted2">(opcional)</span></span><textarea class="input" id="pobs" rows="3" maxlength="1500" placeholder="Ej: Se trabajó en el flanco derecho. Sin heridos."></textarea></label>
    <button class="btn red big block mt16" id="pgen">Generar parte</button>`);
  $('#pgen', m.el).onclick = () => { const d = $('#pdia', m.el).value; if (!d) return; const obs = $('#pobs', m.el).value.trim(); m.close(); imprimir(htmlParteDiario(c, ev, datos, d, obs)); };
}
function htmlParteDiario(c, ev, { regs, reps, est = {}, bitacora = [] }, dia, obs) {
  const { st, baseNombre } = c;
  const estaba = r => periodosDe(r, est).some(p => p.salida && p.salida <= dia && (!p.regreso || p.regreso >= dia));
  const pres = regs.filter(estaba).sort((a, b) => a.baseId.localeCompare(b.baseId) || a.nombre.localeCompare(b.nombre));
  const altas = regs.filter(r => periodosDe(r, est).some(p => p.salida === dia));
  const bajas = regs.filter(r => periodosDe(r, est).some(p => p.regreso === dia));
  const delDia = x => x.hora && isoDia(x.hora) === dia;
  const nov = bitacora.filter(b => delDia(b) && b.tipo !== 'llegada' && !esInterno(b));
  const rps = reps.filter(delDia);
  const porBase = {}; pres.forEach(r => porBase[r.baseId] = (porBase[r.baseId] || 0) + 1);
  const nDia = diasEntre(ev.salida, dia);
  const lista = (l) => l.length ? l.map(r => `${esc(r.nombre)} (${esc(baseNombre(r.baseId))})`).join(', ') : '—';
  return `<div class="inf">
    ${banda('Despliegue ETAC · Parte diario', `Día ${nDia} · ${fechaLarga(new Date(dia + 'T12:00'))}`, `${esc(ev.tipo)} · ${esc(ev.nombre)} · A cargo: ${esc(ev.responsable?.nombre || '—')}`)}
    <div class="kpis">${[[pres.length, 'En el lugar'], [Object.keys(porBase).length, 'Bases'], [altas.length, 'Salieron de base'], [bajas.length, 'Regresaron'], [rps.length, 'Reportes'], [rps.filter(r => r.tipo === 'atencion').reduce((t, r) => t + (Number(r.pacientes) || 1), 0), 'Pacientes'], [rps.filter(r => r.tipo === 'urgente').length, 'Urgencias'], [nov.length, 'Novedades']].map(([v, l]) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`).join('')}</div>
    <h3>Novedades del día</h3><div class="obs">${obs ? esc(obs) : '<span style="color:#888">Sin novedades escritas por el responsable.</span>'}</div>
    ${nov.length ? `<table style="margin-top:8px"><thead><tr><th style="width:56px">Hora</th><th>Bitácora</th></tr></thead><tbody>${nov.map(b => `<tr><td>${hora(b.hora)}</td><td>${esc(b.texto)}${b.por ? ` <span style="color:#666">· ${esc(b.por)}</span>` : ''}</td></tr>`).join('')}</tbody></table>` : ''}
    <h3>Movimientos de personal</h3><p><b>Salieron de su base:</b> ${lista(altas)}</p><p><b>Regresaron:</b> ${lista(bajas)}</p>
    ${rps.length ? `<h3>Reportes de campo</h3><table><thead><tr><th>Hora</th><th>Tipo</th><th>Efectivo</th><th>Detalle</th></tr></thead><tbody>${rps.map(r => `<tr><td>${hora(r.hora)}</td><td>${esc(tipoRep(r.tipo).t)}${triageDe(r.triage) ? ' · ' + triageDe(r.triage).t : ''}</td><td>${esc(r.autorNombre)}</td><td>${esc(r.texto)}</td></tr>`).join('')}</tbody></table>` : ''}
    <h3>Personal en el lugar (${pres.length})</h3>
    <table><thead><tr><th>N°</th><th>Apellido y nombre</th><th>Base</th><th>Relevo</th><th>Salió</th><th>Día n°</th></tr></thead><tbody>${pres.map((r, i) => { const p = periodosDe(r, est).find(x => x.salida <= dia && (!x.regreso || x.regreso >= dia)); return `<tr><td>${i + 1}</td><td>${esc(r.nombre)}${r.id === ev.responsable?.pid ? ' (a cargo)' : ''}</td><td>${esc(baseNombre(r.baseId))}</td><td>${relevoDe(r, ev)}</td><td>${fmtDia(p.salida)}</td><td>${diasEntre(p.salida, dia)}</td></tr>`; }).join('')}</tbody></table>
    <div class="avoid"><div class="firmas" style="margin-top:34px"><div>${esc(ev.responsable?.nombre || '')}<br>Responsable a cargo</div><div>Dirección ETAC</div></div>
    ${pie()}</div></div>`;
}

/* =========================================================
   CAPACITACIONES: LISTA DE ASISTENCIA Y CONSTANCIAS
   ========================================================= */
export function imprimirAsistencia(c, ev, regs) {
  const { st, baseNombre } = c;
  const l = regs.slice().sort((a, b) => a.nombre.localeCompare(b.nombre));
  imprimir(`<div class="inf">
    ${banda('Capacitación · Lista de asistencia', esc(ev.nombre), `Instructor/a: ${esc(ev.instructor || '—')}${ev.lugar ? ' · ' + esc(ev.lugar) : ''} · ${fechaLarga(ev.citacion || ev.inicio)}${ev.horas ? ' · ' + n1(ev.horas) + ' h' : ''}`)}
    <div class="meta"><div><b>Base que organiza:</b> ${esc(ev.baseNombre)}</div><div><b>Asistentes:</b> ${l.length}</div></div>
    <table><thead><tr><th style="width:28px">N°</th><th>Apellido y nombre</th><th>DNI</th><th>Base</th><th>Guardia</th><th>Llegada</th><th style="width:140px">Firma</th></tr></thead>
    <tbody>${l.map((r, i) => `<tr style="height:28px"><td>${i + 1}</td><td>${esc(r.nombre)}</td><td>${st.dni[r.id] ? fmtDni(st.dni[r.id]) : '***' + esc(st.pmap[r.id]?.dniFin || '')}</td><td>${esc(r.externo ? etiquetaInst(r) : baseNombre(r.baseId))}</td><td>${esc(st.pmap[r.id]?.guardia || '')}</td><td>${hora(r.hora)}</td><td></td></tr>`).join('')}</tbody></table>
    <div class="firmas"><div>${esc(ev.instructor || '')}<br>Instructor/a</div><div>Jefe de Base ${esc(ev.baseNombre)}</div></div>
    ${pie()}</div>`);
}

export function modalConstancias(c, ev, regs) {
  const { st, baseNombre } = c;
  const l = regs.slice().sort((a, b) => a.nombre.localeCompare(b.nombre));
  if (!l.length) return toast('Todavía no hay asistentes registrados.', 'err');
  const sel = new Set(l.map(r => r.id));
  const m = modal(`<h2>Constancias de asistencia</h2><div class="small muted mt8">Una página por efectivo, con nombre, DNI, tema, instructor, fecha y carga horaria.</div>
    ${ev.estado === 'abierto' ? '<div class="small mt12" style="color:#fcd34d">La capacitación sigue abierta. Si alguien llega tarde, volvé a imprimir su constancia después.</div>' : ''}
    <div class="row mt16"><button class="small" data-todos style="text-decoration:underline">Marcar / desmarcar todos</button><span class="small muted right" id="ccnt"></span></div>
    <div class="card list mt8" style="max-height:340px;overflow:auto">${l.map(r => `<label class="item" style="padding:9px 12px;cursor:pointer"><input type="checkbox" data-c="${r.id}" checked><div class="grow"><b>${esc(r.nombre)}</b><div class="xs muted">${esc(r.externo ? etiquetaInst(r) : 'Base ' + baseNombre(r.baseId))}</div></div></label>`).join('')}</div>
    <button class="btn red big block mt16" id="cimp"></button>`);
  const cnt = () => { $('#ccnt', m.el).textContent = `${sel.size} de ${l.length}`; $('#cimp', m.el).textContent = `Imprimir ${sel.size} constancia${sel.size === 1 ? '' : 's'}`; $('#cimp', m.el).disabled = !sel.size; };
  cnt();
  m.el.onchange = e => { const cb = e.target.closest('[data-c]'); if (cb) { cb.checked ? sel.add(cb.dataset.c) : sel.delete(cb.dataset.c); cnt(); } };
  m.el.onclick = e => { if (e.target.closest('[data-todos]')) { const todos = sel.size !== l.length; $$('[data-c]', m.el).forEach(cb => { cb.checked = todos; todos ? sel.add(cb.dataset.c) : sel.delete(cb.dataset.c); }); cnt(); } };
  $('#cimp', m.el).onclick = () => {
    m.close();
    imprimirConstancias(ev, l.filter(r => sel.has(r.id)).map(r => ({ id: r.id, nombre: r.nombre, dni: st.dni[r.id] ? fmtDni(st.dni[r.id]) : '', baseNombre: baseNombre(r.baseId), institucion: r.externo ? etiquetaInst(r) : '' })));
  };
}

// lista: [{id, nombre, dni, baseNombre}] · también se usa desde el celular del efectivo
export function imprimirConstancias(ev, lista) {
  const horas = Number(ev.horas) || Math.max(0.5, Math.round(((ev.cierre || new Date()) - ev.inicio) / 1800000) / 2);
  imprimir(lista.map(p => `<div class="cons"><div class="marco"></div>
    <div class="logos"><img src="assets/etac.png" alt="ETAC"><div style="text-align:center;font-size:11px;color:${AZUL};font-weight:700;letter-spacing:.12em">EQUIPO TÉCNICO DE ACCIÓN ANTE CATÁSTROFES<br>BASE ${esc((ev.baseNombre || '').toUpperCase())}</div><img src="assets/jmm.png" alt="JMM" style="height:44px"></div>
    <h1>CONSTANCIA</h1><div class="sub">DE ASISTENCIA A CAPACITACIÓN</div>
    <div class="txt">Por medio de la presente se deja constancia de que</div>
    <div class="nom">${esc(p.nombre)}</div>
    <div style="text-align:center;font-size:14px;color:#333">${p.dni ? 'DNI ' + esc(p.dni) + ' · ' : ''}${p.institucion ? esc(p.institucion) : 'Base ' + esc(p.baseNombre || '')}</div>
    <div class="txt" style="margin-top:28px">asistió a la capacitación <b>“${esc(ev.nombre)}”</b>, dictada por <b>${esc(ev.instructor || '—')}</b>${ev.lugar ? `, en ${esc(ev.lugar)}` : ''}, el día <b>${fechaLarga(ev.citacion || ev.inicio)}</b>, con una carga horaria de <b>${n1(horas)} hora${horas === 1 ? '' : 's'}</b>.</div>
    <div class="txt" style="margin-top:18px">Se extiende la presente a los fines que el interesado/a estime corresponder.</div>
    <div class="firmas"><div>${esc(ev.instructor || '')}<br>Instructor/a</div><div>Jefe de Base<br>${esc(ev.baseNombre || '')}</div></div>
    <div class="cod">Código de verificación ${esc(ev.id)}-${esc(String(p.id || '').slice(-6).toUpperCase())} · Sistema de Registro de Personal ETAC · JMM Gestiones y Tecnologías</div>
  </div>`).join(''));
}

// Para otros módulos (estadísticas): imprime HTML con el estilo de los informes
export const imprimirHTML = html => imprimir(html);
