'use strict';

const mcpRegistry = require('../../core/contracts/mcp-registry');
const entitlementsContract = require('../../core/contracts/entitlements');
const liveCheckContract = require('../../core/contracts/live-check');
const temporadaContract = require('../../core/contracts/temporada');
const { crearSubsEnabledCache } = require('../../core/subs-enabled-cache');
const { resolverUrl } = require('./config-servicio');
const { crearCliente } = require('./cliente-servicio');
const { crearRefresh } = require('./refresh');
const { crearRealtime } = require('./plataformas-realtime');
const rutas = require('./routes');
const rutasTemporada = require('./rutas-temporada');
const estado = require('./estado-sesion');

// Dominio de cuentas + suscripciones. Habla con servicio-cuentas (VPS) por REST;
// nunca con Supabase/Polar directo. Sin CUENTAS_URL configurada -> no-op:
// rutas 404, auth:get devuelve sesion vacia, entitlements respeta el flag.
// Se monta entre configuracion y mcp en server.js.

module.exports = {
  name: 'auth',

  register({ app, bus, logger }) {
    const subscriptionsEnabled = crearSubsEnabledCache(bus, { domain: 'auth' });

    // Contrato de gating (lo consume core/contracts/entitlements#check).
    // Flag off -> todo desbloqueado; on -> mira la sesion. Un throw lo atrapa
    // el contrato y bloquea (fail-safe).
    entitlementsContract.provide((featureId) => {
      if (!subscriptionsEnabled()) return true;
      const s = estado.getSesion();
      return s.signedIn && s.entitlements.includes(featureId);
    });

    // Contrato de lectura de sesion.
    bus.on('auth:get', (respond) => {
      if (typeof respond === 'function') respond(estado.getSesion());
    }, 'auth');

    // ── MCP: estado + tools ──────────────────────────────────────────────
    mcpRegistry.registerStateProvider(() => {
      const s = estado.getSesion();
      return { auth: { signedIn: s.signedIn, plan: s.plan, entitlements: s.entitlements, degraded: s.degraded } };
    }, 'auth');

    mcpRegistry.registerTool({
      name: 'auth_status', domain: 'auth', readOnly: true,
      title: 'Account status',
      description: 'Current account: signed in?, plan (free/pro), unlocked feature ids. No token.',
      inputSchema: { type: 'object', properties: {} },
      handler: () => {
        const s = estado.getSesion();
        return { signedIn: s.signedIn, email: s.user && s.user.email, plan: s.plan, entitlements: s.entitlements, expiresAt: s.expiresAt };
      },
    });

    const urlServicio = resolverUrl();

    if (!urlServicio) {
      // No-op: sin servicio configurado. auth:get / entitlements siguen vivos.
      logger.log('info', 'auth', 'auth/index.js#register', 'auth.servicio.no_configurado',
        'CUENTAS_URL no configurada — dominio auth en no-op', {});
      // auth_logout igual se registra (destructive) para no romper el catalogo MCP.
      mcpRegistry.registerTool({
        name: 'auth_logout', domain: 'auth', destructive: true,
        title: 'Log out', description: 'Clear the local session.',
        inputSchema: { type: 'object', properties: {} },
        handler: () => ({ ok: false, reason: 'servicio no configurado' }),
      });
      return { rutas: 0, listeners: 2 };
    }

    const cliente = crearCliente(urlServicio);

    // Contrato para /canales: ¿ese canal de Twitch sigue en vivo? (Twitch exige
    // credenciales de app que solo tiene servicio-cuentas.) true | false | null;
    // null = no se pudo saber (servicio caido, 5xx, 501): NO es "offline".
    liveCheckContract.twitchEnVivo = async (login) => {
      const r = await cliente.twitchEnVivo(login);
      return r.ok && r.body && typeof r.body.live === 'boolean' ? r.body.live : null;
    };

    // Best-effort: sin sesion es no-op; una falla de red nunca se propaga
    // (/temporada no debe frenar ni el stream ni el hilo que detecto el
    // evento de juego por un timeout de HTTP).
    temporadaContract.reportarProgreso = async ({ seasonId, objetivoTipo, delta }) => {
      const token = estado.getToken();
      if (!token) return;
      await cliente.temporadaProgreso(token, seasonId, { objetivoTipo, delta }).catch(() => {});
    };
    temporadaContract.reportarValorDistinto = async ({ seasonId, objetivoTipo, valor }) => {
      const token = estado.getToken();
      if (!token) return;
      await cliente.temporadaProgresoDistinto(token, seasonId, { objetivoTipo, valor }).catch(() => {});
    };

    estado.hidratarDesdeDisco();
    // El listener de 'account:changed' tiene que estar puesto ANTES del
    // emit de abajo, para que la rehidratacion inicial (si habia sesion en
    // disco) dispare la conexion del canal en tiempo real sin esperar al
    // primer refresh.
    crearRealtime({ urlServicio, bus, logger });
    // Configuracion y los demas dominios ya montaron sobre anonymous: antes de
    // iniciar refresh, apuntalos a la cuenta persistida y rehidratarlos.
    bus.emit('account:changed', { previous: 'anonymous', current: estado.getSesion().user?.id || 'anonymous' });
    const refresh = crearRefresh({ cliente, bus, logger });

    const nRutas = rutas.montar({ app, cliente, logger, subscriptionsEnabled, refresh }) + rutasTemporada.montar({ app, cliente, logger });

    mcpRegistry.registerTool({
      name: 'auth_logout', domain: 'auth', destructive: true,
      title: 'Log out', description: 'Clear the local session (also tells the accounts service).',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => {
        const token = estado.getToken();
        if (token) await cliente.logout(token).catch(() => {});
        estado.cerrar(logger);
        bus.emit('auth:actualizado', { signedIn: false, plan: 'free' });
        bus.emit('ws:broadcast', { type: 'auth-updated', session: estado.getSesionPublica() });
        return { ok: true };
      },
    });

    // La ventana de checkout (electron-shell/window.js) emite esto al
    // cerrarse, para no esperar los REFRESH_MS del ciclo automatico y que
    // el cambio de plan se note apenas el usuario vuelve del pago.
    bus.on('auth:forzar-refresh', () => {
      refresh.tick().catch((err) => logger.log('warn', 'auth', 'auth/index.js#forzar-refresh',
        'auth.refresh.fallo', err.message, {}));
    }, 'auth');

    refresh.start(); // setInterval .unref()'d — no hace falta limpiarlo al salir
    logger.log('info', 'auth', 'auth/index.js#register', 'auth.servicio.configurado',
      `Dominio auth activo contra ${urlServicio}`, { subscriptionsEnabled: subscriptionsEnabled() });

    return { rutas: nRutas, listeners: 5 };
  },
};
