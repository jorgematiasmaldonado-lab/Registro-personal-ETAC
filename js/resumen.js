// Resumen de un evento: se guarda al cerrarlo y alimenta las estadísticas
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import { diasDe, relevoDe, isoDia, diasEntre, horasDe } from './util.js';

const r1 = x => Math.round(x * 10) / 10;

// guardiaDe(pid) devuelve la guardia del padrón ('' si no tiene)
// estadia: sólo despliegues, {pid: {periodos:[{salida, regreso}]}}
// personas[pid] = [baseId, horas, guardia] y en despliegues además [.., días, relevo]
export function resumenEvento(ev, regs, reps = [], asig = {}, guardiaDe = () => '', estadia = {}) {
  const cap = ev.categoria === 'capacitacion', desp = ev.categoria === 'despliegue';
  let diasPersona = 0; const relevos = {};
  const fin = (ev.cierre || new Date()).getTime();
  // La duración se cuenta desde la citación (si hay) o desde que se abrió el evento
  const desde = ev.citacion && ev.citacion.getTime() < fin ? ev.citacion.getTime() : ev.inicio.getTime();
  const durEv = Math.max(0, (fin - desde) / 3600000);
  let conInst = 0;
  const personas = {}, porBase = {}, porGuardia = {}, moviles = {};
  let horasPersona = 0;
  for (const r of regs) {
    // Operativos: horas reales de cada turno (desde que se registró o reingresó hasta su salida, o el cierre)
    const h = cap ? (Number(ev.horas) || r1(durEv)) : desp ? 0 : horasDe(r, estadia, fin);
    const g = guardiaDe(r.id) || '';
    // Personal de ETAC que vino con otra institución: figura en el evento pero no suma a su ficha
    if (r.conInstitucion) { conInst++; porBase[r.baseId] = (porBase[r.baseId] || 0) + 1; if (g) porGuardia[g] = (porGuardia[g] || 0) + 1; continue; }
    personas[r.id] = [r.baseId || '', desp ? 0 : r1(h), g];
    if (desp) { const d = diasDe(r, estadia, ev.cierre || new Date()); const rv = relevoDe(r, ev); personas[r.id].push(d, rv); diasPersona += d; relevos[rv] = (relevos[rv] || 0) + 1; }
    porBase[r.baseId] = (porBase[r.baseId] || 0) + 1;
    if (g) porGuardia[g] = (porGuardia[g] || 0) + 1;
    if (!desp) horasPersona += h;
    if (r.movilId) { const m = moviles[r.movilId] || (moviles[r.movilId] = [r.movilNombre || r.movilId, 0]); m[1]++; }
  }
  const reportes = { atencion: 0, novedad: 0, recursos: 0, urgente: 0 }, triage = {};
  let pacientes = 0;
  for (const p of reps) {
    reportes[p.tipo] = (reportes[p.tipo] || 0) + 1;
    if (p.tipo === 'atencion') { const n = Number(p.pacientes) || 1; pacientes += n; if (p.triage) triage[p.triage] = (triage[p.triage] || 0) + n; }
  }
  const sectores = {};
  Object.values(asig).forEach(a => { if (a?.sector) sectores[a.sector] = (sectores[a.sector] || 0) + 1; });
  return {
    v: 1, categoria: ev.categoria || 'operativo', total: regs.length, duracionHoras: r1(durEv), conInstitucion: conInst,
    ...(ev.citacion ? { citacion: ev.citacion.getTime() } : {}),
    ...(desp ? { diasPersona, relevos, duracionDias: diasEntre(ev.salida || isoDia(ev.inicio), isoDia(ev.cierre || new Date())) } : {}),
    horasPersona: r1(horasPersona), porBase, porGuardia, personas, moviles, reportes, triage, pacientes, sectores,
    calculado: new Date().toISOString(),
  };
}
