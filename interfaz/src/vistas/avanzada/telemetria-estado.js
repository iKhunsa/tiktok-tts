/**
 * Logica pura del panel Telemetria de Ajustes (sin DOM, para poder probarla):
 * como se normaliza el codigo de recuperacion y que texto y tono le toca a cada
 * estado que devuelve GET /api/telemetria/estado y POST /api/telemetria/recuperar.
 */

const CODIGO_RE = /^[0-9a-f]{32}$/;

// Soporte lo dicta o lo pega: se admiten espacios, guiones y mayusculas.
export function normalizarCodigo(crudo) {
  return String(crudo == null ? '' : crudo).toLowerCase().replace(/[\s-]/g, '');
}

export function codigoValido(crudo) {
  return CODIGO_RE.test(normalizarCodigo(crudo));
}

const CONEXION = {
  ok: ['adv.telemetryConnOk', 'ok'],
  idle: ['adv.telemetryConnIdle', 'muted'],
  retrying: ['adv.telemetryConnRetrying', 'warn'],
  offline: ['adv.telemetryConnOffline', 'warn'],
  unauthorized: ['adv.telemetryConnUnauthorized', 'bad'],
};

const CREDENCIAL = {
  verified: ['adv.telemetryCredVerified', 'ok'],
  checking: ['adv.telemetryCredChecking', 'muted'],
  mismatch: ['adv.telemetryCredMismatch', 'bad'],
  unverified: ['adv.telemetryCredUnverified', 'warn'],
  error: ['adv.telemetryCredError', 'warn'],
  rejected: ['adv.telemetryCredRejected', 'bad'],
  no_local_secret: ['adv.telemetryCredNoLocal', 'bad'],
};

const RESULTADO = {
  recovered: ['adv.telemetryResRecovered', 'ok'],
  invalid_format: ['adv.telemetryResInvalidFormat', 'error'],
  invalid_code: ['adv.telemetryResInvalidCode', 'error'],
  unauthorized: ['adv.telemetryResUnauthorized', 'error'],
  rate_limited: ['adv.telemetryResRateLimited', 'error'],
  network_error: ['adv.telemetryResNetwork', 'error'],
  no_persist: ['adv.telemetryResNoPersist', 'error'],
  busy: ['adv.telemetryResBusy', 'error'],
  disabled: ['adv.telemetryResDisabled', 'error'],
};
const RESULTADO_INESPERADO = ['adv.telemetryResUnexpected', 'error'];
const DESCONOCIDO = ['adv.telemetryCredError', 'muted'];

const claveYTono = ([clave, tono]) => ({ clave, tono });

export const conexionDe = (estado) => claveYTono(CONEXION[estado] || DESCONOCIDO);
export const credencialDe = (estado) => claveYTono(CREDENCIAL[estado] || DESCONOCIDO);
export const resultadoDe = (resultado) => claveYTono(RESULTADO[resultado] || RESULTADO_INESPERADO);

// "a1b2c3d4…9f8e7d" para que quepa en la fila; el completo va en el titulo y al copiar.
export function idCorto(id) {
  const texto = String(id || '');
  return texto.length > 20 ? `${texto.slice(0, 8)}…${texto.slice(-6)}` : texto;
}
