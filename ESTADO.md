# ESTADO · ETAC · Registro de Personal en Operativos

> Archivo que leen Jarvis y Claude Code para saber cómo va el proyecto.
> Lo actualiza Claude Code al final de cada sesión de trabajo (ver `CLAUDE.md`).
> Primera versión armada por Claude Code a partir del código y los commits. El porcentaje es una estimación: corregilo si no coincide.

**Autor:** Maldonado Jorge Matias
**Última actualización:** 30/11/2026

## Descripción
App web para registrar al personal en operativos de ETAC. Tiene dos partes: la Mesa de Comando, para jefes y administradores con usuario, y el registro por QR o enlace para los efectivos. Usa Firebase, funciona sin señal y tiene modo demo.

## Avance
**70 %** · **Fase 3 — Versión 3: instalable, sin señal y reporte por WhatsApp.**

## Último trabajo hecho
- Versión 3: app instalable que abre sin señal.
- Reporte por WhatsApp hacia la Mesa de Comando.
- Guardia de turno con referencia y cambio a las 8 horas.
- Versión 2: roles con Administrador, 8 bases, guardias 24 por 48 y reportes de campo.

## Pendientes
- [ ] Cargar los datos reales de Firebase en js/config.js y salir del modo demo.
- [ ] Probar un operativo completo con varias bases.
- [ ] Probar el uso sin señal en celulares de los efectivos.

## Problemas conocidos
- Mientras no tenga Firebase configurado, funciona solo en modo demo.

## Próximos pasos
- Configurar Firebase y publicar las reglas de firestore.rules.
- Hacer una prueba real en un operativo.
