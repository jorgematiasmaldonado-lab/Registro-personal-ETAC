# ETAC · Registro de Personal en Operativos

Desarrollado por **Maldonado Jorge Matias** · JMM Gestiones y Tecnologías

Aplicación web (HTML + CSS + JS puro, sin compilar) con dos partes:

| Archivo | Para quién | Qué hace |
|---|---|---|
| `index.html` | Administrador, Director, Jefes (con usuario) | Mesa de Comando: eventos, QR/link, personal en vivo, **reportes de campo**, padrón, administración |
| `registro.html?e=CODIGO` | Efectivos (sin usuario) | Se registran (solos o con compañeros) y envían **reportes** a la Mesa de Comando |

> ⚠️ **Este repositorio es público.** Nunca subir acá padrones, DNI, teléfonos ni listas de personal. Esos datos se cargan desde la app (quedan en Firebase, protegidos por las reglas).

## Probarla ya (modo demo)
Mientras `js/config.js` no tenga los datos de Firebase, la app funciona en **MODO DEMO** con datos ficticios (contraseña `demo`):
`admin@demo.com` · `director@demo.com` · `jefe@demo.com` · `guardia@demo.com`

En el panel hay botones “Simular llegada” y “Simular reporte”. Los datos del demo quedan sólo en ese navegador.

## Roles

| Rol | Alcance | Puede |
|---|---|---|
| **Administrador** | Todas las bases | Todo + **único que da de alta** bases, directores, jefes y jefes de guardia |
| Director / Sub Director | Todas las bases | Abrir/cerrar eventos de cualquier base, panel, reportes, padrón de todas las bases |
| Jefe / Sub Jefe de Base | Su base | Abrir/cerrar eventos de su base, panel, reportes, padrón de su base |
| Jefe de Guardia | Su base (y su guardia) | Igual que el Jefe de Base |
| Efectivo | Sólo el evento del link | Registrarse, registrar compañeros, enviar reportes y ver las respuestas |

## Guardias 24 × 48
Guardias A, B y C; cada turno va de **08:00 a 08:00** del día siguiente. En **Administración → Guardias** el Administrador indica qué guardia está de turno hoy y el sistema calcula el resto de los días. En el panel se ve la guardia de cada efectivo y si estaba **de turno o de franco**.

## Reportes de campo
Desde el mismo link del QR, el efectivo ya registrado puede enviar a la Mesa de Comando:
- **Atención de paciente** (triage rojo/amarillo/verde/negro y cantidad de pacientes)
- **Novedad / situación**, **Pedido de recursos** o **URGENTE**
- Detalle, lugar y ubicación GPS opcional.

En la Mesa de Comando aparecen al instante (aviso sonoro y en rojo si son urgentes o triage rojo). Se pueden marcar como *visto*, *responder* (el efectivo ve la respuesta en su celular) y *resolver*. Todo se exporta a Excel y sale en el parte impreso. No cargar datos personales de pacientes (nombre/DNI) en el detalle.

## App instalable y sin señal
- **Instalar**: al abrir el link aparece “Instalar la app en el celular” (Android/Chrome) o las instrucciones para iPhone (Compartir → Agregar a inicio). La Mesa de Comando también se instala (“Instalar app” arriba a la derecha).
- Una vez abierta con señal, la app **abre sin internet** y recuerda el último evento. También se puede entrar escribiendo el **código de 6 letras** del evento.
- Sin datos, registros y reportes quedan guardados en el celular y salen solos al volver la señal **con la app abierta** (o la próxima vez que se abra con señal).

## Reporte por WhatsApp
Al abrir el evento (o con “cambiar” en el panel) se carga el **WhatsApp de la Mesa de Comando**. En el formulario de reporte, el efectivo puede tocar **“Enviar por WhatsApp a la Mesa”**: se abre WhatsApp con el reporte armado (tipo, triage, detalle, lugar, link de Google Maps con el GPS, nombre, base y guardia). WhatsApp lo envía apenas hay un mínimo de señal. El reporte también queda cargado en la app.
Si el envío por la app queda en espera por falta de datos, la app ofrece mandarlo por WhatsApp.

## Sectores y tareas
Desde el panel se asigna a cada efectivo (o a varios juntos, tildándolos) un **sector** y una **tarea**:
- Sector 1 a 6, con subdivisión opcional A/B/C (ej. Sector 2B)
- Parte del incendio: cabeza, cola, flancos
- Punto cardinal: N, S, E, O, NE, NO, SE, SO
- Sectores propios del evento que escribe el jefe (ej. Puesto sanitario)
Se combinan: “Sector 2B · Flanco izquierdo · NO”. El efectivo ve su asignación en el celular (vibra si cambia) y sale en el WhatsApp, el Excel y el parte.

## Mapa
Pestaña **Mapa** en el panel: cada reporte con GPS es un punto de color (tipo o triage); los urgentes sin atender laten. Vista de calles (OpenStreetMap) o satélite (Esri). Desde el punto se marca visto, se responde, se resuelve o se abre “Cómo llegar”. La librería de mapas (Leaflet 1.9.4, BSD-2) va incluida en `js/vendor/`.

## Evento abierto en apoyo (otra jurisdicción)
Un **Jefe o Sub Jefe de Base** puede abrir un evento en **otra base** cuando los jefes locales están ocupados: en "Abrir evento" elige la base donde ocurre y la app avisa "Lo abrís en apoyo a Base X". El evento queda a nombre de la base local (cuenta en sus estadísticas). Lo manejan hasta el cierre tanto el jefe que lo abrió como los jefes de la base local. Queda en la bitácora, en la tarjeta del evento ("Apoyo: Base …") y en el informe ejecutivo.

## Equipamiento por operativo
Pestaña **Equipamiento** del evento:
- **Stock por base:** cuántos chalecos, bolsas de rescate, DEA, etc. tiene cada base.
- **Entregar equipo:** la Mesa elige al efectivo y lo que lleva, con un detalle libre ("N° 12", "sin número").
- **Declaración del efectivo:** desde su celular el efectivo declara lo que lleva; la Mesa lo **valida**, **corrige** o **rechaza**.
- **¿Quién tiene qué?** y **Devolver** de a uno o todo. Al dar salida o cerrar el evento la app avisa qué equipos faltan devolver.
- El informe ejecutivo suma la sección **Equipamiento** y el Excel la hoja **Equipamiento**.

## Respaldo automático
Al **cerrar el evento** la app descarga un archivo de respaldo (JSON con todo el evento) y el Excel, y guarda una **copia fija en Firebase** que nadie puede modificar (sólo el Administrador la puede borrar). En eventos cerrados está el botón **Descargar respaldo**.

## Capas oficiales de IDECOR
- **Áreas quemadas por año (IDECOR):** botón "Áreas quemadas" con dos modos: **Un año** (2021 a 2026, con los colores originales de IDECOR) o **Varios años** (se tildan varios y cada año se pinta de un color distinto, con su referencia). Las referencias se muestran en tarjeta clara para que se lean bien. IDECOR no publica 2020 como capa.
En el **Mapa**: Riesgo local de incendio, Zonificación de riesgo de incendio (cuarteles), Amenaza y Áreas quemadas 2026, servidas por IDECOR (WMS `idecor-ws.mapascordoba.gob.ar`), con leyenda y transparencia. En eventos de incendio el riesgo local se prende solo. Enlace al índice FWI del día. Necesita internet.

## Pantalla grande
Botón **Pantalla grande** del evento: vista para televisor o proyector, en pantalla completa, con reloj, presentes, a cargo, autoridades, equipamiento, mapa en vivo, últimos reportes y móviles. Se sale con **Esc**.

## Informe por período (operativos de varios días)
Al generar el **Informe ejecutivo** se elige el período: **Todo el operativo**, **Desde una hora** (desde/hasta, con atajos "Esta noche 23:00", "Últimas 6 h" y "Hoy desde 00:00") o **Sólo presentes ahora**. El informe sale como **INFORME PARCIAL** e incluye sólo el personal que estuvo en ese período (según sus turnos), sus horas dentro del período, sus móviles y los reportes, el mapa y la bitácora de ese lapso. También se puede descargar el **Excel del período**.

## Autoridades en el operativo
- **A cargo del operativo:** debajo del título del evento hay una línea "A cargo" con **cambiar**. Se eligen una o varias autoridades de la lista o se escriben a mano (cargo y nombre). Cada cambio queda en la bitácora y el informe muestra quién quedó a cargo y los cambios con horario.
- **Autoridades presentes:** el panel tiene una tarjeta aparte con los Directores, Sub Directores, Jefes y Sub Jefes de Base registrados en el evento, y si siguen presentes.
- **Sumarse desde la app:** cuando una autoridad abre un evento en curso y no está registrada, la app pregunta "¿Participás de este operativo?": **Sumarme como participante** (pide el DNI una vez, el móvil y si maneja) o **Sólo ver**. También hay un botón **Sumarme** en la barra del evento.
- **Link de registro y autoridades:** si el Director, Sub Director, Jefe o Sub Jefe de Base ya inició sesión y toca el link o el QR del evento, la app lo lleva directo a la Mesa de Comando en ese evento (no queda trabado en la pantalla de registro). El Jefe de Guardia puede registrarse y tiene el botón "Ir a la Mesa de Comando".

## Operativos por turnos: salida y reingreso
Para operativos de varios días o noches con el evento abierto (por ejemplo, de 00 a 06 hs tres noches seguidas):
- La Mesa le **da salida** a cada efectivo: de a uno (tocando la hora en la lista), a varios seleccionados o con **Dar salida a presentes**. Se elige la hora; viene puesta la actual. Se puede deshacer.
- Las horas de cada uno se cuentan **desde su registro hasta su salida**, no hasta el cierre del evento.
- Si vuelve otra noche, escanea el QR, entra con su nombre y toca **Registrar nuevo ingreso**. Se abre otro turno y las horas se suman.
- En el QR, los que ya vinieron aparecen como "Salió … · tocá para registrar nuevo ingreso". Si no se les dio salida pero pasaron **más de 8 horas**, aparece "¿Volviste hoy?" y también pueden reingresar; la Mesa recibe el aviso **Volvieron sin salida del turno anterior** para cargar la hora (hasta entonces ese turno no suma horas).
- Al registrar compañeros se pueden marcar los que vuelven otro día (se les registra el nuevo ingreso).
- Desde la Mesa, **Registrar efectivo** ofrece **Nuevo ingreso** para quien ya estaba registrado (si no tenía salida, pide la hora; sugiere las 06:00).
- El contador muestra los **presentes**; hay filtros Presentes / Con salida / Todos.
- Al cerrar el evento, si quedan presentes, la app pide la hora de salida (o cerrar sin darles salida).
- El informe ejecutivo (anexo) muestra ingreso → salida y horas de cada uno, y el Excel suma la hoja **Turnos**.

## Capas del mapa (KML, KMZ, GPX y ubicaciones de WhatsApp)
En la pestaña **Mapa**, el botón **Agregar al mapa** (sólo la Mesa) permite cargar:
- **Archivos KML, KMZ o GPX** (Google Earth, Wikiloc, OsmAnd, apps de rastreo): recorridos con sus km y horario, zonas y puntos.
- **Una ubicación**: se pega el link de Google Maps que llegó por WhatsApp o las coordenadas.
- **Pegar de WhatsApp**: se pegan los mensajes del grupo (o el chat exportado) y la app encuentra todas las ubicaciones, con quién las mandó y a qué hora. Si el nombre coincide con un efectivo registrado, lo sugiere.

Cada capa lleva un tipo (recorrido, zona trabajada, último avistamiento, hallazgo, peligro, foco de fuego, punto de agua, acceso u otro escrito a mano) y, si se quiere, el efectivo que la hizo. Sirve para búsquedas, incendios forestales o eventos. Se puede mostrar u ocultar, centrar y borrar. El informe ejecutivo suma **Recorridos y puntos cargados en el mapa** (km por efectivo) y el Excel una hoja **Mapa**.

Al generar el informe se puede tildar **Incluir mapa de recorridos y puntos** y elegir el fondo (calles o satélite). Sale un mapa por cada recorrido, con su inicio y fin, y un mapa más con los puntos y zonas que quedan lejos. Los puntos cargados y los reportes de campo con GPS llevan un número que se cruza con la tabla de abajo. Cada mapa tiene escala y norte. Hace falta conexión a internet para que se vea el fondo. Los recorridos largos se simplifican solos para que no pesen.

## Efectivos que no figuran en el padrón
Si alguien no aparece al buscar, toca **“No figuro en la lista · registrarme igual”** y completa DNI, apellido y nombre, base y guardia (opcional). También se puede agregar así a un compañero desde el paso de compañeros. En el panel aparece con la marca **SIN PADRÓN**; tocándola, el jefe de esa base (o la Dirección) lo suma al padrón con un toque. El DNI queda en `eventos/{codigo}/sinPadron`, visible sólo para la Mesa.

## Personal de otras instituciones
En la primera pantalla, **“No soy de ETAC · soy de otra institución”**: Bomberos Voluntarios, PPMF, Defensa Civil, Policía, Salud u otra (se escribe). Pide cuartel o dependencia, DNI (obligatorio), apellido y nombre y cargo opcional. Puede sumar compañeros de su institución, indicar su vehículo como texto y mandar reportes. En el panel se ven aparte (“32 ETAC + 8 otras inst.”, tarjeta “Otras instituciones”) y el informe ejecutivo trae la sección “Apoyo de otras instituciones”. No entran al padrón de ETAC.

## Personal de ETAC que viene con otra institución
Al registrarse, después de elegir su nombre, el efectivo puede tocar **“Hoy vengo con otra institución”** (o entrar por “Soy de otra institución”: si su DNI está en el padrón, la app lo reconoce). Figura con su base de ETAC y la etiqueta “Con BBVV …”, se cuenta aparte en el panel y en el informe, y **ese operativo no suma a su ficha ni a sus horas de ETAC**.

## Hora de citación
Al abrir un evento se puede indicar **“Citados para”** (por ejemplo, abrirlo a la noche para el día siguiente a las 06:00). El QR sirve desde que se abre, la duración del evento se cuenta desde la citación y el panel muestra cuánto falta. Se puede agregar o cambiar después desde la cabecera del evento.

## La Mesa completa los móviles del operativo
Si un efectivo registró a su gente en un solo móvil y vinieron en más, desde el panel la Mesa toca **“Agregar móvil”** (tarjeta Móviles y dotaciones) o selecciona efectivos en la tabla y toca **“Pasar a un móvil”**: elige base y móvil (o escribe el número), marca quiénes van y quién maneja. Se guarda en `movilEstado` del evento; lo que registró cada efectivo no se toca y el padrón de móviles tampoco.

## Móviles que no están cargados
En el paso del móvil, **“Mi móvil no está en la lista”**: número y tipo. En el panel sale como MÓVIL NUEVO y el jefe de esa base lo suma al padrón de móviles con un toque.

## Punto de trabajo en el mapa
Al asignar sector o tarea, la Mesa puede marcar un **punto en el mapa** (tocando el mapa, pegando coordenadas o un link de Google Maps). El efectivo lo ve en su tarjeta con **Cómo llegar**, y el mapa del panel muestra los puntos asignados.

## Móviles y dotaciones
- En **Padrón y móviles → Móviles** cada base carga sus móviles: número, tipo (Simple, Kit…), estado (en servicio / fuera de servicio) y patente opcional. Se cargan a mano o con una planilla Excel/CSV (columnas Móvil, Tipo, Estado, Patente, Base).
- Al registrarse, el efectivo marca a su dotación y después elige **en qué móvil vinieron** y **quién maneja**. Los móviles fuera de servicio aparecen pero no se pueden elegir. También existe “vehículo particular / por mis medios”.
- En el panel, la tarjeta **Móviles y dotaciones** muestra cada móvil con su chofer y cuántos vinieron. Tocando un móvil se cambia su estado en el operativo (operativo, fuera de servicio, volvió a base) o se **asigna un sector a toda la dotación**.

## iPhone: error "No tenés permiso" (corregido)
- En iPhone y Safari, la caché de Firebase compartida entre pestañas hacía que algunas consultas salieran sin sesión, y aparecía "No tenés permiso para esta acción". Ahí la app usa caché en memoria; en Android y en la computadora sigue la caché completa sin conexión.
- Antes de leer el evento se pide un token nuevo. Si Firebase rechaza por permisos, se crea una sesión anónima nueva y se reintenta una vez.
- Si vuelve a fallar, aparece "No se pudo conectar con el operativo" con Reintentar, Abrir en Safari, Copiar link y un **código de diagnóstico** para enviar por WhatsApp.
- En iPhone, los reportes sin señal se guardan mientras la pantalla siga abierta.

## Permisos especiales
- En Administración → Usuarios, el Administrador puede tildar **"Puede borrar eventos"** a cualquier usuario que no sea Administrador.
- Con ese permiso, un Jefe, Sub Jefe o Jefe de Guardia borra eventos de **su base**; Director y Sub Director, de **cualquier base**. Se pide el código del evento para confirmar, como siempre.
- Cada borrado queda registrado en la colección `borrados` (evento, nombre, base, cantidad de registros, quién y cuándo), que sólo lee el Administrador.

## Recambio de dotación (móviles que intercambian personal)
- En la tarjeta de cada móvil, **Recambio de dotación**: se marcan los efectivos que se van en ese móvil y su chofer. Pueden **seguir en el operativo** o recibir **salida** a la hora del recambio.
- Los que estaban en el móvil pasan a otro móvil (por ejemplo, el que queda en el lugar), quedan sin móvil o siguen en el mismo.
- Cada móvil guarda sus **tramos** (ida, tramo 2…): hora, chofer, dotación y **kilómetros opcionales**, que se pueden completar después. "Volvió a base" cierra el tramo en curso.
- Al dar salida se puede elegir **en qué móvil se retiran**. El informe ejecutivo suma la tabla de tramos de los móviles.

## Modo campo (autoridades)
- En la Mesa, **📱 Modo campo** (Administrador, Director, Sub Director, Jefe y Sub Jefe de Base, Jefe de Guardia) abre la pantalla del efectivo con su nombre para enviar reportes, ver su sector y declarar equipo. Si no estaba sumado al operativo, primero se suma.
- El botón **← Volver a la Mesa** queda siempre visible. Sus reportes llegan a la Mesa con su cargo.

## Bitácora
Debajo del panel hay una bitácora con la cronología del evento: apertura, llegadas, reportes, respuestas, asignaciones, cambios de estado de móviles y notas escritas por la Mesa. Se **contrae** con un botón (muestra sólo las 3 últimas) y se puede filtrar. Sale en el Excel y en el informe ejecutivo.

## Capacitaciones
Al abrir un evento se elige **Operativo** o **Capacitación** (tema, instructor, lugar y horas). Los asistentes se registran con el mismo QR, sin móvil ni reportes. La Mesa imprime la **lista de asistencia** (con columna de firma) y las **constancias individuales** (una hoja por efectivo, con DNI completo). Al cerrar la capacitación, cada efectivo puede descargar su constancia desde el celular.

## Despliegues (en representación de ETAC)
Para cuando ETAC viaja varios días a otra provincia con personal de todas las bases. Lo abren el Director, el Sub Director o el Administrador (**Abrir evento → Despliegue**): destino, quién convoca, **responsable a cargo** (Director, Sub Director, Jefe o Sub Jefe de Base, o cualquier efectivo del padrón), fecha de salida y regreso estimado. No pertenece a ninguna base: figura como “ETAC · Dirección”.
- Si el responsable es una autoridad, ya lo maneja con su usuario. Si es otro efectivo con usuario, se lo elige en “Usuario que lo maneja”: puede hacer recambios, asignar, anotar en la bitácora y cerrar desde su celular.
- **Días:** cada efectivo cuenta desde que sale de su base hasta que regresa, ambos días incluidos. Las fechas se corrigen tocando la columna Días (o “Salida / regreso” para varios a la vez).
- **Recambio:** se marca quiénes regresan y la fecha. El despliegue sigue abierto: los que se registran después forman el relevo siguiente. Se puede repetir las veces que haga falta.
- **Parte diario:** quiénes estaban en el lugar ese día, quiénes salieron o regresaron, novedades de la bitácora y reportes.
- Al cerrar, los que seguían allá quedan con regreso ese día. El informe ejecutivo trae los relevos, el conductor de cada móvil y los días de cada efectivo. En las estadísticas los despliegues se cuentan aparte, con los días de cada efectivo.

## Nómina para autoridades (despliegues)
- En los despliegues, el botón **Nómina para autoridades** arma el documento oficial que se eleva cuando ETAC va a otra provincia, igual al modelo, con el membrete del Ministerio de Seguridad.
- **Una nómina por relevo:** la salida y cada recambio. La app propone al personal de ese relevo y a los móviles de sus dotaciones; se tilda o destilda a quien corresponda. Cada nómina queda guardada en el evento para volver a descargarla.
- **Encabezado:** fecha, incidente, lugar, a cargo y teléfono. Mail, teléfono y firma son de quien va a cargo de ese contingente y la app los recuerda en el dispositivo.
- **Personal:** apellido y nombre, DNI, grupo y factor, y alergias. **Móviles:** interno, dominio, modelo, kilómetros (opcional) y base.
- **Grupo y factor y alergias** se cargan en el padrón (también por Excel, columnas "Grupo y factor" y "Alergias"). Los carga el Jefe o Sub Jefe de cada base, o la Dirección. Se guardan aparte, en una colección que **sólo ve la Mesa**: nunca van al padrón público ni al registro.
- El informe ejecutivo de siempre no cambia.

## Informe ejecutivo
Cada operativo tiene un botón **Informe ejecutivo**: documento A4 en azul con los logos, dirigido al Director, Sub Director, un Jefe de Cuartel de Bomberos o a quien corresponda. Trae resumen redactado, indicadores, personal por base y guardia, móviles y dotaciones, sectores, reportes destacados, cronología, observaciones, firmas y anexo opcional con el listado del personal. Se imprime o se guarda como PDF.

## Estadísticas
Sección **Estadísticas** con filtros de período, base y tipo: **General** (eventos por mes, por tipo, por guardia), **Por base** (participación sobre el padrón, horas) y **Por efectivo** (operativos, capacitaciones y horas de cada uno). Director, Sub Director y Administrador ven todas las bases; los jefes sólo la suya. Se exporta a Excel o a un informe imprimible. Tocando un efectivo se abre su **ficha** con el historial y sus constancias.
Las horas salen del resumen que se guarda al cerrar cada evento (en operativos: desde la llegada de cada efectivo hasta el cierre; en capacitaciones: la duración indicada).

## Puesta en marcha real (Firebase)

1. **Crear proyecto** en https://console.firebase.google.com (ej: `etac-operativos`).
2. **Authentication → Método de acceso**: habilitar **Correo electrónico/contraseña** y **Anónimo**.
3. **Firestore Database** → Crear → modo producción → ubicación `southamerica-east1`.
4. **Reglas**: pegar todo `firestore.rules` → Publicar.
5. **App web**: ⚙️ Configuración del proyecto → Tus apps → `</>` → copiar `firebaseConfig` en `js/config.js`.
6. **Primer Administrador** (una sola vez, a mano):
   - Authentication → Usuarios → Agregar usuario (tu email y contraseña). Copiar el **UID**.
   - Firestore → colección `usuarios` → documento con ID = **UID** → campos: `nombre` (string), `email` (string), `rol` = `admin` (string), `activo` = `true` (boolean).
7. **Dominio autorizado**: Authentication → Configuración → Dominios autorizados → `jorgematiasmaldonado-lab.github.io`.
8. Entrar como Administrador → **Administración**:
   - “Cargar bases de ETAC” (crea las 8 bases).
   - Marcar la guardia de turno de hoy.
   - “Importar lista” de autoridades (Nombre · Rol · Base · Guardia) y crear cada usuario con su email.
9. **Padrón** → Importar el Excel/CSV de cada base (DNI · Apellido y nombre · Base · Guardia · Cargo).

> `SALT` en `js/config.js` genera el ID de cada efectivo a partir del DNI. **No cambiarlo** después de cargar el padrón.

## Cómo funciona
- **Sin duplicados**: el registro usa el ID del efectivo como clave dentro del evento; las reglas sólo permiten *crear*, nunca modificar.
- **Sin señal**: registros y reportes quedan guardados en el celular y se envían solos al volver la conexión.
- **QR** generado en el navegador (funciona sin internet): WhatsApp, cartel para imprimir o pantalla completa.
- **Consumo**: cada celular lee el padrón en un solo documento. El plan gratuito alcanza para operativos normales; para operativos muy grandes conviene el plan Blaze con alerta de presupuesto.

## Estructura de datos (Firestore)
```
config/general             turnoRef {fecha, guardia}
bases/{id}                 nombre
usuarios/{uid}             nombre, email, rol, baseId, guardia, activo
previstos/{id}             nombre, rol, baseId, guardia          (lista de trabajo del admin)
padron/{pid}               nombre, nombreBusq, baseId, guardia, cargo, dniFin, activo
padronDni/{pid}            dni                                   (sólo usuarios)
publico/padron             lista {pid: [nombre, baseId, dniFin, guardia]}
moviles/{id}               nombre, baseId, tipo, patente, estado
eventos/{codigo}           categoria (operativo|capacitacion|despliegue), tipo, nombre, baseId, baseNombre, creadoPor,
                           whatsapp, instructor, lugar, horas, estado, inicio, cierre, resumen
                           despliegue: convoca, responsable {pid, nombre}, responsableUid, salida,
                           regresoEst, relevo, recambios [{n, hora, dia, regresan}]
  registros/{pid}          nombre, baseId, baseNombre, hora, porId, porNombre, movilId, movilNombre, chofer
  movilEstado/{movilId}    estado, por, hora
  estadia/{pid}            periodos [{salida, regreso}] (sólo despliegues)
  sinPadron/{pid}          dni, nombre, baseId, guardia, hora (sólo la Mesa)
  bitacora/{id}            tipo, texto, por, hora
  equipo/{id}              pid, efNombre, baseId, tipo, detalle, estado (declarado|entregado), hora, devuelto, por
  respaldos/{id}           json, tam, por, hora (copia fija del cierre)
  ingresos/{id}            pid, hora, porId, porNombre (reingreso del efectivo con el QR)
  capas/{id}               tipo, tipoTxt, nombre, color, efectivo {pid, nombre}, geom (texto JSON), km,
                           desde, hasta, origen (kml|kmz|gpx|ubicacion|whatsapp), enviadoPor, por, hora (sólo la Mesa)
  asignaciones/{pid}       sector, tarea, det, por, hora
  reportes/{id}            uid, autorId, autorNombre, autorBaseId, tipo, triage, pacientes,
                           texto, lugar, geo, hora, estado, respuesta, respPor, respHora
```

## Archivos
```
index.html · registro.html · css/app.css · firestore.rules · assets/ (logos ETAC y JMM)
sw.js (sin señal) · manifest-registro.json · manifest-panel.json (app instalable)
js/config.js        ← completar con Firebase
js/db.firebase.js   datos en Firebase      js/db.demo.js   datos ficticios (demo)
js/panel.js         Mesa de Comando        js/registro.js  celular del efectivo
js/qr.js            QR (MIT, K. Arase)     js/util.js      utilidades
js/resumen.js       resumen al cerrar      js/informes.js  informe ejecutivo, asistencia, constancias
js/estadisticas.js  estadísticas y ficha del efectivo
js/vendor/leaflet.esm.js  mapas (Leaflet 1.9.4, BSD-2)  css/leaflet.css
```
Librerías externas: Firebase 10 y SheetJS (sólo Excel; sin conexión exporta CSV).
