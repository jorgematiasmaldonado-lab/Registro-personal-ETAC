# ESTADO · ETAC · Registro de Personal en Operativos

> Archivo que leen Jarvis y Claude Code para saber cómo va el proyecto.
> Lo actualiza Claude Code al final de cada sesión de trabajo (ver `CLAUDE.md`).
> Primera versión armada por Claude Code a partir del código y los commits. El porcentaje es una estimación: corregilo si no coincide.

**Autor:** Maldonado Jorge Matias
**Última actualización:** 26/12/2026

## Descripción
App web para registrar al personal en operativos de ETAC. Tiene dos partes: la Mesa de Comando, para jefes y administradores con usuario, y el registro por QR o enlace para los efectivos. Usa Firebase, funciona sin señal y tiene modo demo.

## Avance
**95 %** · **Fase 6 — Carga de datos y puesta en uso.**

## Último trabajo hecho
- Diagnóstico del problema de permisos en iPhone: el teléfono consulta sin sesión de Firebase.
- Versión de prueba para iPhone: se abre agregando prueba=1 al link del evento.
- En la prueba, iPhone usa caché en memoria y pide un token nuevo antes de leer.
- Si igual falla, crea una sesión nueva y reintenta una vez.
- Si vuelve a fallar, muestra un código de diagnóstico para mandar por WhatsApp.
- Versión de la app etac-v32. La versión oficial no cambia.

## Pendientes
- [x] Registro de efectivos que no figuran en el padrón.
- [x] Personal de otras instituciones, móviles nuevos y punto en el mapa.
- [x] Hora de citación y personal de ETAC que viene con otra institución.
- [ ] Publicar las reglas nuevas antes del primer uso.
- [x] Cargar los datos reales de Firebase en js/config.js y salir del modo demo.
- [x] Activar el ingreso con correo y el ingreso anónimo en Firebase.
- [x] Crear la base de datos y publicar las reglas de seguridad.
- [x] Autorizar la página de GitHub en Firebase.
- [x] Crear el usuario Administrador.
- [ ] Cargar las bases, las autoridades y el padrón de Punilla.
- [ ] Completar dos DNI faltantes del padrón y un nombre de autoridad.
- [x] Probar con varios celulares a la vez: funcionó todo.
- [ ] Probar un operativo completo con varias bases.
- [ ] Probar el uso sin señal en celulares de los efectivos.
- [x] Móviles, dotaciones y chofer.
- [x] Bitácora contraíble.
- [x] Capacitaciones con asistencia y constancias.
- [x] Informe ejecutivo por evento.
- [x] Estadísticas por base y por efectivo.
- [x] Despliegues con recambio, días y parte diario.
- [x] Capas del mapa: KML, KMZ, GPX y ubicaciones de WhatsApp.
- [x] Publicar las reglas con la parte de capas del mapa.
- [x] Mapas de recorridos en el informe ejecutivo.
- [x] Salida y reingreso por turnos en operativos.
- [x] A cargo del operativo, autoridades presentes y sumarse desde la app.
- [x] Informe ejecutivo por período (parcial).
- [x] Publicar las reglas con la parte de reingresos.
- [ ] Probar la carga de un recorrido real de un celular.
- [ ] Revisar cómo sale el mapa impreso con el fondo real.
- [ ] Publicar las reglas nuevas de Firebase.
- [ ] Limitar la clave de Firebase al dominio de la app en Google Cloud y cerrar el aviso de GitHub.
- [ ] Decidir cómo proteger mejor los DNI del padrón (ver problemas conocidos).
- [ ] Cargar los móviles de Punilla y de las otras bases.
- [x] Actualizar la guía para jefes, el instructivo y el video con lo nuevo.

- [x] Etapa 2: inventario de equipos por operativo.
- [x] Etapa 2: respaldo automático al cerrar el evento.
- [x] Etapa 2: capas de IDECOR en el mapa.
- [ ] Ver con IDECOR si publica el índice FWI diario como servicio de mapas (hoy sólo enlace).
- [x] Etapa 2: modo pantalla grande.
- [ ] Publicar las reglas nuevas (etapa 2 y eventos en apoyo).
- [ ] Probar las capas de IDECOR y la pantalla grande con internet real.
- [x] Nómina para autoridades por relevo en los despliegues.
- [ ] Publicar las reglas nuevas de la nómina (datos de salud y nóminas).
- [ ] Cargar grupo y factor, alergias y modelo de móviles en cada base.
- [ ] Revisar la nómina impresa con una impresora real y en Windows.
- [x] Recambio de dotación de móviles con tramos.
- [x] Modo campo para autoridades.
- [ ] Probar un recambio de móviles real en un operativo.
- [ ] Probar la versión de prueba con iPhones que fallan y pasarla a la oficial si anda.

## Problemas conocidos
- Hasta publicar las reglas nuevas, la nómina y los datos de salud del padrón dan error de permisos.
- Algunos iPhone que ya usaron la app en otro operativo ven "No tenés permiso" al abrir el QR (cámara o WhatsApp). Probable sesión anónima vieja que no se renueva. Solución temporal: borrar los datos de github.io en Safari o abrir el link en Chrome.
- Hasta publicar las reglas nuevas, el equipamiento, la copia del respaldo y abrir eventos en apoyo dan error de permisos.
- Falta probar el envío automático de lo guardado sin señal con Firebase real.
- Hasta publicar las reglas nuevas, el registro con móvil da error en Firebase.
- Hasta publicar las reglas nuevas, agregar capas al mapa da error de permisos.
- Los eventos viejos se recalculan la primera vez que se abren las estadísticas.
- El identificador de cada efectivo sale del DNI con un texto fijo que viaja en la página.
- Cualquiera que entre como anónimo puede leer el padrón y, probando números, adivinar los DNI.
- Esconder ese texto no alcanza: la página lo necesita. Hay que cambiar el método y reconvertir el padrón.

## Próximos pasos
- Después del operativo: renovar sola la sesión anónima del QR, reintentar, mensaje claro y registro del error en el Panel JMM. Probar primero en una versión aparte con un iPhone afectado.
- Publicar las reglas nuevas, con la parte de reingresos.
- Publicar las reglas nuevas en Firebase.
- Importar la planilla de móviles de Punilla.
- Probar una capacitación real y un operativo con móviles.
- Conseguir el padrón de las otras siete bases y cargarlo.
