# ESTADO · ETAC · Registro de Personal en Operativos

> Archivo que leen Jarvis y Claude Code para saber cómo va el proyecto.
> Lo actualiza Claude Code al final de cada sesión de trabajo (ver `CLAUDE.md`).
> Primera versión armada por Claude Code a partir del código y los commits. El porcentaje es una estimación: corregilo si no coincide.

**Autor:** Maldonado Jorge Matias
**Última actualización:** 01/12/2026

## Descripción
App web para registrar al personal en operativos de ETAC. Tiene dos partes: la Mesa de Comando, para jefes y administradores con usuario, y el registro por QR o enlace para los efectivos. Usa Firebase, funciona sin señal y tiene modo demo.

## Avance
**92 %** · **Fase 6 — Carga de datos y puesta en uso.**

## Último trabajo hecho
- Se creó el proyecto de Firebase etac-operativos.
- Se cargó la configuración de Firebase en la app: ya no funciona en modo demo.
- Se actualizó la versión de la app instalada para que tome la nueva configuración.
- Se activó el ingreso, se creó la base de datos y se publicaron las reglas.
- Se creó el usuario Administrador y el ingreso funciona en la página publicada.
- Primera prueba real: evento, registro y reporte por WhatsApp funcionando.
- El reporte ahora toma la ubicación GPS solo y la manda por WhatsApp con link al mapa.
- Frases rápidas en los reportes: el efectivo toca opciones y el detalle escrito es opcional.
- Asignación de sectores y tareas desde la Mesa, también a varios efectivos juntos.
- El efectivo ve su sector en el celular y el celular vibra si cambia.
- Mapa con los reportes que tienen GPS, con vista de calles y satélite.
- Instructivo de una página para efectivos y guía para jefes terminados.
- El Administrador puede eliminar eventos con todos sus datos, confirmando con el código.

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

## Problemas conocidos
- Falta probar el envío automático de lo guardado sin señal con Firebase real.

## Próximos pasos
- Conseguir el padrón de las otras siete bases y cargarlo.
- Reunirse con los jefes para crear sus usuarios.
- Hacer una prueba real en un operativo.
