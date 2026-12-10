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
 * M01/M02/M03 (TikTok/YouTube/Discord) NO estan aca: necesitan ventanas de
 * Electron/OAuth propias, pendientes de los datos que faltan (ver charla).
 * M08 (TTS leidos) tampoco: falta la señal del renderer, que hoy no existe.
 */
let sesion = null;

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

    return { rutas: 1, listeners: 2 };
  },

  shutdown() {
    if (sesion) sesion.detener();
  },
};
