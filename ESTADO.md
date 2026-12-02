# ESTADO · ETAC · Registro de Personal en Operativos

> Archivo que leen Jarvis y Claude Code para saber cómo va el proyecto.
> Lo actualiza Claude Code al final de cada sesión de trabajo (ver `CLAUDE.md`).
> Primera versión armada por Claude Code a partir del código y los commits. El porcentaje es una estimación: corregilo si no coincide.

**Autor:** Maldonado Jorge Matias
**Última actualización:** 02/12/2026

## Descripción
App web para registrar al personal en operativos de ETAC. Tiene dos partes: la Mesa de Comando, para jefes y administradores con usuario, y el registro por QR o enlace para los efectivos. Usa Firebase, funciona sin señal y tiene modo demo.

## Avance
**94 %** · **Fase 6 — Carga de datos y puesta en uso.**

## Último trabajo hecho
- Móviles por base: se cargan a mano o con planilla, con tipo y estado.
- Al registrarse, el efectivo elige el móvil y quién maneja, y registra a toda su dotación junta.
- Bitácora del evento que se contrae con un botón, con notas de la Mesa y filtros.
- Capacitaciones con lista de asistencia y constancias individuales, también desde el celular.
- Informe ejecutivo del operativo, listo para imprimir o guardar en PDF.
- Estadísticas generales, por base y por efectivo, con ficha de cada efectivo.
- Guía para jefes, instructivo y video de presentación actualizados con lo nuevo.

## Pendientes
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
- [ ] Publicar las reglas nuevas de Firebase.
- [ ] Cargar los móviles de Punilla y de las otras bases.
- [x] Actualizar la guía para jefes, el instructivo y el video con lo nuevo.

## Problemas conocidos
- Falta probar el envío automático de lo guardado sin señal con Firebase real.
- Hasta publicar las reglas nuevas, el registro con móvil da error en Firebase.
- Los eventos viejos se recalculan la primera vez que se abren las estadísticas.

## Próximos pasos
- Publicar las reglas nuevas en Firebase.
- Importar la planilla de móviles de Punilla.
- Probar una capacitación real y un operativo con móviles.
- Conseguir el padrón de las otras siete bases y cargarlo.
