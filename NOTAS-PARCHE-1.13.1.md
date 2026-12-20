# Notas del parche 1.13.1 (desde el release público 1.13.0)

### Fotos de perfil
- Las fotos de TikTok vuelven a aparecer en los overlays: ahora salen del propio mensaje del directo.
- Los superchats de YouTube también muestran la foto.

### Conexión y cuenta
- Si Windows no tiene un navegador predeterminado, el inicio de sesión se abre en Edge.
- Volver a vincular Twitch o Kick ahora renueva la conexión; antes no hacía nada.
- En Ajustes hay un nuevo panel **Telemetría**: muestra el estado y tu ID de instalación, y permite recuperar la credencial con un código de soporte.

### Arreglos
- Se corrigió un cierre inesperado al desconectar YouTube.
- Se corrigió el error al arrastrar la vista previa de un overlay.
- Se corrigieron errores al leer algunos mensajes de TikTok.
- Si el servicio de voz no responde, la app espera menos y sigue con el siguiente mensaje.
- El buscador de actualizaciones ya no falla cuando GitHub no responde: usa la última lista que consiguió.
- El reporte de bug incluye tus canales vinculados, aunque no estés conectado.
- La tarjeta del overlay de seguidor aclara qué plataformas envían la alerta.

### Voz
- El volumen de la voz llega hasta 200 %: el botón **Aumentar volumen** abre el tramo de 101 a 200 % (por encima de 100 % puede distorsionarse).

### Sugerir ideas
- El formulario de sugerencias ya no pide tu Discord ni tu email.
- Solo es obligatorio explicar la idea, con al menos 40 caracteres; «¿Qué problema querés resolver?» pasó a ser opcional.
- Si la idea es muy corta, un aviso propio bajo el campo (en tu idioma) reemplaza al del navegador.

### Editor de canvas y overlays
- Las capas se mueven con las flechas del teclado (con Shift, de 10 en 10) y se alinean con guías al arrastrarlas.
- Nueva categoría **Metas**, con la meta de seguidores (solo TikTok).
- **Probar** ahora muestra las alertas en el lienzo, no solo el sonido.
- Los diseños .epik se seleccionan por el tamaño de lo que dibujan.
- Los atajos de teclado para cambiar de escena responden de forma más fiable.
- Al cerrar la app, el overlay abierto en OBS ya no se vacía ni queda en una página de error.
- Ocultar, quitar o reordenar una capa ya no recarga las demás en OBS.
- Exportar una escena incluye sus GIF y sonidos, y una escena importada ya tiene enlace para OBS.
- Correcciones al deshacer, restablecer, borrar y mover capas, y al cerrar el editor.

## Interno (no va a las notas de la app)
- Actualizador (solo beta y admin): actualización obligatoria al abrir, con ventana de progreso; limpia instaladores viejos; sus fallos llegan a la telemetría.
- Telemetría: cola fiable con event_id y reintentos, verificación de credencial, salud de la cola, embudo de actualizaciones y de primera sesión.
- CI: un solo release por tag; las notas usan el mensaje del tag.
- tiktok-live-client 0.1.15: la foto sale del frame; se ignoran los sockets que no son del chat.
- GlitchTip: los issues llevan los datos del evento; menos ruido en las reconexiones.
- Diagnóstico de equipo: la caída de un proceso guarda el código de salida y tiene tope propio (#87).
- servicio-cuentas: PR #8 desplegado (volver a vincular renueva tokens y suscripciones).
- beta.6: editor de canvas dividido en módulos; el medidor de .epik solo corre en la vista previa (#96-#106).
- beta.7: sugerencias: el servidor valida el mínimo de 40 caracteres en la idea y ya no envía datos de contacto al webhook.
