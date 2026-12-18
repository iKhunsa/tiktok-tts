'use strict';

const crypto = require('crypto');
const { iniciarEstado, guardar, MAX_PENDIENTES, VENTANA_MS } = require('./estado');
const { enviarLote } = require('./enviar-lote');

const LOTE_MAX = 50;
const ESPERA_ENVIO_MS = 3000; // junta los eventos de una rafaga en un solo envio
// Eventos repetibles: solo se envian a razon de este maximo por sesion para no inundar.
const MAX_REPETIBLES_POR_SESION = 20;
const REPETIBLES = new Set(['connect.attempt', 'connect.failed', 'tts.failed', 'session.heartbeat', 'channel.submitted']);

const NOOP = { activa: false, registrar() {}, enviar: async () => {}, estado: null };

/**
 * Telemetria de primera sesion para una instalacion nueva. Si la instalacion ya existia, ya vencio la ventana
 * de 24 h o el servidor dijo accept:false, devuelve un objeto inerte: no se envia nada.
 * Solo codigos y numeros en props: nunca contenido de mensajes ni nombres de canal.
 */
function crearPrimeraSesion({
  dataDir, url, token, identity, appVersion, usoPrevio, logger, ahora = Date.now, fetchImpl, esperar = setTimeout,
}) {
  const estado = iniciarEstado(dataDir, { ahora: ahora(), appVersion, usoPrevio });
  if (estado.done) return { ...NOOP, estado };

  const inicioSesion = ahora();
  const repetidos = new Map();
  let temporizador = null;
  let enviando = false;
  let pausadoHasta = 0;
  let fallos = 0;

  const terminar = (motivo) => {
    Object.assign(estado, { done: true, motivo, pendientes: [] });
    guardar(dataDir, estado);
  };

  async function enviar() {
    if (estado.done || enviando || !estado.pendientes.length || ahora() < pausadoHasta) return;
    if (ahora() - estado.installedAt >= VENTANA_MS) return terminar('expirada');
    enviando = true;
    const lote = estado.pendientes.slice(0, LOTE_MAX);
    try {
      const resultado = await enviarLote({
        url, token, fetchImpl, fallos: fallos + 1,
        cuerpo: {
          machine_id: identity.machineId, session_id: identity.sessionId, session_number: estado.sessions,
          app_version: appVersion, first_installed_version: estado.firstVersion,
          os: { release: identity.os && identity.os.release, locale: identity.os && identity.os.locale }, events: lote,
        },
      });
      if (resultado === 'terminada') return terminar('servidor');
      if (typeof resultado === 'object') {
        fallos += 1;
        pausadoHasta = ahora() + resultado.reintentar;
        logger.log('debug', 'telemetria', 'telemetria/primera-sesion#enviar', 'telemetria.primera_sesion.reintento',
          `Primera sesion: se reintenta en ${Math.round(resultado.reintentar / 1000)} s`, { esperaMs: resultado.reintentar });
        return;
      }
      fallos = 0;
      const enviados = new Set(lote.map((e) => e.event_id));
      estado.pendientes = estado.pendientes.filter((e) => !enviados.has(e.event_id)); // entregado o lote invalido
      guardar(dataDir, estado);
    } finally {
      enviando = false;
    }
  }

  function programarEnvio() {
    if (temporizador) return;
    temporizador = esperar(() => { temporizador = null; return enviar().catch(() => {}); }, ESPERA_ENVIO_MS);
    if (temporizador && temporizador.unref) temporizador.unref();
  }

  // `props` solo con codigos. Un paso unico (first_open, chat.first_message...) se anota una vez en toda la vida.
  function registrar(nombre, props = {}) {
    if (estado.done) return;
    if (REPETIBLES.has(nombre)) {
      const n = (repetidos.get(nombre) || 0) + 1;
      repetidos.set(nombre, n);
      if (n > MAX_REPETIBLES_POR_SESION) return;
    } else if (Object.hasOwn(estado.pasos, nombre)) {
      return;
    }
    const ahoraMs = ahora();
    if (!Object.hasOwn(estado.pasos, nombre)) estado.pasos[nombre] = ahoraMs - estado.installedAt;
    estado.seq += 1;
    estado.pendientes.push({
      event_id: crypto.randomUUID(), name: nombre, ts: new Date(ahoraMs).toISOString(), seq: estado.seq,
      ms_since_install: ahoraMs - estado.installedAt, ms_since_session_start: ahoraMs - inicioSesion, props,
    });
    if (estado.pendientes.length > MAX_PENDIENTES) estado.pendientes = estado.pendientes.slice(-MAX_PENDIENTES);
    guardar(dataDir, estado);
    programarEnvio();
  }

  return { activa: true, registrar, enviar, estado };
}

module.exports = { crearPrimeraSesion, NOOP, REPETIBLES, MAX_REPETIBLES_POR_SESION };
