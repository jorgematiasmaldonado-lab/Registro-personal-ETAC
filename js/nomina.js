// Nómina para autoridades: documento oficial que se eleva cuando ETAC se despliega a otra provincia.
// Una nómina por relevo (salida y cada recambio), con el membrete del Ministerio de Seguridad.
// Los datos de salud (grupo y factor, alergias) sólo los ve la Mesa: nunca van al registro común.
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import { $, $$, esc, fmtDni, fecha, fechaHora, modal, toast, confirmar, isoDia, relevoDe, errorMsg } from './util.js';
import { imprimirHTML } from './informes.js';

export const GRUPOS_SANGRE = ['0+', '0-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
const CLAVE_CONTACTO = 'etac_nomina_contacto';

const ddmmaaaa = iso => { if (!iso) return ''; const [a, m, d] = iso.split('-'); return `${d} / ${m} /${a}`; };
const miles = v => { const n = String(v || '').replace(/\D/g, ''); return n ? Number(n).toLocaleString('es-AR') : ''; };
const nombreRelevo = n => n <= 1 ? 'Salida' : `Recambio ${n - 1}`;
const fechaRelevo = (ev, n) => n <= 1 ? (ev.salida || isoDia(new Date())) : ((ev.recambios || []).find(r => r.n === n)?.dia || isoDia(new Date()));
const incidenteDe = ev => /incend|iiff|forestal/i.test(`${ev.tipo} ${ev.nombre}`) ? 'IIFF' : (ev.tipo || '');
const leerContactos = () => { try { return JSON.parse(localStorage.getItem(CLAVE_CONTACTO) || '{}'); } catch { return {}; } };
const guardarContacto = (k, v) => { try { const c = leerContactos(); c[k] = v; localStorage.setItem(CLAVE_CONTACTO, JSON.stringify(c)); } catch {} };

/* =========================================================
   LISTA DE NÓMINAS DEL DESPLIEGUE (historial)
   ========================================================= */
export function modalNominas(c, ev, datos) {
  const { db } = c;
  let nominas = [], un = null;
  const m = modal(`<h2>Nómina para autoridades</h2>
    <div class="small muted mt8">Documento oficial del despliegue, con el membrete del Ministerio de Seguridad. Se arma una nómina por relevo: la salida y cada recambio. Queda guardada para volver a descargarla.</div>
    <div id="nmlist" class="mt16"><div class="spinner"></div></div>
    <div class="label mt16">Nueva nómina</div>
    <div class="row wrap mt8" style="gap:8px" id="nmnuevas"></div>`, { wide: true, onClose: () => un && un() });
  un = db.watchNominas(ev.id, l => { nominas = l.sort((a, b) => (a.relevo || 0) - (b.relevo || 0) || (a.creado || 0) - (b.creado || 0)); pintar(); }, e => { $('#nmlist', m.el).innerHTML = `<div class="small" style="color:#f87171">${esc(errorMsg(e))}</div>`; });
  function pintar() {
    const total = ev.relevo || 1;
    $('#nmlist', m.el).innerHTML = nominas.length ? `<div class="card list">${nominas.map(n => `<div class="item" style="padding:10px 12px;gap:10px;flex-wrap:wrap">
        <div style="flex:1;min-width:180px"><b>${esc(n.titulo || nombreRelevo(n.relevo))}</b><div class="xs muted">${esc(ddmmaaaa(n.fecha))} · ${n.personal?.length || 0} efectivos · ${n.moviles?.length || 0} móviles${n.act ? ' · actualizada ' + fechaHora(n.act) : ''}</div></div>
        <button class="btn sm" data-nmdl="${n.id}" style="background:#1d4ed8;border-color:#1d4ed8">Descargar PDF</button>
        <button class="btn ghost sm" data-nmed="${n.id}">Editar</button>
        <button class="iconbtn" data-nmbo="${n.id}" title="Borrar">🗑</button></div>`).join('')}</div>`
      : '<div class="small muted">Todavía no hay nóminas guardadas en este despliegue.</div>';
    $('#nmnuevas', m.el).innerHTML = Array.from({ length: total }, (_, i) => i + 1).map(n => `<button class="chip" data-nmnew="${n}" style="padding:8px 14px">+ ${nombreRelevo(n)} <span class="muted2">· relevo ${n}</span></button>`).join('');
  }
  m.el.addEventListener('click', async e => {
    const nw = e.target.closest('[data-nmnew]'); if (nw) return formNomina(c, ev, datos, { relevo: +nw.dataset.nmnew });
    const ed = e.target.closest('[data-nmed]'); if (ed) return formNomina(c, ev, datos, nominas.find(n => n.id === ed.dataset.nmed));
    const dl = e.target.closest('[data-nmdl]'); if (dl) return imprimirNomina(nominas.find(n => n.id === dl.dataset.nmdl));
    const bo = e.target.closest('[data-nmbo]');
    if (bo) { const n = nominas.find(x => x.id === bo.dataset.nmbo); if (await confirmar(`¿Borrar la nómina “${esc(n.titulo || '')}”?`, { ok: 'Borrar', peligro: true })) { try { await db.borrarNomina(ev.id, n.id); toast('Nómina borrada', 'info'); } catch (er) { toast(esc(errorMsg(er)), 'err'); } } }
  });
}

/* =========================================================
   FORMULARIO: ARMAR O EDITAR UNA NÓMINA
   ========================================================= */
function formNomina(c, ev, { regs, est, movEst = {} }, previa) {
  const { st, db, baseNombre, puedeSalud } = c;
  const relevo = previa.relevo || 1;
  const salud = st.salud || {};
  // Personal propuesto: los del relevo (o lo que ya estaba guardado)
  const filaDe = r => { const s = salud[r.id] || {}; return { pid: r.id, nombre: r.nombre, dni: st.dni?.[r.id] || '', gs: s.gs || '', alergias: s.alergias || '', baseId: r.baseId || '' }; };
  const guardadas = Object.fromEntries((previa.personal || []).map(p => [p.pid, p]));
  const resp = ev.responsable?.pid;
  const todos = regs.slice().sort((a, b) => (b.id === resp) - (a.id === resp) || (relevoDe(a, ev) === relevo ? 0 : 1) - (relevoDe(b, ev) === relevo ? 0 : 1) || a.nombre.localeCompare(b.nombre));
  const filas = todos.map(r => ({ ...filaDe(r), ...(guardadas[r.id] || {}) }));
  (previa.personal || []).forEach(p => { if (!filas.some(f => f.pid === p.pid)) filas.push({ ...p }); });
  const sel = new Set(previa.id ? (previa.personal || []).map(p => p.pid) : todos.filter(r => relevoDe(r, ev) === relevo || r.id === resp).map(r => r.id));
  // Móviles: los de las dotaciones del personal tildado, con datos del padrón de móviles
  const movDe = id => { const mv = st.mmap?.[id] || {}; const r = regs.find(x => x.movilId === id); const tr = (movEst[id]?.tramos || []).filter(t => t.ini <= (Date.parse(previa.fecha || '') || Infinity) + 86400000); const kmT = (tr.at(-1) || movEst[id]?.tramos?.[0])?.kmIni || ''; return { mid: id, interno: (mv.nombre || r?.movilNombre || '').replace(/^Móvil\s*/i, ''), dominio: mv.patente || '', modelo: mv.modelo || '', km: kmT, base: baseNombre(mv.baseId || r?.baseId) }; };
  const movGuard = Object.fromEntries((previa.moviles || []).map(x => [x.mid, x]));
  const idsMov = [...new Set(regs.map(r => r.movilId).filter(id => id && id !== '-'))];
  const movs = idsMov.map(id => ({ ...movDe(id), ...(movGuard[id] || {}) }));
  (previa.moviles || []).forEach(x => { if (!movs.some(y => y.mid === x.mid)) movs.push({ ...x }); });
  const movSel = new Set(previa.id ? (previa.moviles || []).map(x => x.mid) : idsMov.filter(id => regs.some(r => r.movilId === id && sel.has(r.id))));
  // Encabezado y contacto de quien va a cargo
  const aCargoTxt = previa.aCargo ?? [ev.responsable?.cargo, ev.responsable?.nombre].filter(Boolean).join(' ').toUpperCase();
  const cont = leerContactos()[aCargoTxt] || {};
  const v = (k, def) => esc(previa[k] ?? def ?? '');

  const m = modal(`<h2>${previa.id ? 'Editar nómina' : 'Nueva nómina'} · relevo ${relevo}</h2>
    <div class="row wrap" style="gap:12px;align-items:flex-start">
      <label class="field" style="flex:2 1 220px"><span class="label">Contingente</span><input class="input" id="nmtit" maxlength="40" value="${v('titulo', nombreRelevo(relevo))}"></label>
      <label class="field" style="flex:1 1 150px"><span class="label">Fecha</span><input class="input" type="date" id="nmfec" value="${v('fecha', fechaRelevo(ev, relevo))}"></label></div>
    <div class="row wrap" style="gap:12px;align-items:flex-start">
      <label class="field" style="flex:1 1 150px"><span class="label">Incidente</span><input class="input" id="nminc" maxlength="40" value="${v('incidente', incidenteDe(ev))}"></label>
      <label class="field" style="flex:2 1 220px"><span class="label">Lugar</span><input class="input" id="nmlug" maxlength="80" value="${v('lugar', ev.lugar || ev.nombre)}"></label></div>
    <div class="row wrap" style="gap:12px;align-items:flex-start">
      <label class="field" style="flex:2 1 220px"><span class="label">A cargo</span><input class="input" id="nmacg" maxlength="80" value="${esc(aCargoTxt)}" placeholder="DIRECTOR ETAC NOMBRE APELLIDO"></label>
      <label class="field" style="flex:1 1 150px"><span class="label">Teléfono</span><input class="input" id="nmtel" inputmode="tel" maxlength="30" value="${v('telefono', cont.telefono)}"></label></div>
    <div class="row wrap" style="gap:12px;align-items:flex-start">
      <label class="field" style="flex:2 1 220px"><span class="label">Firma: nombre</span><input class="input" id="nmfnom" maxlength="60" value="${v('firmaNombre', cont.firmaNombre || ev.responsable?.nombre)}"></label>
      <label class="field" style="flex:2 1 220px"><span class="label">Firma: cargo</span><input class="input" id="nmfcar" maxlength="60" value="${v('firmaCargo', cont.firmaCargo || ev.responsable?.cargo)}"></label>
      <label class="field" style="flex:2 1 220px"><span class="label">Mail</span><input class="input" id="nmmail" type="email" maxlength="80" value="${v('mail', cont.mail)}"></label></div>

    <div class="row mt16" style="gap:8px"><b>Nómina de personal</b><span class="small muted" id="nmcnt"></span><button class="small right" data-nmtodos style="text-decoration:underline">Marcar / desmarcar todos</button></div>
    <div class="xs muted mt8">Grupo y factor y alergias vienen del padrón. Si falta alguno, completalo acá. ${'Lo que cargues queda también en el padrón cuando tenés permiso sobre esa base.'}</div>
    <div class="card mt8" style="max-height:330px;overflow:auto"><table class="nmtab" style="width:100%"><thead><tr><th></th><th>Apellido y nombre</th><th>DNI</th><th>GS y RH</th><th>Alérgico</th></tr></thead><tbody>
      ${filas.map((f, i) => `<tr data-fila="${i}"><td><input type="checkbox" data-nmp="${i}" ${sel.has(f.pid) ? 'checked' : ''} style="width:18px;height:18px"></td>
        <td><div class="b small">${esc(f.nombre)}</div><div class="xs muted">${esc(baseNombre(f.baseId))} · relevo ${(() => { const r = regs.find(x => x.id === f.pid); return r ? relevoDe(r, ev) : '—'; })()}</div></td>
        <td><input class="input" data-k="dni" value="${esc(f.dni ? fmtDni(f.dni) : '')}" inputmode="numeric" style="width:118px;padding:6px 8px;font-size:13px"></td>
        <td><select class="input" data-k="gs" style="width:82px;padding:6px 8px;font-size:13px"><option value="">—</option>${GRUPOS_SANGRE.map(g => `<option ${f.gs === g ? 'selected' : ''}>${g}</option>`).join('')}</select></td>
        <td><input class="input" data-k="alergias" value="${esc(f.alergias)}" placeholder="NO" maxlength="120" style="min-width:140px;padding:6px 8px;font-size:13px"></td></tr>`).join('') || '<tr><td colspan="5" class="muted" style="padding:16px">No hay personal registrado.</td></tr>'}
    </tbody></table></div>
    <div id="nmfalta" class="small mt8"></div>

    <div class="row mt16" style="gap:8px"><b>Móviles</b><span class="small muted">Kilómetros opcionales</span></div>
    <div class="card mt8" style="overflow:auto"><table class="nmtab" style="width:100%"><thead><tr><th></th><th>Interno</th><th>Dominio</th><th>Modelo</th><th>Km</th><th>Base</th></tr></thead><tbody>
      ${movs.map((x, i) => `<tr data-mov="${i}"><td><input type="checkbox" data-nmm="${i}" ${movSel.has(x.mid) ? 'checked' : ''} style="width:18px;height:18px"></td>
        <td class="b small">${esc(x.interno)}</td>
        <td><input class="input" data-k="dominio" value="${esc(x.dominio)}" maxlength="12" style="width:100px;padding:6px 8px;font-size:13px;text-transform:uppercase"></td>
        <td><input class="input" data-k="modelo" value="${esc(x.modelo)}" maxlength="40" placeholder="TOYOTA HILUX" style="width:150px;padding:6px 8px;font-size:13px;text-transform:uppercase"></td>
        <td><input class="input" data-k="km" value="${esc(x.km)}" inputmode="numeric" maxlength="9" style="width:90px;padding:6px 8px;font-size:13px"></td>
        <td class="small">${esc(x.base)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted" style="padding:16px">No hay móviles en este despliegue.</td></tr>'}
    </tbody></table></div>
    <div id="nmerr" class="small mt12" style="color:#f87171"></div>
    <button class="btn red big block mt16" id="nmok">Guardar y descargar PDF</button>`, { wide: true });

  const leerFila = i => { const tr = $(`[data-fila="${i}"]`, m.el); return { ...filas[i], dni: String($('[data-k=dni]', tr).value).replace(/\D/g, ''), gs: $('[data-k=gs]', tr).value, alergias: $('[data-k=alergias]', tr).value.trim() }; };
  const leerMov = i => { const tr = $(`[data-mov="${i}"]`, m.el); return { ...movs[i], dominio: $('[data-k=dominio]', tr).value.trim().toUpperCase(), modelo: $('[data-k=modelo]', tr).value.trim().toUpperCase(), km: String($('[data-k=km]', tr).value).replace(/\D/g, '') }; };
  const marcados = () => filas.map((f, i) => i).filter(i => $(`[data-nmp="${i}"]`, m.el)?.checked);
  function contar() {
    const ix = marcados(); $('#nmcnt', m.el).textContent = `${ix.length} de ${filas.length}`;
    const faltan = ix.map(leerFila).filter(f => !f.gs || !f.dni);
    $('#nmfalta', m.el).innerHTML = faltan.length ? `<span style="color:#fcd34d">⚠ Falta DNI o grupo sanguíneo de ${faltan.length}: ${faltan.slice(0, 4).map(f => esc(f.nombre)).join(', ')}${faltan.length > 4 ? '…' : ''}</span>` : '<span style="color:#86efac">✓ Todos con DNI y grupo sanguíneo.</span>';
    $$('[data-fila]', m.el).forEach(tr => { const f = leerFila(+tr.dataset.fila); tr.style.background = $('[data-nmp]', tr).checked && (!f.gs || !f.dni) ? '#2a1f05' : ''; tr.style.opacity = $('[data-nmp]', tr).checked ? '1' : '.55'; });
  }
  contar();
  m.el.addEventListener('input', contar); m.el.addEventListener('change', contar);
  m.el.addEventListener('click', e => { if (e.target.closest('[data-nmtodos]')) { const t = marcados().length !== filas.length; $$('[data-nmp]', m.el).forEach(cb => cb.checked = t); contar(); } });

  $('#nmok', m.el).onclick = async () => {
    const personal = marcados().map(leerFila);
    if (!personal.length) return $('#nmerr', m.el).textContent = 'Tildá al menos un efectivo.';
    const moviles = movs.map((x, i) => i).filter(i => $(`[data-nmm="${i}"]`, m.el)?.checked).map(leerMov);
    const n = {
      id: previa.id, relevo, titulo: $('#nmtit', m.el).value.trim() || nombreRelevo(relevo), fecha: $('#nmfec', m.el).value,
      incidente: $('#nminc', m.el).value.trim(), lugar: $('#nmlug', m.el).value.trim(), aCargo: $('#nmacg', m.el).value.trim().toUpperCase(),
      telefono: $('#nmtel', m.el).value.trim(), mail: $('#nmmail', m.el).value.trim(), firmaNombre: $('#nmfnom', m.el).value.trim(), firmaCargo: $('#nmfcar', m.el).value.trim(),
      personal: personal.map(({ pid, nombre, dni, gs, alergias, baseId }) => ({ pid, nombre, dni, gs, alergias, baseId })),
      moviles: moviles.map(({ mid, interno, dominio, modelo, km, base }) => ({ mid, interno, dominio, modelo, km, base })),
    };
    const b = $('#nmok', m.el); b.disabled = true; b.textContent = 'Guardando…';
    try {
      await db.saveNomina(ev.id, n, st.user?.nombre);
      guardarContacto(n.aCargo, { telefono: n.telefono, mail: n.mail, firmaNombre: n.firmaNombre, firmaCargo: n.firmaCargo });
      // Lo corregido acá también queda en el padrón (sólo si tiene permiso sobre esa base y es del padrón)
      const cambios = personal.filter(p => st.pmap?.[p.pid] && puedeSalud(p.baseId) && (p.gs || p.alergias) && (p.gs !== (salud[p.pid]?.gs || '') || p.alergias !== (salud[p.pid]?.alergias || '')));
      if (cambios.length) { try { await db.importarSalud(cambios.map(p => ({ id: p.pid, gs: p.gs, alergias: p.alergias, baseId: p.baseId })), st.user?.nombre); } catch {} }
      // Modelo del móvil: también al padrón de móviles si tiene permiso
      for (const x of moviles) { const mv = st.mmap?.[x.mid]; if (mv && c.puedeBase(mv.baseId) && ((x.modelo && x.modelo !== (mv.modelo || '')) || (x.dominio && x.dominio !== (mv.patente || '')))) { try { await db.saveMovil({ ...mv, modelo: x.modelo || mv.modelo || '', patente: x.dominio || mv.patente || '' }); } catch {} } }
      m.close(); toast('Nómina guardada'); imprimirNomina(n);
    } catch (er) { $('#nmerr', m.el).textContent = errorMsg(er); b.disabled = false; b.textContent = 'Guardar y descargar PDF'; }
  };
}

/* =========================================================
   DOCUMENTO IMPRESO (igual al modelo oficial)
   ========================================================= */
const ESTILO_NOM = `<style>
  @page{size:A4;margin:0}
  #print .nom{position:relative;width:210mm;height:297mm;overflow:hidden;page-break-after:always;font-family:Calibri,Carlito,'Segoe UI',Arial,sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact;background:#fff}
  #print .nom:last-child{page-break-after:auto}
  #print .nom .fondo{position:absolute;inset:0;width:210mm;height:297mm}
  #print .nom .cuerpo{position:absolute;left:24.8mm;right:16.5mm;top:46mm}
  #print .nom .tit{font-weight:700;font-size:12pt;text-align:center;margin-left:8mm;letter-spacing:.01em}
  #print .nom .lin{display:flex;font-size:12pt;margin-top:6.6mm;white-space:nowrap}
  #print .nom .lin .lg{white-space:normal;min-width:0;flex:1}
  #print .nom .lin b{font-weight:700}
  #print .nom .lin .u{text-decoration:underline;text-underline-offset:1.5px}
  #print .nom table{border-collapse:collapse;width:100%}
  #print .nom .tp{margin-top:3.6mm}
  #print .nom .tp td,#print .nom .tp th{border:.75pt solid #000;font-size:10.5pt;height:8.15mm;padding:0 2mm;text-align:center;vertical-align:middle}
  #print .nom .tp th{font-weight:700;height:7.6mm}
  #print .nom .tp td.nm{text-align:left}
  #print .nom .tp.comp td{height:6.4mm;font-size:10pt}
  #print .nom .tm{margin:7.6mm 0 0 5.7mm;width:calc(100% - 5.7mm)}
  #print .nom .tm td,#print .nom .tm th{border:.75pt solid #000;font-size:10pt;height:4.9mm;padding:0 1.5mm;text-align:center;vertical-align:middle}
  #print .nom .tm th{font-weight:700}
  #print .nom .firma{position:absolute;left:0;right:0;text-align:center}
  #print .nom .firma .raya{width:62mm;margin:0 auto;border-top:.75pt solid #000;padding-top:1.2mm;font-family:'Times New Roman',Times,serif;font-size:11pt;line-height:1.25}
  #print .nom .firma .mail{margin-top:6mm;font-size:11pt;color:#00f;text-decoration:underline}
  #print .nom .firma .tel{font-size:11pt}
  #print .nom .pie{position:absolute;left:0;width:210mm;text-align:center}
  #print .nom .pie .p1{position:absolute;top:281mm;left:40.5mm;width:137.8mm;font:italic 700 8.2pt Arial,sans-serif;color:#073763;white-space:nowrap}
  #print .nom .pie .p2{position:absolute;top:288.6mm;left:40mm;width:138mm;font:6.3pt Arial,sans-serif;color:#1155cc;white-space:nowrap}
  #print .nom .cont{font-size:9pt;font-style:italic;text-align:right;margin-top:1mm}
</style>`;

function paginas(n) {
  const per = n.personal || [], mov = n.moviles || [];
  const alto = 276 - 46;                      // área útil de la hoja (mm), desde el título hasta el pie
  const cab = 34, cabTabla = 15.8;            // encabezado de la primera hoja y de la tabla
  const hMov = mov.length ? 7.6 + 4.9 * (mov.length + 2) : 0;
  // Primero se intenta todo en una hoja, como el modelo; si no entra, filas más bajas y firma más cerca
  for (const [hFila, hFirma] of [[8.15, 60], [6.4, 60], [6.4, 44]]) {
    if (cab + cabTabla + per.length * hFila + hMov + hFirma <= alto) return { hojas: [{ primera: true, filas: per, desde: 0, fin: true }], comp: hFila < 8, firmaCorta: hFirma < 60 };
  }
  // Varias hojas: la nómina sigue en la hoja siguiente; móviles y firma al final
  const hFila = 6.4, hFirma = 44, hojas = []; let i = 0;
  while (i < per.length) {
    const primera = !hojas.length;
    const libre = alto - (primera ? cab : 0) - cabTabla;
    const resto = per.length - i;
    if (resto * hFila + hMov + hFirma <= libre) { hojas.push({ primera, filas: per.slice(i), desde: i, fin: true }); return { hojas, comp: true, firmaCorta: true }; }
    const k = Math.max(1, Math.min(resto, Math.floor((libre - 4) / hFila)));
    hojas.push({ primera, filas: per.slice(i, i + k), desde: i, fin: false }); i += k;
  }
  hojas.push({ primera: false, filas: [], desde: i, fin: true });
  return { hojas, comp: true, firmaCorta: true };
}

export function htmlNomina(n) {
  const { hojas, comp, firmaCorta } = paginas(n);
  const cabTabla = cont => `<table class="tp ${comp ? 'comp' : ''}"><colgroup><col style="width:6.4%"><col style="width:39.5%"><col style="width:19.4%"><col style="width:11.7%"><col style="width:23%"></colgroup>
    <tr><th colspan="5">NOMINA DE PERSONAL${cont ? ' (continuación)' : ''}</th></tr>
    <tr><th>N°</th><th>APELLIDO Y NOMBRE</th><th>DNI</th><th>GS Y RH</th><th>ALERGICO</th></tr>`;
  const fila = (p, k) => `<tr><td><b>${k + 1}</b></td><td class="nm">${esc(p.nombre)}</td><td>${p.dni ? esc(fmtDni(p.dni)) : ''}</td><td>${esc(p.gs || '')}</td><td>${esc(p.alergias || 'NO')}</td></tr>`;
  const moviles = () => (n.moviles || []).length ? `<table class="tm"><colgroup><col style="width:18%"><col style="width:18%"><col style="width:23%"><col style="width:18%"><col style="width:23%"></colgroup>
    <tr><th colspan="5">MOVILES</th></tr><tr><th>INTERNO</th><th>DOMINIO</th><th>MODELO</th><th>KILOMETROS</th><th>BASE</th></tr>
    ${n.moviles.map(x => `<tr><td>${esc(x.interno)}</td><td>${esc(x.dominio)}</td><td>${esc(x.modelo)}</td><td>${esc(miles(x.km))}</td><td>${esc(String(x.base || '').toUpperCase())}</td></tr>`).join('')}</table>` : '';
  const firma = () => `<div style="height:${firmaCorta ? 22 : 36}mm"></div><div class="firma" style="position:relative"><div class="raya">${esc(n.firmaNombre || '')}<br>${esc(n.firmaCargo || '')}</div>
    ${n.mail ? `<div class="mail">${esc(n.mail)}</div>` : ''}${n.telefono ? `<div class="tel">Tel: ${esc(n.telefono)}</div>` : ''}</div>`;
  const pie = `<div class="pie"><div class="p1">SECRETARÍA DE GESTIÓN DE RIESGO CLIMÁTICO, CATÁSTROFES Y PROTECCIÓN CIVIL</div>
    <div class="p2">Av. Ricchieri esq. Gob. Roca, Edif. Verde (Anexo 1) - Córdoba &nbsp;&nbsp;&nbsp; (0351) 44388 (0351) 4438843 - 443 8443</div></div>`;
  const total = hojas.length;
  return ESTILO_NOM + hojas.map((h, ix) => `<div class="nom"><img class="fondo" src="assets/membrete-cba.jpg" alt="">
    <div class="cuerpo">
      ${h.primera ? `<div class="tit">EQUIPO TECNICO DE ACCION ANTE CATASTROFES – PROVINCIA DE CORDOBA</div>
      <div class="lin" style="margin-left:16.5mm;gap:11mm"><span><b class="u">Fecha</b><b>:</b> ${esc(ddmmaaaa(n.fecha))}</span><span><b>Incidente:</b> ${esc(n.incidente)}</span><span class="lg"><b>Lugar:</b> ${esc(n.lugar)}</span></div>
      <div class="lin" style="justify-content:space-between;margin-left:3mm"><span><b>A CARGO:</b> ${esc(n.aCargo)}</span>${n.telefono ? `<span><b>TELEFONO:</b> ${esc(n.telefono)}</span>` : ''}</div>` : ''}
      ${h.filas.length ? cabTabla(!h.primera) + h.filas.map((p, k) => fila(p, h.desde + k)).join('') + '</table>' : ''}
      ${h.fin ? moviles() + firma() : ''}
      ${total > 1 ? `<div class="cont">Hoja ${ix + 1} de ${total}</div>` : ''}
    </div>${pie}</div>`).join('');
}

export function imprimirNomina(n) {
  if (!n) return;
  imprimirHTML(htmlNomina(n));
}
