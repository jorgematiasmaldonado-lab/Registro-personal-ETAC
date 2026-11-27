# ETAC · Registro de Personal en Operativos

Desarrollado por **Maldonado Jorge Matias** · JMM Gestiones y Tecnologías

Aplicación web (HTML + CSS + JS puro, sin compilar) con dos partes:

| Archivo | Para quién | Qué hace |
|---|---|---|
| `index.html` | Director ETAC y Jefes de base (con usuario) | Mesa de Comando: abrir eventos, QR/link, panel en vivo, padrón, bases y usuarios |
| `registro.html?e=CODIGO` | Efectivos (sin usuario) | Se registran ellos y sus compañeros desde el celular |

## Probarla ya (modo demo)
Mientras `js/config.js` no tenga los datos de Firebase, la app funciona en **MODO DEMO**:
- Usuarios: `director@demo.com` / `demo` y `jefe@demo.com` / `demo`
- Los datos de prueba se guardan sólo en ese navegador (no se comparten entre celular y PC).
- Botón “Simular llegada” en el panel para ver cómo entran registros en vivo.

Para abrirla en la PC hace falta un servidor local (no doble clic): en la carpeta, `python -m http.server 8000` y entrar a `http://localhost:8000`. O subirla directo a GitHub Pages.

## Puesta en marcha real (Firebase, plan gratuito alcanza)

1. **Crear proyecto** en https://console.firebase.google.com → “Agregar proyecto” (ej: `etac-operativos`). Analytics no hace falta.
2. **Authentication** → Comenzar → Método de acceso → habilitar:
   - **Correo electrónico/contraseña**
   - **Anónimo** (lo usan los efectivos para registrarse sin usuario)
3. **Firestore Database** → Crear base de datos → modo producción → ubicación `southamerica-east1` (São Paulo).
4. **Reglas**: Firestore → pestaña *Reglas* → pegar todo el contenido de `firestore.rules` → Publicar.
5. **Registrar la app web**: Configuración del proyecto (⚙️) → Tus apps → `</>` Web → copiar el objeto `firebaseConfig` y pegarlo en `js/config.js`.
6. **Primer Director** (una sola vez, a mano):
   - Authentication → Usuarios → Agregar usuario (email y contraseña del Director).
   - Copiar el **UID** de ese usuario.
   - Firestore → Iniciar colección `usuarios` → ID del documento = **el UID** → campos:
     - `nombre` (string): Director ETAC
     - `email` (string): el email
     - `rol` (string): `director`
     - `activo` (boolean): `true`
     - `baseId` (null)
7. **Publicar en GitHub Pages**: subir la carpeta al repo (GitHub Desktop) → Settings → Pages → rama `main`.
8. **Autorizar el dominio**: Authentication → Configuración → Dominios autorizados → agregar `jorgematiasmaldonado-lab.github.io`.
9. Entrar con el Director → **Bases y usuarios**: crear las 8 bases y los usuarios de cada Jefe.
10. **Padrón**: descargar la *Plantilla Excel*, completarla (DNI · Apellido y nombre · Base) e *Importar*.

> El valor `SALT` de `js/config.js` se usa para generar el ID de cada efectivo a partir del DNI. **No cambiarlo** una vez cargado el padrón.

## Cómo funciona

- **Sin duplicados**: el registro de cada efectivo usa su ID como clave dentro del evento. Las reglas de Firestore sólo permiten *crear* (nunca modificar), así que si dos compañeros cargan a la misma persona, el segundo recibe “ya estaba registrado”.
- **Registro grupal**: el efectivo se busca por apellido o DNI, y puede marcar a los compañeros que vinieron con él (de cualquier base). Queda guardado quién cargó a quién.
- **En vivo**: el panel se actualiza solo. Aviso de cada llegada, contador, desglose por base, buscador y filtros.
- **Sin señal**: si el celular no tiene conexión, el registro queda guardado y se envía solo cuando vuelve la señal (Firestore offline).
- **Mesa de Comando** puede registrar a mano a quien no tenga celular, quitar un registro mal cargado, cerrar/reabrir el evento, exportar a Excel e imprimir el parte.
- **QR**: se genera en el propio navegador (sin internet). Se puede compartir por WhatsApp, descargar como cartel para imprimir o mostrar en pantalla completa en una tablet.

## Permisos

| | Director | Jefe de base | Efectivo (anónimo) |
|---|---|---|---|
| Ver eventos y panel | Todos | Todos | Sólo el evento del link |
| Abrir / cerrar eventos | Cualquier base | Su base | — |
| Padrón | Todas las bases | Su base | Ve nombres y base (DNI enmascarado) |
| DNI completo | Sí | Sí | No |
| Bases y usuarios | Sí | — | — |

## Estructura de datos (Firestore)

```
bases/{id}                 nombre
usuarios/{uid}             nombre, email, rol (director|jefe), baseId, activo
padron/{pid}               nombre, nombreBusq, baseId, dniFin, activo
padronDni/{pid}            dni                      (sólo staff)
publico/padron             lista {pid: [nombre, baseId, dniFin]}   (1 lectura por celular)
eventos/{codigo}           tipo, nombre, baseId, baseNombre, creadoPor, estado, inicio, cierre
eventos/{codigo}/registros/{pid}   nombre, baseId, baseNombre, hora, porId, porNombre
```

## Consumo de Firebase
Cada celular que abre el link lee el padrón en **un solo documento** (no 500), más los registros del evento. El plan gratuito (Spark: 50.000 lecturas y 20.000 escrituras por día) alcanza para operativos normales. Para operativos muy grandes o varios por día conviene pasar al plan Blaze (pago por uso; el costo es de centavos de dólar) y poner una alerta de presupuesto.

Si alguna vez los efectivos no encuentran su nombre, el Director puede tocar **Bases y usuarios → Sincronizar padrón del registro**.

## Archivos

```
index.html            Mesa de Comando
registro.html         Registro del efectivo
css/app.css           Estilos
js/config.js          ← completar con Firebase
js/db.firebase.js     Datos en Firebase
js/db.demo.js         Datos de prueba (modo demo)
js/panel.js           Lógica de la Mesa de Comando
js/registro.js        Lógica del registro
js/qr.js              Generador de QR (MIT, Kazuhiko Arase)
js/util.js            Utilidades
firestore.rules       Reglas de seguridad
assets/               Logos ETAC y JMM
```

Librerías externas: Firebase 10 (gstatic) y SheetJS (sólo para Excel; si no carga, exporta CSV).
