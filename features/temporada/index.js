'use strict';

const express = require('express');
const temporadaContract = require('../../core/contracts/temporada');
const { SEASON_ID } = require('./season-id');
const { plataformasActivas } = require('./plataformas-activas');
const { crearSesionDeStream } = require('./stream-session');

/**
 * "Sensores" de las misiones del Pase de Winter Season que se pueden medir
 * con eventos internos de la app (M04/M05/M07/M09), mas la ruta que alimenta
 * la unica que depende del frontend (M06, overlay usado). Nunca decide nada
 * de dinero ni de si una mision esta completa -- eso es 100% servicio-cuentas
 * (temporada/misiones/, Fase 3 del backend); esto solo junta la señal y la
 * reporta via el contrato de /auth (temporadaContract), que es no-op sin
 * sesion/servicio configurado.
 *
 * M01 (TikTok): ventana de Electron con la sesion de TikTok del streamer; confirma el follow (llamada de red + relacion
 * del perfil), tambien el de quien no seguia aun -- ver electron-shell/verificar-follow-tiktok.js y follow-tiktok.js.
 * M02/M03 (YouTube, Discord) SI estan, pero por decision de producto
 * (simpleza, sin verificacion real) se marcan completas con el solo clic del
 * boton -- ver MISIONES_POR_CLIC abajo. No hay chequeo de que el streamer
 * realmente se haya suscripto/unido; es honor system a proposito.
 * M08 (TTS leidos): lo cuenta el renderer (nucleo/tts/contar-tts-leido.js) y lo avisa en lotes a /tts-leidos.
 */
let sesion = null;

// Unicas 2 misiones honor-system (ver comentario arriba) -- blanquear esto
// evita que /mision-click sirva para completar CUALQUIER mision con un solo
// POST (multistream, canciones_chat, etc. siguen necesitando el evento real).
// Igual al tope por llamada de servicio-cuentas (temporada/misiones/topes-progreso.js).
const TOPE_TTS_POR_LLAMADA = 20;

const MISIONES_POR_CLIC = new Set(['sub_youtube', 'join_discord']);

module.exports = {
  name: 'temporada',

  register({ app, bus, logger }) {
    sesion = crearSesionDeStream({
      onTick: (segundos) => {
        temporadaContract.reportarProgreso({ seasonId: SEASON_ID, objetivoTipo: 'stream_seconds', delta: segundos })
          .catch((err) => logger.log('debug', 'temporada', 'temporada/index.js#onTick', 'temporada.progreso.error',
            `Fallo reportando stream_seconds: ${err.message}`, { error: err.message }));
      },
      onMultistream: () => {
        temporadaContract.reportarProgreso({ seasonId: SEASON_ID, objetivoTipo: 'multistream', delta: 1 })
          .catch((err) => logger.log('debug', 'temporada', 'temporada/index.js#onMultistream', 'temporada.progreso.error',
            `Fallo reportando multistream: ${err.message}`, { error: err.message }));
      },
    });

    // Mismo evento que ya usa /promo para el conteo total de canales (trae
    // las 4 plataformas en un solo payload, mejor fuente que sumar a mano
    // 'conectado'/'desconectado' por canal).
    bus.on('canal:estado', (payload) => {
      if (!payload || payload.state !== 'lista-canales') return;
      sesion.actualizar(plataformasActivas(payload));
    }, 'temporada');

    // Solo la rama de advance-queue.js que viene de !p (chat) emite esto con
    // requestedBy seteado; la playlist automatica nunca cuenta para M09.
    bus.on('musica:pista-reproduciendo', (payload) => {
      if (!payload?.track?.requestedBy) return;
      temporadaContract.reportarProgreso({ seasonId: SEASON_ID, objetivoTipo: 'canciones_chat', delta: 1 })
        .catch((err) => logger.log('debug', 'temporada', 'temporada/index.js#musica', 'temporada.progreso.error',
          `Fallo reportando canciones_chat: ${err.message}`, { error: err.message }));
    }, 'temporada');

    // M06: la UI (Shop/configurador de overlays) llama esto cuando el
    // streamer elige USAR una skin -- "overlay utilizado", ver charla sobre
    // por que no hay una señal de backend ya existente para esto.
    app.post('/api/temporada/overlay-usado', express.json(), (req, res) => {
      const skin = req.body && req.body.skin;
      if (!skin || typeof skin !== 'string') return res.status(400).json({ error: 'Se requiere skin', errorKey: 'errors.invalidBody' });
      temporadaContract.reportarValorDistinto({ seasonId: SEASON_ID, objetivoTipo: 'overlays_distintos', valor: skin })
        .catch((err) => logger.log('debug', 'temporada', 'temporada/index.js#overlayUsado', 'temporada.progreso.error',
          `Fallo reportando overlays_distintos: ${err.message}`, { error: err.message }));
      res.json({ ok: true });
    });

    // M02/M03 "honor system": el boton de la mision abre el link oficial
    // (YouTube/Discord) y, en el mismo clic, llama esto -- se cuenta como
    // hecho apenas se aprieta, nunca se confirma que de verdad se suscribio
    // o se unio. Decision de producto, no un bug.
    app.post('/api/temporada/mision-click', express.json(), async (req, res) => {
      const objetivoTipo = req.body && req.body.objetivoTipo;
      if (!MISIONES_POR_CLIC.has(objetivoTipo)) {
        return res.status(400).json({ error: 'objetivoTipo invalido para mision-click', errorKey: 'errors.invalidBody' });
      }
      // Se espera el reporte: la UI reclama la recompensa justo despues y necesita la mision ya completa en el servidor.
      await temporadaContract.reportarProgreso({ seasonId: SEASON_ID, objetivoTipo, delta: 1 })
        .catch((err) => logger.log('debug', 'temporada', 'temporada/index.js#misionClick', 'temporada.progreso.error',
          `Fallo reportando ${objetivoTipo}: ${err.message}`, { error: err.message }));
      res.json({ ok: true });
    });

    // M08: el renderer avisa en lotes cuantos mensajes del chat termino de leer el TTS. El servidor topa 20 por llamada,
    // asi que un lote grande se reparte. ponytail: sin id de stream; el tope por llamada y el rate-limit del servidor son
    // el unico freno a un cliente tramposo. Agregar stream_id si se ve abuso.
    app.post('/api/temporada/tts-leidos', express.json(), async (req, res) => {
      const cantidad = req.body && req.body.cantidad;
      if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 500) {
        return res.status(400).json({ error: 'cantidad invalida', errorKey: 'errors.invalidBody' });
      }
      for (let resto = cantidad; resto > 0; resto -= TOPE_TTS_POR_LLAMADA) {
        await temporadaContract.reportarProgreso({ seasonId: SEASON_ID, objetivoTipo: 'tts_leidos', delta: Math.min(resto, TOPE_TTS_POR_LLAMADA) });
      }
      res.json({ ok: true });
    });

    // M01: a diferencia de mision-click, esta SI espera un resultado real --
    // nunca reporta progreso si no pudo confirmar que el streamer sigue el
    // canal (fail-closed). El chequeo en si (ventana + lectura del JSON
    // interno de TikTok, mas confiable que adivinar un selector de boton) es
    // de electron-shell/verificar-follow-tiktok.js -- ya existia, hecho en
    // paralelo; este endpoint solo le agrega el reporte al backend real.
    app.post('/api/temporada/verificar-tiktok', express.json(), async (req, res) => {
      // Require perezoso: quien nunca usa esto no carga Electron al arrancar.
      const { verificarFollowTiktok } = require('../../electron-shell/verificar-follow-tiktok');
      let siguiendo = false;
      try {
        siguiendo = await verificarFollowTiktok(logger);
      } catch (err) {
        logger.log('warn', 'temporada', 'temporada/index.js#verificarTiktok', 'temporada.tiktok.chequeo_fallido',
          `No se pudo abrir/chequear la ventana de TikTok: ${err.message}`, { error: err.message });
      }
      if (siguiendo) {
        await temporadaContract.reportarProgreso({ seasonId: SEASON_ID, objetivoTipo: 'follow_tiktok', delta: 1 }).catch(() => {});
      }
      res.json({ completada: siguiendo });
    });

    return { rutas: 4, listeners: 2 };
  },

  shutdown() {
    if (sesion) sesion.detener();
  },
};
