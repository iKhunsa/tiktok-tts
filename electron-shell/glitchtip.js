'use strict';

// Integración con GlitchTip (error tracking self-hosted, compatible con Sentry).
//
//  - init()   : arranca @sentry/electron en el proceso main. Captura crashes
//               del main, del proceso (uncaughtException / unhandledRejection) y
//               los minidumps nativos. Se llama lo antes posible desde main.js.
//  - attach() : traduce los errores del bus de dominios (log:entry nivel
//               error/fatal + una lista de warn, emitidos por core/logger.js) a
//               issues de GlitchTip, con tags legibles en español, y deja
//               breadcrumbs de la actividad del usuario para que cada issue
//               muestre "qué venía pasando" antes del fallo.
//  - shutdown(): flush antes de cerrar.
//
// El DSN es una clave de INGESTA del lado del cliente. Los DSN de Sentry están
// diseñados para viajar dentro de apps distribuidas — NO son secretos (ver
// docs de Sentry). Igual se puede override con SENTRY_DSN / GLITCHTIP_DSN (env)
// o con glitchtip.json en userData.

const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const { marcarInstalacion: marcarInstalacionCompartida } = require('./install-marker');
const { sanear } = require('../core/sanear');
const { resolveConfigValue } = require('./resolve-config-value');
const { clasificar, esRuido } = require('./glitchtip-clasificar');
const { isCanalSinDirecto } = require('../features/canales/tiktok/tiktok-connect-error-message');

let Sentry = null;
try {
  Sentry = require('@sentry/electron/main');
} catch (_) {
  Sentry = null;
}

const DSN_DEFECTO = 'https://4e97e8317d6f424881240d743d6287ea@glitchtip.tiklivetts.es/1';

const estado = {
  enabled: false,
  logger: null,
  bus: null,
  sesionInicio: Date.now(),
  plataformasConectadas: new Set(),
  obsConectado: false,
  issuesEnviados: 0,
  capAvisado: false,
  issuesPorTipo: new Map(),        // causa → cuántos van esta sesión
  erroresRecientes: [],            // timestamps para detectar "sesión problemática"
  sesionProblematicaAvisada: false,
};

const CAP_ISSUES_SESION = 60;
// Techo por fingerprint: una sola causa raíz (ej. Google TTS caído devolviendo
// vacío en loop) no debe generar 60 issues ni comerse el cap de sesión.
const CAP_ISSUES_POR_TIPO = 5;
const SENTRY_NIVEL = { debug: 'debug', info: 'info', warn: 'warning', error: 'error', fatal: 'fatal' };

// Eventos de logger que NO valen como breadcrumb (alta frecuencia / ya se
// capturan como issue / ruido de infra).
const RUIDO_BREADCRUMB = new Set([
  'chat.mensaje.emitido', 'chat.mensaje.recibido', 'chat.test.inyectado',
  'chat.mensaje.duplicado',
  'sonido.tts.solicitado', 'sonido.tts.hablado',
  'overlay.test.disparado', 'promo.autopromocion.disparada',
  'configuracion.log_cliente.recibido',
  'core.ws.cliente_conectado', 'core.ws.cliente_desconectado',
  'core.broadcast.envio_fallido', 'core.ws.mensaje_invalido',
  // MCP: un request HTTP por llamada = ruido; mcp.tool.llamada sí queda como
  // breadcrumb (útil antes de un error_mcp_tool).
  'mcp.transport.request',
]);

function resolverDsn(userDataDir) {
  return resolveConfigValue({
    envVars: ['SENTRY_DSN', 'GLITCHTIP_DSN'],
    userFile: path.join(userDataDir || app.getPath('userData'), 'glitchtip.json'),
    field: 'dsn',
    validate: (v) => /^https?:\/\//i.test(v),
    fallback: DSN_DEFECTO,
  });
}

// event de core/logger.js → categoría (tag `categoria`). El título y la
// agrupación del issue salen de glitchtip-clasificar.js.
const EVENTO_A_TIPO = {
  'core.http.puerto_en_uso': 'error_arranque',
  'core.http.error_listen': 'error_arranque',
  'core.dominio.fallo_montaje': 'error_dominio_no_monta',
  'core.bus.listener_fallido': 'error_listener_bus',
  'core.dominio.fallo_apagado': 'error_apagado',
  'core.boundary.excepcion_capturada': 'error_no_capturado',
  'core.ruta.excepcion': 'error_ruta_http',
  'core.ws.servidor_error': 'error_websocket',
  'core.ws.socket_error': 'error_websocket',
  'core.logger.escritura_fallida': 'error_logger',
  'canales.conexion.fallida': 'error_conexion_plataforma',
  'canales.desconexion.fallida': 'error_conexion_plataforma',
  'canales.tiktok.conexion_fallida': 'error_conexion_tiktok',
  'canales.tiktok.error': 'error_conexion_tiktok',
  'canales.tiktok.frame_no_decodificable': 'error_tiktok_frame',
  'canales.tiktok.timeout_conexion': 'error_conexion_tiktok',
  'canales.tiktok.reconexion_fallida': 'error_reconexion_agotada',
  'canales.twitch.reconexion_fallida': 'error_conexion_twitch',
  'canales.twitch.cliente_error': 'error_conexion_twitch',
  'canales.youtube.reconexion_fallida': 'error_conexion_youtube',
  'canales.youtube.error': 'error_conexion_youtube',
  'canales.youtube.chat_estancado': 'error_chat_estancado',
  'canales.kick.sin_eventos': 'error_chat_estancado',
  'canales.kick.socket_error': 'error_conexion_kick',
  'canales.kick.reconexion_fallida': 'error_conexion_kick',
  'canales.kick.reconexion_agotada': 'error_reconexion_agotada',
  'canales.obs.conexion_fallida': 'error_conexion_obs',
  'canales.obs.replay_fallido': 'error_conexion_obs',
  'canales.obs.reconexion_agotada': 'error_reconexion_agotada',
  'sonido.tts.error_google_http': 'error_tts_google',
  'sonido.tts.error_google_timeout': 'error_tts_google',
  'auth.store.guardado_fallido': 'error_auth',
  'auth.servicio.error': 'error_auth_servicio',
  'auth.servicio.sin_respuesta': 'error_auth_servicio',
  // Login OAuth (Google/Twitch/Kick) y vincular/desvincular Twitch/Kick.
  // oauth.cancelado / oauth.timeout / *_rechazada son esperados: solo Logs.
  'electron_shell.oauth.fallido': 'error_oauth',
  'auth.plataforma.vinculacion_fallida': 'error_vinculacion_plataforma',
  'auth.plataforma.desvinculacion_fallida': 'error_vinculacion_plataforma',
  'sonido.tts.error_google_red': 'error_tts_google',
  'sonido.musica.motor_no_disponible': 'error_musica_engine',
  'sonido.musica.stream_error': 'error_musica_engine',
  'sonido.musica.busqueda_fallida': 'error_musica_engine',
  'sonido.musica.info_fallida': 'error_musica_engine',
  'sonido.musica.playlist_streamer_fallida': 'error_playlist',
  'sonido.musica.playlist_track_salteado': 'error_playlist',
  'sonido.tts.respuesta_pequena': 'error_tts_google',
  'moderacion.store.guardado_fallido': 'error_moderacion_store',
  'moderacion.store.lectura_fallida': 'error_moderacion_store',
  'moderacion.store.apartado_por_corrupcion': 'error_moderacion_store',
  'moderacion.store.backup_fallido': 'error_moderacion_store',
  'moderacion.palabras.carga_fallida': 'error_palabras_bloqueadas',
  'moderacion.palabras.guardado_fallido': 'error_palabras_bloqueadas',
  'moderacion.palabras.export_fallido': 'error_palabras_bloqueadas',
  'moderacion.policy.fallo_evaluacion': 'error_evaluacion_moderacion',
  'moderacion.rust.fallo_evaluacion': 'error_rust_chat_guard',
  'moderacion.rust.no_disponible': 'error_rust_chat_guard',
  'moderacion.accion.fallida': 'error_moderacion_accion',
  'chat.policy_fallo_evaluacion': 'error_evaluacion_moderacion',
  'configuracion.store.guardado_fallido': 'error_config_guardado',
  'configuracion.store.carga_fallida': 'error_config_carga',
  'configuracion.logs.lectura_dir_fallida': 'error_config_logs',
  'configuracion.logs.lectura_sesion_fallida': 'error_config_logs',
  'configuracion.log_cliente.recibido': 'error_interfaz',
  'electron_shell.updater.error': 'error_actualizacion',
  'electron_shell.updater.chequeo_fallido': 'error_actualizacion',
  'electron_shell.tray.creacion_fallida': 'error_bandeja',
  'electron_shell.shortcut.registro_fallido': 'error_atajo_global',
  'electron_shell.atajo_clip_fallido': 'error_atajo_global',
  'movil.qr.generacion_fallida': 'error_qr_movil',
  'overlay.fondo.borrado_fallido': 'error_overlay_fondo',
  'reporte_bug.discord.envio_fallido': 'error_reporte_bug_discord',
  'reporte_bug.envio_fallido': 'error_reporte_bug_discord',
  'promo.autopromocion.fallo_callback': 'error_autopromo',
  'clips.marcado.fallido': 'error_clip_no_marcado',
  'idioma.dict.carga_fallida': 'error_diccionario_idioma',
  // Interfaz de overlays: reportarFallo (interfaz/compartido/reportar-fallo.js) solo envia lo que no es culpa del
  // usuario. Los de nivel warn (p. ej. .epik ilegible en OBS) quedan en el log de sesion y en Logs, sin issue.
  'interfaz.editor.ajustes_corruptos': 'error_editor_ajustes',
  // Subidas a las bibliotecas del editor (imagenes / GIFs / sonidos): disco lleno, permisos, antivirus.
  'imagenes.subir.fallida': 'error_biblioteca_archivos',
  'gifs.subir.fallida': 'error_biblioteca_archivos',
  // MCP — todo error del subsistema (Fase 5). El cap por fingerprint
  // (CAP_ISSUES_POR_TIPO) evita que un tool roto en loop llene el panel.
  'mcp.tool.excepcion': 'error_mcp_tool',
  'mcp.transport.error': 'error_mcp_transport',
  'mcp.registro.tool_duplicada': 'error_mcp_registro',
  'mcp.registro.schema_invalido': 'error_mcp_registro',
  'mcp.estado.provider_fallido': 'error_mcp_estado',
};

// Errores de conexión ESPERADOS: el streamer tiene un canal guardado que no
// está transmitiendo ahora mismo. No son bugs — la app reintenta y reporta el
// fallo. Saturan GlitchTip y tapan los errores reales (socket muerto, sign
// server caído). Se degradan: quedan en Logs / breadcrumbs, no generan issue.
//
// ponytail: match por substring del texto libre del error, case-insensitive.
// Frágil si la lib cambia el copy (tiktok-live-connector: UserOfflineError;
// youtube-chat: "Live Stream was not found"). No hay un `code`/`type` estable
// que llegue hasta acá — `readTikTokError` ya colapsó `err.info` a texto. Si
// aparece un caso nuevo de "canal no en vivo", sumar el patrón a esta lista.
const ERRORES_CONEXION_ESPERADOS = [
  "isn't online",           // TikTok — "The requested user isn't online :("
  'tiktok requires login',  // TikTok — AuthRequiredError: el live redirige a /login (GlitchTip #77); la UI ya pide iniciar sesion
  'live stream was not found', // YouTube — canal sin directo activo
  'client version was not found', // YouTube — idem
  'live has ended',         // TikTok/YouTube — el directo terminó
  'user_not_found',
];

function esErrorConexionEsperado(e) {
  if (!e.event.startsWith('canales.')) return false;
  if (e.data && isCanalSinDirecto(e.data)) return true;
  const txt = String((e.data && e.data.error) || e.message || '').toLowerCase();
  return ERRORES_CONEXION_ESPERADOS.some((p) => txt.includes(p));
}

// warn que se promueven a issue (fallos que el usuario sí sufre — se le corta
// el chat, se rompe yt-dlp — pero que el código loguea como warn).
const WARN_PROMOVIDOS = new Set([
  'canales.obs.reconexion_agotada',
  'canales.tiktok.reconexion_fallida',
  'canales.tiktok.error',
  'canales.tiktok.frame_no_decodificable',
  'canales.tiktok.timeout_conexion',
  'canales.youtube.chat_estancado',
  'canales.youtube.error',
  // 'sonido.tts.respuesta_pequena' NO se promueve: es un fallo externo
  // transitorio (Google rate-limitea devolviendo vacío) que en una racha mala
  // dispara decenas por minuto. Queda igual en la sección Logs (warn+).
  // 'canales.kick.sin_eventos' tampoco: el watchdog ya no da falso positivo en
  // canales tranquilos (se re-arma con cualquier frame Pusher), y si igual
  // dispara es un flap de socket que se resuelve solo — ruido en el panel.
  'canales.kick.socket_error',
  'canales.kick.reconexion_agotada',
  'canales.obs.conexion_fallida',
  'sonido.musica.motor_no_disponible',
  'sonido.musica.stream_error',
  'sonido.musica.busqueda_fallida',
  'sonido.musica.info_fallida',
  'sonido.musica.playlist_streamer_fallida',
  'configuracion.store.carga_fallida',
  'configuracion.logs.lectura_dir_fallida',
  'configuracion.logs.lectura_sesion_fallida',
  'moderacion.store.lectura_fallida',
  'promo.autopromocion.fallo_callback',
  'reporte_bug.envio_fallido',
  'electron_shell.updater.chequeo_fallido',
  'electron_shell.shortcut.registro_fallido',
  'electron_shell.atajo_clip_fallido',
  'auth.plataforma.vinculacion_fallida',
  'auth.plataforma.desvinculacion_fallida',
  // El usuario no puede loguearse/usar la cuenta y el error que ve es el
  // generico "Servicio de cuentas no disponible" (sin la causa real). Sin
  // esto no quedaba ningun rastro en GlitchTip — el mapeo a
  // error_auth_servicio ya existia en EVENTO_A_TIPO pero nunca se usaba
  // porque faltaba la promocion.
  'auth.servicio.error',
  'auth.servicio.sin_respuesta',
  'idioma.dict.carga_fallida',
  'moderacion.rust.no_disponible', // solo se loguea con rustGuardEnabled=true
]);

// Diagnostico de conexion (agregados sin PII): va a la seccion Logs aunque sea
// info, no ocupa breadcrumbs y nunca genera issue.
function esEventoDiagnostico(evento) {
  return evento.startsWith('canales.tiktok.diag_') || evento === 'electron_shell.equipo.estado';
}

// Cola del log de sesión como texto (para meterla en el context del issue —
// GlitchTip no guarda attachments). Lectura directa del tail, saneada.
function colaLog(logger, maxBytes = 12 * 1024) {
  try {
    const p = logger && logger.getSessionLogPath && logger.getSessionLogPath();
    if (!p) return null;
    const stat = fs.statSync(p);
    const start = Math.max(0, stat.size - maxBytes);
    const fd = fs.openSync(p, 'r');
    try {
      const buf = Buffer.alloc(stat.size - start);
      if (buf.length) fs.readSync(fd, buf, 0, buf.length, start);
      return sanear(buf.toString('utf8')).slice(-maxBytes);
    } finally {
      fs.closeSync(fd);
    }
  } catch (_) {
    return null;
  }
}

// Foto del estado de la app al momento de un error.
function estadoApp() {
  let config = null;
  try { if (estado.bus) estado.bus.emit('config:get', (c) => { config = c; }); } catch (_) { /* noop */ }
  return {
    plataformas_conectadas: [...estado.plataformasConectadas].join(', ') || 'ninguna',
    obs_conectado: estado.obsConectado,
    minutos_sesion: Math.round((Date.now() - estado.sesionInicio) / 60000),
    voz_tts: (config && config.ttsVoiceLang) || null,
    musica: config ? Boolean(config.musicEnabled) : null,
    playlist: config ? Boolean(config.playlistEnabled) : null,
    filtro_idioma: config ? Boolean(config.langFilterEnabled) : null,
    filtro_diccionario: config ? Boolean(config.dictFilterEnabled) : null,
    limite_mensajes: config ? Boolean(config.rateLimitEnabled) : null,
    mcp_habilitado: config ? (config.mcpEnabled !== false) : null,
    mcp_destructivas: config ? Boolean(config.mcpDestructiveToolsEnabled) : null,
  };
}

// Campos que llevan identidad de un espectador. El mirror de 'log:entry'
// (core/logger.js espeja TODO log, sin filtro de nivel) trae eventos info con
// identidad completa — moderacion.filtro.mensaje_bloqueado {nick,userId,key},
// movil.* {ip}, sonido.musica.* {user,query} — que acá terminarían como
// breadcrumb + sección Logs. Los issues reales usan otro path (reportarIssue),
// que arma su propio contexto y no toca esto.
const CAMPOS_IDENTIDAD = ['userId', 'nick', 'user', 'username', 'ip', 'key', 'query', 'texto', 'comment'];

function recortarData(data) {
  if (!data || typeof data !== 'object') return undefined;
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    if (k === 'stack') continue;
    if (CAMPOS_IDENTIDAD.includes(k)) continue;
    // De stderr importa el final, que es donde esta el motivo.
    if (typeof v === 'string') out[k] = k === 'stderrTail' ? sanear(v).slice(-600) : sanear(v).slice(0, 300);
    else if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

// El mensaje del log suele interpolar el nick/ip/usuario ("Mensaje bloqueado de
// Fulano", "Panel movil emparejado desde 192.168.1.5"). Redacta cualquier valor
// de campo de identidad que aparezca literal en el texto, además del scrubbing
// de rutas home de sanear().
function sanearMensajeEvento(e) {
  let m = sanear(String((e && (e.message || e.event)) || ''));
  const d = e && e.data;
  if (d && typeof d === 'object') {
    for (const k of CAMPOS_IDENTIDAD) {
      const v = d[k];
      if (typeof v === 'string' && v.length >= 3) m = m.split(v).join(`<${k}>`);
    }
  }
  return m;
}

function init({ appVersion, isDebug, userDataDir, logger }) {
  estado.logger = logger || null;
  if (!Sentry) {
    if (logger) logger.log(
      'info', 'electron-shell', 'electron-shell/glitchtip.js#init', 'glitchtip.sdk.ausente',
      'Dependencia @sentry/electron no instalada — error tracking desactivado', {}
    );
    return false;
  }

  const dsn = resolverDsn(userDataDir);
  if (!dsn) return false;

  try {
    Sentry.init({
      dsn,
      release: `tiktok-tts@${appVersion || '0'}`,
      environment: isDebug ? 'dev' : 'production',
      tracesSampleRate: 0.05,   // Fase 8 — muestreo minimo de performance
      enableLogs: true,          // Fase 7 — seccion Logs de GlitchTip
      maxBreadcrumbs: 150,       // Fase 1 — trail largo de eventos antes del fallo
      beforeSend(event) {
        if (event.message) event.message = sanear(event.message);
        if (event.exception && Array.isArray(event.exception.values)) {
          for (const v of event.exception.values) {
            if (v && v.value) v.value = sanear(v.value);
          }
        }
        return event;
      },
    });
    estado.enabled = true;

    // Fase 8 — inyecta el tracing real en el contrato de performance. Los
    // dominios llaman perf.span(...) sin saber de Sentry.
    try {
      const perf = require('../core/contracts/perf');
      perf.span = (name, attributes, fn) => Sentry.startSpan({ name, attributes: attributes || undefined }, fn);
    } catch (_) { /* si falla, el contrato queda en passthrough */ }
  } catch (error) {
    if (logger) logger.log(
      'error', 'electron-shell', 'electron-shell/glitchtip.js#init', 'glitchtip.init.fallido',
      `No se pudo inicializar GlitchTip: ${error.message}`, { error: error.message, stack: error.stack }
    );
    return false;
  }

  try {
    const m = marcarInstalacionCompartida(userDataDir || app.getPath('userData'), appVersion, 'glitchtip-instalacion.json');
    Sentry.setContext('instalacion', {
      primera_apertura: m.primera,
      actualizada_desde: m.actualizada ? m.desde : null,
      version: appVersion || null,
    });
    Sentry.setTag('primera_apertura', m.primera ? 'si' : 'no');
  } catch (_) { /* best-effort */ }

  if (logger) logger.log(
    'info', 'electron-shell', 'electron-shell/glitchtip.js#init', 'glitchtip.init.ok',
    'GlitchTip activo', { release: `tiktok-tts@${appVersion || '0'}`, environment: isDebug ? 'dev' : 'production' }
  );
  return true;
}

function reportarIssue(e, logger) {
  const esError = e.level === 'error' || e.level === 'fatal';
  const esWarnPromovido = e.level === 'warn' && WARN_PROMOVIDOS.has(e.event);
  if (!esError && !esWarnPromovido) return;

  // Canal guardado que no está en vivo: esperado, no es issue (sigue en Logs
  // y breadcrumbs, que ya se registraron aguas arriba en el handler de log:entry).
  if (esErrorConexionEsperado(e) || esRuido(e)) return;

  if (estado.issuesEnviados >= CAP_ISSUES_SESION) {
    if (!estado.capAvisado) {
      estado.capAvisado = true;
      if (logger) logger.log(
        'warn', 'electron-shell', 'electron-shell/glitchtip.js#reportarIssue', 'glitchtip.cap_sesion',
        `Se alcanzó el cap de ${CAP_ISSUES_SESION} issues por sesión`, {}
      );
    }
    return;
  }

  let tipo = EVENTO_A_TIPO[e.event];
  if (!tipo) {
    if (!esError) return;
    tipo = `error_${String(e.domain || 'desconocido').replace(/[^a-z_]/gi, '_')}`;
  }
  const esErrorVentana = e.event === 'configuracion.log_cliente.recibido';
  const esRenderer = esErrorVentana || e.domain === 'interfaz';
  const src = esRenderer ? String((e.data && e.data.source) || 'principal') : null;
  if (esErrorVentana && src.startsWith('overlay:')) tipo = 'error_overlay';
  const issue = clasificar(e);
  const claveCap = issue.fingerprint.join('|');

  // Techo por causa: una racha de la misma falla no debe llenar el panel ni
  // agotar el cap de sesión, y no debe tapar a las demás causas.
  const vistos = (estado.issuesPorTipo.get(claveCap) || 0) + 1;
  estado.issuesPorTipo.set(claveCap, vistos);
  if (vistos > CAP_ISSUES_POR_TIPO) {
    if (vistos === CAP_ISSUES_POR_TIPO + 1 && logger) logger.log(
      'warn', 'electron-shell', 'electron-shell/glitchtip.js#reportarIssue', 'glitchtip.cap_tipo',
      `Cap de ${CAP_ISSUES_POR_TIPO} issues alcanzado para "${issue.nombre}: ${issue.mensaje}" — se silencian los siguientes esta sesión`,
      { tipo }
    );
    return;
  }

  const err = new Error(issue.mensaje);
  err.name = issue.nombre;
  const stack = e.stack || (e.data && e.data.stack);
  if (stack) err.stack = `${issue.nombre}: ${issue.mensaje}
${sanear(String(stack))}`;

  // Fase 4 — logs locales de la UI que vinieron con el error del renderer.
  if (esRenderer && Array.isArray(e.data && e.data.recientes)) {
    for (const r of e.data.recientes) {
      try {
        Sentry.addBreadcrumb({
          category: `ui:${(r && r.source) || 'client'}`,
          message: sanear(String((r && r.message) || '')).slice(0, 300),
          level: SENTRY_NIVEL[r && r.level] || 'info',
        });
      } catch (_) { /* noop */ }
    }
  }

  const contexts = {
    detalle: { funcion: e.function || null, fuente: src || null, texto: sanearMensajeEvento(e), error: sanear(String((e.data && e.data.error) || '')) },
    estado_app: estadoApp(),
  };
  const datos = recortarData(e.data);
  if (datos) contexts.datos = datos;
  const cola = colaLog(logger);
  if (cola) contexts.log_cola = { texto: cola };

  const tags = {
    dominio: e.domain || 'desconocido',
    evento: e.event,
    categoria: tipo,
    area: issue.area,
    causa: issue.causa,
    gravedad: issue.gravedad,
    origen_falla: issue.origen,
    origen: esRenderer ? (src.startsWith('overlay:') ? 'overlay' : 'ventana') : 'backend',
  };

  // Ficha del frame ilegible de TikTok (tiktok-live-client): context completo
  // mas dos tags para poder agrupar y contar en el panel.
  const frame = e.data && e.data.frame;
  if (frame) {
    contexts.frame = frame;
    tags.frame_socket_chat = frame.isWebcastSocket ? 'si' : 'no';
    tags.frame_tipo = String(frame.payloadType || 'ilegible').slice(0, 40);
  }

  // Fase 5 — contexto extra para issues del subsistema MCP. Solo NOMBRES de
  // args, nunca valores (misma regla que aptabase config_changed).
  if (e.domain === 'mcp') {
    contexts.mcp = {
      tool: (e.data && e.data.tool) || null,
      code: (e.data && e.data.code) || null,
      ms: (e.data && e.data.ms) || null,
      args_keys: (e.data && Array.isArray(e.data.argsKeys)) ? e.data.argsKeys.join(', ') : null,
    };
    if (e.data && e.data.tool) tags.mcp_tool = String(e.data.tool);
  }

  Sentry.captureException(err, {
    level: e.level === 'fatal' ? 'fatal' : (esWarnPromovido ? 'warning' : 'error'),
    tags,
    fingerprint: issue.fingerprint,
    contexts,
  });
  estado.issuesEnviados++;

  // Fase 6 — "sesión problemática": muchos errores en poco tiempo
  const ahora = Date.now();
  estado.erroresRecientes.push(ahora);
  estado.erroresRecientes = estado.erroresRecientes.filter((t) => ahora - t < 5 * 60 * 1000);
  if (estado.erroresRecientes.length > 10 && !estado.sesionProblematicaAvisada) {
    estado.sesionProblematicaAvisada = true;
    Sentry.captureMessage('Sesión con muchos errores en poco tiempo', {
      level: 'warning',
      tags: { tipo: 'sesion_problematica' },
      contexts: { estado_app: estadoApp() },
    });
  }
}

function attach(bus, logger) {
  if (!estado.enabled || !bus || !Sentry) return;
  estado.bus = bus;

  // Estado de plataformas/OBS: alimenta el tag canal_* y el context de cada issue.
  bus.on('canal:estado', (p) => {
    try {
      if (!p) return;
      if (['tiktok', 'twitch', 'youtube', 'kick'].includes(p.platform)) {
        const clave = `${p.platform}:${p.channel || ''}`;
        if (p.state === 'conectado') {
          estado.plataformasConectadas.add(clave);
          Sentry.setTag(`canal_${p.platform}`, String(p.channel || ''));
        } else if (p.state === 'auth-requerida') {
          // Nunca llego a 'conectado': sin esto el issue/breadcrumb pierde el canal.
          Sentry.setTag(`canal_${p.platform}`, String(p.channel || ''));
        } else if (p.state === 'desconectado') {
          estado.plataformasConectadas.delete(clave);
        }
      } else if (p.platform === 'obs') {
        if (p.state === 'conectado') estado.obsConectado = true;
        else if (p.state === 'desconectado') estado.obsConectado = false;
      }
    } catch (_) { /* noop */ }
  });

  // Fuente única: el espejo de logs. Cada entrada → breadcrumb (Fase 1) +
  // sección Logs si es warn+ (Fase 7) + issue si es error / warn-promovido.
  bus.on('log:entry', (e) => {
    try {
      if (!e || !e.event) return;
      if (/^(glitchtip|telemetria|aptabase)\./.test(e.event) || e.event.startsWith('reporte_bug.error')) return;

      const nivel = SENTRY_NIVEL[e.level] || 'info';

      const esDiagnostico = esEventoDiagnostico(e.event);

      // Fase 1 — breadcrumb (salvo ruido de alta frecuencia)
      if (!esDiagnostico && !RUIDO_BREADCRUMB.has(e.event)) {
        Sentry.addBreadcrumb({
          category: e.domain || 'app',
          message: `${e.event} — ${sanearMensajeEvento(e)}`.slice(0, 300),
          level: nivel,
          data: recortarData(e.data),
        });
      }

      // Fase 7 — sección Logs: warn y arriba, mas el diagnostico de conexion
      if ((esDiagnostico || e.level === 'warn' || e.level === 'error' || e.level === 'fatal') && Sentry.logger) {
        const fn = Sentry.logger[nivel] || Sentry.logger.warn;
        try {
          fn(sanearMensajeEvento(e), {
            dominio: e.domain || 'desconocido',
            evento: e.event,
            funcion: e.function || undefined,
            ...(recortarData(e.data) || {}),
          });
        } catch (_) { /* noop */ }
      }

      reportarIssue(e, logger);
    } catch (_) { /* nunca romper por el error tracker */ }
  });

  // Fase 3 — el botón "Reportar bug" también a GlitchTip
  bus.on('reporte-bug:enviado', (p) => {
    try {
      const cola = colaLog(logger, 24 * 1024);
      Sentry.captureMessage(`Reporte manual: ${(p && p.descripcion) || 'sin descripción'}`.slice(0, 400), {
        level: 'info',
        tags: { tipo: 'reporte_manual' },
        contexts: {
          estado_app: estadoApp(),
          reporte: { extra: (p && p.extra) || null, version: (p && p.version) || null },
          ...(cola ? { log_cola: { texto: cola } } : {}),
        },
      });
    } catch (_) { /* noop */ }
  });

  if (logger) logger.log(
    'info', 'electron-shell', 'electron-shell/glitchtip.js#attach', 'glitchtip.conector.enganchado',
    'GlitchTip enganchado al bus', {}
  );
}

// Correlaciona cada issue con la sesion del panel de telemetria-tts (INT-024).
// Ids generados localmente (hash / UUID), no PII de terceros.
function setTelemetryIdentity(identity) {
  if (!estado.enabled || !Sentry || !identity) return;
  try {
    Sentry.setTag('telemetry_session_id', identity.sessionId);
    Sentry.setTag('telemetry_machine_id', identity.machineId);
  } catch (_) { /* best-effort */ }
}

async function shutdown() {
  if (!estado.enabled || !Sentry) return;
  try { await Sentry.close(1500); } catch (_) { /* best-effort */ }
}

module.exports = {
  init,
  attach,
  setTelemetryIdentity,
  shutdown,
  esErrorConexionEsperado, // export para tests (bug 07)
  esEventoDiagnostico,     // export para tests
  recortarData,            // export para tests (scrub de PII en breadcrumbs/Logs)
  sanearMensajeEvento,     // idem
  get enabled() { return estado.enabled; },
};
