'use strict';

// Causa de un fallo de actualizacion en la lista cerrada que acordaron cliente y servidor:
//   network | timeout | http | size_mismatch | disk | installer_launch | installer_no_update | user_cancel | other
// Solo se envia este codigo (nunca el mensaje del error, que puede llevar rutas del usuario).
const CODIGOS_DE_DISCO = new Set(['ENOSPC', 'EACCES', 'EPERM', 'EBUSY', 'EROFS', 'EMFILE', 'EDQUOT']);
const CODIGOS_DE_RED = new Set(['ENOTFOUND', 'ECONNRESET', 'ECONNREFUSED', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'ECONNABORTED']);

function causaDeError(err) {
  if (!err) return 'other';
  const mensaje = String(err.message || '');
  const codigo = String((err.cause && err.cause.code) || err.code || '');
  if (err.name === 'AbortError' && /cancel/i.test(mensaje)) return 'user_cancel';
  if (/estancada|a tiempo|timeout|timed out/i.test(mensaje) || codigo === 'ETIMEDOUT' || err.name === 'TimeoutError') return 'timeout';
  if (/tama[ñn]o no coincide|incompleto/i.test(mensaje)) return 'size_mismatch';
  if (/descarga del instalador \d+/i.test(mensaje) || /^HTTP \d+/i.test(mensaje)) return 'http';
  if (CODIGOS_DE_DISCO.has(codigo)) return 'disk';
  if (CODIGOS_DE_RED.has(codigo) || /fetch failed|network|getaddrinfo/i.test(mensaje)) return 'network';
  return 'other';
}

module.exports = { causaDeError };
