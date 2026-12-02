// Resumen de un evento: se guarda al cerrarlo y alimenta las estadísticas
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías

const r1 = x => Math.round(x * 10) / 10;

// guardiaDe(pid) devuelve la guardia del padrón ('' si no tiene)
export function resumenEvento(ev, regs, reps = [], asig = {}, guardiaDe = () => '') {
  const cap = ev.categoria === 'capacitacion';
  const fin = (ev.cierre || new Date()).getTime();
  const durEv = Math.max(0, (fin - ev.inicio.getTime()) / 3600000);
  const personas = {}, porBase = {}, porGuardia = {}, moviles = {};
  let horasPersona = 0;
  for (const r of regs) {
    const h = cap ? (Number(ev.horas) || r1(durEv)) : Math.max(0, (fin - (r.hora?.getTime?.() || fin)) / 3600000);
    const g = guardiaDe(r.id) || '';
    personas[r.id] = [r.baseId || '', r1(h), g];
    porBase[r.baseId] = (porBase[r.baseId] || 0) + 1;
    if (g) porGuardia[g] = (porGuardia[g] || 0) + 1;
    horasPersona += h;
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
    v: 1, categoria: cap ? 'capacitacion' : 'operativo', total: regs.length, duracionHoras: r1(durEv),
    horasPersona: r1(horasPersona), porBase, porGuardia, personas, moviles, reportes, triage, pacientes, sectores,
    calculado: new Date().toISOString(),
  };
}
