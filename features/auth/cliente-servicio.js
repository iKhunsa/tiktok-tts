'use strict';

// Cliente HTTP hacia servicio-cuentas. fetch nativo + AbortSignal.timeout.
// Solo session() reintenta (es el chequeo de fondo; un falso "deslogueado"
// molesta). Las acciones del usuario (login/register/...) van one-shot: si
// falla, re-clickea. Devuelve { ok, status, body }.

// 8s se quedaba corto con el servicio bajo carga/latencia alta (brownout: responde,
// pero lento) y el timeout se veia igual que un "servicio no disponible" de verdad.
const TIMEOUT_MS = 15000;

function crearCliente(baseUrl) {
  async function pedir(pathRel, { method = 'GET', body, token, reintentos = 0 } = {}) {
    const url = `${baseUrl}${pathRel}`;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const opts = { method, headers };
    if (body !== undefined) opts.body = JSON.stringify(body);

    let ultimoError;
    let ultimaRespuesta; // {status, body} de la ultima respuesta HTTP real (aunque sea 5xx)
    for (let intento = 0; intento <= reintentos; intento++) {
      try {
        const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(TIMEOUT_MS) });
        const text = await res.text();
        let parsed = null;
        try { parsed = text ? JSON.parse(text) : null; } catch (_) { parsed = text; }
        // 4xx: respuesta valida del servicio, no reintentar.
        if (res.ok || (res.status >= 400 && res.status < 500)) {
          return { ok: res.ok, status: res.status, body: parsed };
        }
        // 5xx: puede valer la pena reintentar (session() lo hace), pero si se
        // acaban los intentos esto SI es una respuesta real del servicio (ej.
        // 501 "no configurado") -- no inventar un 502 generico que tape el
        // errorKey real.
        ultimaRespuesta = { status: res.status, body: parsed };
        ultimoError = new Error(`servicio-cuentas ${res.status}`);
      } catch (err) {
        ultimoError = err;
      }
      if (intento < reintentos) await new Promise((r) => setTimeout(r, [500, 2000][intento]));
    }
    if (ultimaRespuesta) return { ok: false, status: ultimaRespuesta.status, body: ultimaRespuesta.body };
    return { ok: false, status: 0, body: null, error: ultimoError };
  }

  return {
    register: (b) => pedir('/api/auth/register', { method: 'POST', body: b }),
    login: (b) => pedir('/api/auth/login', { method: 'POST', body: b }),
    google: (b) => pedir('/api/auth/google', { method: 'POST', body: b }),
    logout: (token) => pedir('/api/auth/logout', { method: 'POST', token }),
    session: (token) => pedir('/api/session', { token, reintentos: 2 }),
    // Publico y sin token: ¿ese canal de Twitch esta transmitiendo? ({live})
    twitchEnVivo: (login) => pedir(`/api/twitch/live?login=${encodeURIComponent(login)}`),
    nicknameDisponible: (nombre) => pedir(`/api/auth/nickname-disponible?nombre=${encodeURIComponent(nombre)}`),
    forgotPassword: (b) => pedir('/api/auth/forgot-password', { method: 'POST', body: b }),
    resetPassword: (b) => pedir('/api/auth/reset-password', { method: 'POST', body: b }),
    account: (token, b) => pedir('/api/account', { method: 'PATCH', token, body: b }),
    cambiarPassword: (token, b) => pedir('/api/account/password', { method: 'PATCH', token, body: b }),
    eliminarCuenta: (token, b) => pedir('/api/account', { method: 'DELETE', token, body: b }),
    identities: (token) => pedir('/api/account/identities', { token }),
    linkGoogle: (token, b) => pedir('/api/account/link/google', { method: 'POST', token, body: b }),
    avatarFirma: (token) => pedir('/api/account/avatar/firma', { method: 'POST', token }),
    bannerFirma: (token) => pedir('/api/account/banner/firma', { method: 'POST', token }),
    avatarConfirmar: (token) => pedir('/api/account/avatar/confirmar', { method: 'POST', token }),
    bannerConfirmar: (token) => pedir('/api/account/banner/confirmar', { method: 'POST', token }),
    platforms: (token) => pedir('/api/account/platforms', { token }),
    linkTwitch: (token, b) => pedir('/api/account/link/twitch', { method: 'POST', token, body: b }),
    linkKick: (token, b) => pedir('/api/account/link/kick', { method: 'POST', token, body: b }),
    unlinkPlatform: (token, plataforma) => pedir(`/api/account/link/${plataforma}`, { method: 'DELETE', token }),
    chatPlatform: (token, plataforma, b) => pedir(`/api/platforms/${plataforma}/chat`, { method: 'POST', token, body: b }),
    checkout: (token, b) => pedir('/api/checkout', { method: 'POST', token, body: b }),
    cancelarSuscripcion: (token) => pedir('/api/subscription/cancel', { method: 'POST', token }),
    cambiarIntervalo: (token, b) => pedir('/api/subscription/change-interval', { method: 'POST', token, body: b }),
    reanudarSuscripcion: (token) => pedir('/api/subscription/resume', { method: 'POST', token }),
    // Economia de temporada (saldo, ruleta, bolas, Shop, misiones): `ruta` ya viene validada por rutas-temporada.js.
    temporadaCuenta: (token, seasonId, ruta, { method = 'GET', body } = {}) => pedir(`/api/temporada/${seasonId}/${ruta}`, { method, token, body: method === 'POST' ? (body ?? {}) : undefined }),
    temporadaWallet: (token, seasonId) => pedir(`/api/temporada/${seasonId}/wallet`, { token }),
    temporadaMisiones: (token, seasonId) => pedir(`/api/temporada/${seasonId}/misiones`, { token }),
    temporadaProgreso: (token, seasonId, b) => pedir(`/api/temporada/${seasonId}/progreso`, { method: 'POST', token, body: b }),
    temporadaProgresoDistinto: (token, seasonId, b) => pedir(`/api/temporada/${seasonId}/progreso-distinto`, { method: 'POST', token, body: b }),
    temporadaReclamar: (token, seasonId, missionId) => pedir(`/api/temporada/${seasonId}/misiones/${missionId}/reclamar`, { method: 'POST', token }),
  };
}

module.exports = { crearCliente };
