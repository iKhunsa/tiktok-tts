# Notas del parche 1.13.0 (desde el release público 1.12.1)

### Winter Season
- Nueva temporada de invierno, activa del 1 de diciembre al 15 de enero: botón en la barra de título, anuncio de bienvenida y ventana propia del evento.
- **Pase de misiones**: 9 misiones que dan monedas: seguir a TikLiveTTS en TikTok, suscribirte en YouTube, unirte a Discord, transmitir 4 y 8 horas, usar 3 skins distintas, hacer multistream, que el TTS lea 100 mensajes del chat y reproducir 15 canciones pedidas por chat.
- Seguir en TikTok se verifica de verdad en una ventana dentro de la app, incluso si todavía no nos seguías. YouTube y Discord se abren en tu navegador y cuentan al pulsar el botón.
- **Lucky Drop**, **Mystery Ball** y **Shop** con la colección de jengibre: Globo de nieve, Árbol de luces, Chat de jengibre y Casete de jengibre.
- **Coin Bank**: compra monedas con Polar. Tu saldo y tus compras van ligados a tu cuenta.

### Ajustes de overlays
- Los ajustes de cada overlay ahora están en 5 acordeones: General, Apariencia, Animaciones, Posición y Avanzado.
- Nuevo modo **Básico / Avanzado** en todos los overlays.
- El **editor de canvas** unificado ya está disponible para todos.

### Ajustes de voz
- Reorganizados en 5 pestañas: Voz, Avisos y frases, Filtros, Atajos y Donaciones.
- Nuevo diseño de **Filtros de idioma**.

### Tienda, chat y planes
- **Navegador** como plugin de la tienda, que puedes agregar al sidebar, y botón Navegador en las acciones rápidas del chat en vivo.
- Modal de suscripciones y banner Pro del chat rediseñados.

### Conexión y cuenta
- TikTok: si escribes un nombre de pantalla en lugar del @usuario, la app lo rechaza y te avisa; un canal sin directo se informa como tal; se reintenta solo si la primera conexión se corta.
- Kick: la vinculación ahora pide el permiso de lectura del canal que faltaba.
- Se acabaron los deslogueos fantasma y hay un freno de intentos al iniciar sesión.
- El tutorial de inicio arranca tras iniciar sesión o registrarte.
- Si una actualización se corta, la app recrea sola los accesos directos que faltaban.

### Un solo enlace de OBS para todas tus escenas
- **Copiar enlace para OBS** ahora deja elegir entre **«Todas mis escenas en una fuente»** (recomendado), que muestra la escena activa y cambia con un atajo de teclado sin tocar OBS, y **«Solo esta escena»**.
- Asigna un atajo de teclado a cada escena con clic derecho sobre ella. La primera vez que copias el enlace aparece una guía paso a paso, y puedes repetirla con **«Ver tutorial»**.
- Los atajos guardados quedan listos cada vez que abres la app, sin entrar al editor, y aceptan varias teclas modificadoras (por ejemplo **Ctrl+Shift+1**).

### Transiciones entre escenas
- Nuevo acordeón **«Transiciones de escenas»** en el editor, con 56 transiciones: deslizar, zoom, giros, cortinas, 34 de estilo OBS (Reloj, Acuarela, Zigzag…), **fundido a color** y **stinger** con imagen o video.
- Ajusta la duración, el color e **invertir animación**, y mira la **vista previa** en una tarjeta flotante junto al acordeón.
- El stinger se elige de tu biblioteca **Media** (o se sube ahí mismo) o con la URL de un video.

### Escenas y editor
- Cada escena guarda su propio diseño. Exporta escenas a un archivo (o uno por escena) e impórtalas en otra cuenta.
- Un overlay puesto sobre una foto o video a pantalla completa ya se puede seleccionar y mover, y arrastrar no se siente con lag.
- **Cubrir lienzo** ajusta un GIF o una imagen a todo el lienzo, y el tamaño total ya no tiene tope.
- **Overlay de teclado y mouse** personalizable: agrega o quita teclas (hasta 20), cambia su ancho, usa presets (WASD, MOBA, FPS…) o guarda los tuyos, y pon el mouse a la izquierda.

### Arreglos
- La ventana de pago de Polar se cierra sola al terminar.
- El Lucky Drop muestra el wallpaper ganado.
- La página de confirmación de Google ya no promete cerrarse sola.
- La alerta de **compartir** de TikTok ahora muestra la foto de perfil.
- Los atajos con **Shift + número** (Shift+1) ya se pueden asignar, y un cambio de atajo rechazado ya no deja la escena sin atajo.
- Se corrigieron textos que se veían con «?» en varios idiomas.

### Videos de YouTube
- [Ver video de novedades](https://youtu.be/ghTy9olrfiw)

## Interno (no va a las notas de la app)
- servicio-cuentas: migración 023 `stream_heartbeat`; `tts_leidos` y `canciones_chat` solo se aceptan con un directo en curso (latido de menos de 3 min); `progreso-distinto` acepta ids `epik:<id>`.
- servicio-cuentas: migración 024 extiende `winter-2026` hasta el 2027-01-15 23:59:59 UTC. Las ventanas de la app (Winter Season, efectos de Navidad y carta) terminan el 15-ene; son MM-DD sin año, hay que revisarlas para la próxima temporada.
- Telemetría: `account_id` real con sesión, fallas de servicio-cuentas por causa (ISP vs servidor), Kick en creators; GlitchTip: un issue por causa y errores de servicio-cuentas promovidos.
- tiktok-live-client 0.1.13 (instrumentación diagnóstica de la conexión).
- M01: detección por llamada de red `commit/follow` + recarga; solo `relation` 1 o 3 cuentan como seguir. Pendiente validar en vivo los supuestos `type=1` y `user_id` (logs `temporada.follow.red` / `temporada.follow.lectura`).
- M06 cuenta cualquier skin elegida (base, comprada o .epik), una vez por skin.
- Miniaturas del Shop (arbol, chat, casete) y tarjetas al 80 % de opacidad.
