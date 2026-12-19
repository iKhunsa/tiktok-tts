'use strict';

const os = require('os');
const { cuentaActual } = require('../cuenta-actual');
const { copiarLogADescargas } = require('../copiar-log-descargas');
const { getBugReportWebhookUrl } = require('../webhook-url');
const { postToDiscordWebhook } = require('../discord/post-webhook');
const { enviarLogPorCorreo, nuevoIdReporte } = require('../enviar-log-correo');
const { canalesVinculados, canalesParaDiscord, canalesParaCorreo } = require('../canales-vinculados');

const BUG_REPORT_COOLDOWN_MS = 10000;
let lastBugReportAt = 0;

// Fallback solo para dev/browser sin Electron. En produccion la version
// siempre viene del cliente via IPC, no de este package.json leido por el server.
let fallbackAppVersion = 'unknown';
try { fallbackAppVersion = require('../../../package.json').version; } catch (_) { /* usa 'unknown' */ }

/** Migracion de POST /api/report-bug (backend-viejo/server.js:2093). */
function reportBug(logger, bus) {
  return async (req, res) => {
    const { discordNick, email, description, extra, appVersion: clientAppVersion, canales: canalesGuardados } = req.body || {};
    if (!discordNick || !email || !description) {
      return res.status(400).json({ error: 'Faltan campos requeridos' });
    }

    const appVersion = (typeof clientAppVersion === 'string' && clientAppVersion.trim())
      ? clientAppVersion.trim().slice(0, 30)
      : fallbackAppVersion;

    const now = Date.now();
    if (now - lastBugReportAt < BUG_REPORT_COOLDOWN_MS) {
      return res.status(429).json({ error: 'Espera unos segundos antes de enviar otro reporte' });
    }

    // Antes de enviar: si Discord falla, el usuario igual tiene el log para mandarlo por correo.
    const logFile = copiarLogADescargas(logger);

    const reportId = nuevoIdReporte();
    const webhookUrl = getBugReportWebhookUrl(logger);
    const canales = canalesVinculados(bus, canalesGuardados);
    const cuenta = cuentaActual(bus);
    const correoPromise = enviarLogPorCorreo(
      logger,
      { reportId, email, discordNick, appVersion, description, extra, cuenta, canales: canalesParaCorreo(canales) },
      logger.getSessionLogPath()
    );
    if (!webhookUrl) {
      const correoEnviado = await correoPromise;
      if (correoEnviado) return res.json({ ok: true, reportId, attached: false, correoEnviado, logFile });
      return res.status(503).json({ error: 'Reporte de bug no disponible temporalmente', logFile });
    }

    const embed = {
      title: '🐛 Nuevo reporte de bug',
      color: 15158332,
      fields: [
        { name: 'Discord', value: String(discordNick || '-').slice(0, 200), inline: true },
        { name: 'ID', value: reportId, inline: true },
        { name: 'Cuenta', value: cuenta.id.slice(0, 64), inline: true },
        { name: 'Plan', value: cuenta.plan || '-', inline: true },
        { name: 'Email', value: String(email || '-').slice(0, 254), inline: true },
        { name: 'Version app', value: appVersion, inline: true },
        { name: 'SO', value: `${os.platform()} ${os.release()}`, inline: true },
        { name: 'Que paso', value: String(description).slice(0, 1000) },
        { name: 'Canales vinculados', value: canalesParaDiscord(canales) },
      ],
      footer: { text: 'TikLiveTTS — Reporte de bug' },
      timestamp: new Date().toISOString(),
    };
    if (extra) embed.fields.push({ name: 'Info adicional', value: String(extra).slice(0, 1000) });

    lastBugReportAt = now;

    try {
      const [result, correoEnviado] = await Promise.all([
        postToDiscordWebhook(logger, webhookUrl, embed, logger.getSessionLogPath()),
        correoPromise,
      ]);
      // Ademas de Discord, avisar a GlitchTip (electron-shell/glitchtip.js) con
      // el contexto completo de la sesion — asi todo queda en un solo lado.
      if (bus) {
        bus.emit('reporte-bug:enviado', {
          descripcion: String(description).slice(0, 400),
          extra: extra ? String(extra).slice(0, 400) : null,
          version: appVersion,
        });
      }
      res.json({ ok: true, reportId, attached: result.attached, correoEnviado, logFile });
    } catch (error) {
      logger.log(
        'warn', 'reporte-bug', 'reporte-bug/routes/report-bug.js#reportBug', 'reporte_bug.envio_fallido',
        `No se pudo enviar el reporte de bug: ${error.message}`, { error: error.message }
      );
      if (await correoPromise) return res.json({ ok: true, reportId, attached: false, correoEnviado: true, logFile });
      res.status(502).json({ error: 'No se pudo enviar el reporte', logFile });
    }
  };
}

module.exports = { reportBug };
