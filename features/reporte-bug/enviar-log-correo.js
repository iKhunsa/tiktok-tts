'use strict';

const crypto = require('crypto');
const { promisify } = require('util');
const gzip = promisify(require('zlib').gzip);
const fs = require('fs');
const os = require('os');
const { getWebhookConfigValue } = require('../../core/webhook-config');
const { readFileTail } = require('./read-file-tail');
const { redactarSecretos } = require('./redactar-secretos');

const MAX_GZ_BYTES = 24 * 1024 * 1024; // el servicio acepta 25 MB de body
const MAX_RAW_BYTES = 200 * 1024 * 1024;
const MIN_RAW_BYTES = 1024 * 1024;
const ALFABETO_ID = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TIMEOUT_MS = 60000;

/** ID corto que une el ticket de Discord con el correo del log. */
function nuevoIdReporte() {
  const codigo = Array.from(crypto.randomBytes(6), (b) => ALFABETO_ID[b % ALFABETO_ID.length]).join('');
  return `TLT-${codigo}`;
}

/** Log comprimido y sin secretos; si no cabe, se recorta por el principio (lo reciente importa mas). */
async function comprimirLog(logFilePath) {
  const { size } = await fs.promises.stat(logFilePath);
  let rawCap = MAX_RAW_BYTES;
  for (;;) {
    const raw = await readFileTail(logFilePath, rawCap);
    const gz = await gzip(redactarSecretos(raw.toString('utf8')));
    if (gz.length <= MAX_GZ_BYTES || rawCap <= MIN_RAW_BYTES) {
      return { gz, truncated: size > rawCap };
    }
    rawCap = Math.floor(rawCap / 2);
  }
}

/**
 * Manda el log completo al servicio rust-reportes-tts (que lo reenvia por correo).
 * Devuelve true/false; nunca lanza, para no romper el reporte a Discord.
 */
async function enviarLogPorCorreo(logger, { reportId, email, discordNick, appVersion, canales, description, extra, cuenta }, logFilePath) {
  const url = getWebhookConfigValue('logsReportUrl').value;
  const appKey = getWebhookConfigValue('logsReportKey').value;
  if (!url || !appKey || !logFilePath) {
    logger.log('warn', 'reporte-bug', 'reporte-bug/enviar-log-correo.js#enviarLogPorCorreo', 'reporte_bug.correo.no_configurado',
      'Servicio de reportes no configurado: no se envia el log por correo', { reportId });
    return false;
  }

  try {
    const { gz, truncated } = await comprimirLog(logFilePath);
    const form = new FormData();
    form.append('email', email);
    form.append('reportId', reportId);
    form.append('discordNick', discordNick);
    form.append('channels', canales);
    form.append('accountId', cuenta.id);
    form.append('plan', cuenta.plan);
    form.append('description', description);
    form.append('extra', extra || '');
    form.append('os', `${os.platform()} ${os.release()}`);
    form.append('appVersion', appVersion);
    form.append('truncated', String(truncated));
    form.append('log', new Blob([gz], { type: 'application/gzip' }), `${reportId}.log.gz`);

    const resp = await fetch(`${url.replace(/\/$/, '')}/v1/logs`, {
      method: 'POST',
      headers: { 'X-App-Key': appKey },
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

    logger.log('info', 'reporte-bug', 'reporte-bug/enviar-log-correo.js#enviarLogPorCorreo', 'reporte_bug.correo.enviado',
      `Log enviado por correo (${gz.length} bytes gz)`, { reportId, bytes: gz.length, truncated });
    return true;
  } catch (error) {
    logger.log('warn', 'reporte-bug', 'reporte-bug/enviar-log-correo.js#enviarLogPorCorreo', 'reporte_bug.correo.fallido',
      `No se pudo enviar el log por correo: ${error.message}`, { reportId, error: error.message });
    return false;
  }
}

module.exports = { enviarLogPorCorreo, nuevoIdReporte, comprimirLog };
