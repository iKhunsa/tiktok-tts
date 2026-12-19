'use strict';

const { overlayAccess } = require('../../core/overlay-access');
const path = require('path');
const express = require('express');
const { RESOURCE_BASE } = require('../../core/paths');
const { createOverlayState } = require('./state/overlay-state');
const { resetOverlayState } = require('./state/reset');
const { addDonor, addFollower, addSharer } = require('./state/credits');
const { setFollowerBaseForChannel } = require('./state/set-follower-base');
const { recomputeFollowerBase } = require('./state/recompute-follower-base');
const { extractFollowerCount } = require('./state/extract-follower-count');
const { computeGiftUsd } = require('./compute-gift-usd');
const { extraerRegalo } = require('./extract-gift');
const { purgeTopLikersIfNeeded } = require('./state/bounded-push');
const { addTopEntry } = require('./state/add-top-entry');
const { rankTop } = require('./state/rank-top');
const { MAX_TOP_ROWS } = require('./state/top-limits');
const { broadcastTopDonors } = require('./state/broadcast-top-donors');
const { broadcastTopLikers } = require('./state/broadcast-top-likers');
const { cleanNick } = require('./clean-nick');
const { resolveSpokenName } = require('../../core/display-name');
const { setViewerCount } = require('./state/set-viewer-count');
const { removeViewerCount } = require('./state/remove-viewer-count');
const { totalViewerCount } = require('./state/total-viewer-count');
const mcpRegistry = require('../../core/contracts/mcp-registry');
const { getConfigSnapshot } = require('../../core/config-snapshot');

const { createGoal } = require('./goal/goal-store');
const { addDonation } = require('./goal/add-donation');
const { donationUsd } = require('./goal/donation-usd');
const { setGoal, resetGoal, testGoal } = require('./goal/goal-routes');

const { overlayStats } = require('./routes/overlay-stats');
const { giftsList } = require('./routes/gifts-list');
const { testGift } = require('./routes/test-gift');
const { testFollow } = require('./routes/test-follow');
const { testShare } = require('./routes/test-share');
const { testLikes } = require('./routes/test-likes');
const { testDonors } = require('./routes/test-donors');
const { testViewers } = require('./routes/test-viewers');
const { testEvento } = require('./routes/test-evento');

const LIKE_DEBOUNCE_FALLBACK_MS = 1500;
module.exports = {
  name: 'overlay',

  register({ app, bus, logger }) {
    const state = createOverlayState();
    state.likePendingTimers = new Map();
    const goalStore = createGoal(logger);
    goalStore.load();
    const deps = { state, bus, logger, goalStore };

    // La meta es de la cuenta: al cambiar de cuenta se carga la suya y los overlays abiertos se actualizan.
    bus.on('account:changed', () => {
      goalStore.load();
      bus.emit('ws:broadcast', { type: 'goal', ...goalStore.goal });
    }, 'overlay');

    app.get('/api/overlays/acceso', (_req, res) => {
      res.set('Cache-Control', 'no-store').json(overlayAccess(bus));
    });

    app.use('/gifts', express.static(path.join(RESOURCE_BASE, 'gifts')));

    // ── Consumo puro de eventos de /canales y /chat ──────────────────────────
    // Valorizacion en USD (Top Donadores) solo aplica a TikTok: Twitch/Kick no
    // tienen una tasa de conversion propia definida (ver extract-gift.js).
    bus.on('canal:gift', (payload) => {
      const info = extraerRegalo(payload.platform, payload.raw || {});
      if (!info) return;
      const user = cleanNick(info.nickname, info.userId);

      let usdValue = null;
      if (payload.platform === 'tiktok') {
        const resultado = computeGiftUsd(logger, { giftName: info.giftName, repeatCount: info.repeatCount, diamondCount: info.diamondCount });
        usdValue = resultado.usdValue;
        if (resultado.totalCoins > 0) {
          addTopEntry(state.topDonors, 'totalCoins', { user, amount: resultado.totalCoins, avatar: info.avatar });
          broadcastTopDonors(bus, state.topDonors);
        }
      }

      addDonor(state.credits, { platform: payload.platform, userId: info.userId, user, giftName: info.giftName || info.kind, count: info.repeatCount, kind: info.kind, amount: info.amount });
      bus.emit('ws:broadcast', {
        type: 'gift', platform: payload.platform, user, ttsUser: resolveSpokenName(info.nickname, info.userId),
        giftName: info.giftName, giftId: info.giftId, giftPictureUrl: info.giftPictureUrl,
        kind: info.kind, amount: info.amount, repeatCount: info.repeatCount, usdValue, avatar: info.avatar || null, timestamp: Date.now(),
      });
      addDonation(deps, { user, avatar: info.avatar, platform: payload.platform, usd: donationUsd({ platform: payload.platform, kind: info.kind, amount: info.amount, usdValue }) });
    }, 'overlay');

    bus.on('canal:follow', (payload) => {
      const user = cleanNick(payload.nick, payload.userId);
      addFollower(state.credits, { platform: payload.platform, userId: payload.userId, user });
      bus.emit('ws:broadcast', { type: 'follow', platform: payload.platform, user, ttsUser: resolveSpokenName(payload.nick, payload.userId), userId: payload.userId || null, avatar: payload.avatar || null, timestamp: Date.now(), ...(payload.channel === 'test' && { test: true }) });
      if (payload.platform === 'tiktok') state.followCount += 1;
    }, 'overlay');

    // Kick: follows y regalos de Kicks, Twitch: follows -- ninguno de los
    // dos los manda el chat anonimo (tmi.js nunca tuvo esa señal; el
    // Centrifugo de Kick solo tiene mensajes), llegan por el WS de cuentas
    // vinculadas (features/auth/plataformas-realtime.js) -- requiere que el
    // streamer tenga esa cuenta vinculada por OAuth. El payload crudo de
    // kicks.gifted ya se loguea una vez en features/moderacion/index.js
    // (gift-gate); no se repite aca.
    bus.on('plataforma:evento', (evento) => {
      if (!evento) return;
      if (evento.plataforma === 'kick') {
        if (evento.tipo === 'channel.followed') {
          const f = (evento.datos && evento.datos.follower) || {};
          bus.emit('canal:follow', { platform: 'kick', userId: f.user_id != null ? String(f.user_id) : null, nick: f.username });
        } else if (evento.tipo === 'kicks.gifted') {
          bus.emit('canal:gift', { platform: 'kick', channel: null, raw: evento.datos || {} });
        }
      } else if (evento.plataforma === 'twitch') {
        if (evento.tipo === 'channel.follow') {
          const f = evento.datos || {};
          bus.emit('canal:follow', { platform: 'twitch', userId: f.user_id != null ? String(f.user_id) : null, nick: f.user_name || f.user_login });
        }
      }
    }, 'overlay');

    bus.on('canal:like', (payload) => {
      const user = cleanNick(payload.nick, payload.userId);
      const config = getConfigSnapshot(bus);
      const debounceMs = config.LIKE_DEBOUNCE_MS || LIKE_DEBOUNCE_FALLBACK_MS;

      if (state.likePendingTimers.has(user)) {
        clearTimeout(state.likePendingTimers.get(user).timer);
      } else {
        state.likePendingTimers.set(user, { timer: null, count: 0, avatar: '' });
      }
      const pending = state.likePendingTimers.get(user);
      pending.count += (payload.likeCount || 1);
      pending.avatar = payload.avatar || pending.avatar;
      pending.ttsUser = resolveSpokenName(payload.nick, payload.userId);
      pending.timer = setTimeout(() => {
        const likeCount = pending.count;
        state.likePendingTimers.delete(user);
        bus.emit('ws:broadcast', { type: 'like', user, ttsUser: pending.ttsUser, likeCount, timestamp: Date.now() });
        addTopEntry(state.topLikers, 'totalLikes', { user, amount: likeCount, avatar: pending.avatar });
        purgeTopLikersIfNeeded(state.topLikers);
        broadcastTopLikers(bus, state.topLikers);
      }, debounceMs);
    }, 'overlay');

    bus.on('canal:viewers', (payload) => {
      const total = setViewerCount(state, payload);
      if (total !== null) bus.emit('ws:broadcast', { type: 'viewers', total });
    }, 'overlay');

    bus.on('canal:evento-especial', (payload) => {
      const { platform, channel, kind, raw, userId, nick, avatar } = payload;
      if (kind === 'share') {
        const user = cleanNick(nick, userId);
        addSharer(state.credits, { platform, userId, user });
        bus.emit('ws:broadcast', { type: 'share', platform, user, ttsUser: resolveSpokenName(nick, userId), avatar: avatar || null, timestamp: Date.now(), ...(channel === 'test' && { test: true }) });
      } else if (kind === 'join') {
        bus.emit('ws:broadcast', { type: 'join', platform, user: cleanNick(nick, userId), ttsUser: resolveSpokenName(nick, userId), userId: userId || null, timestamp: Date.now() });
      } else if (kind === 'superchat') {
        const authorName = raw.author && raw.author.name;
        bus.emit('ws:broadcast', {
          type: 'superchat', platform, user: cleanNick(authorName, null), ttsUser: resolveSpokenName(authorName, null),
          amount: raw.amount || '', color: raw.color || '', sticker: (raw.sticker && raw.sticker.url) || null,
          channel, avatar: (raw.author && raw.author.thumbnail && raw.author.thumbnail.url) || null, timestamp: Date.now(),
        });
        addDonation(deps, { user: cleanNick(authorName, null), platform, usd: donationUsd({ platform, kind: 'superchat', amount: raw.amount }) });
      }
    }, 'overlay');

    // ── Base de followers (multi-canal TikTok) ───────────────────────────────
    bus.on('canal:estado', (payload) => {
      if (payload.platform !== 'tiktok') return;

      if (payload.state === 'conectando' && state.activeTiktokChannels.size === 0) {
        resetOverlayState(state);
        bus.emit('ws:broadcast', { type: 'viewers', total: 0 });
      }

      // La base se fija UNA vez al conectar (roomInfo de room/enter) y los
      // follows en vivo suman aparte (canal:follow → followCount); el overlay
      // muestra base + followCount. No hay refresco periodico: re-leer la base
      // a mitad de stream contaria dos veces los follows de la sesion.
      if (payload.state === 'conectado') {
        if (payload.channel) state.activeTiktokChannels.add(payload.channel);
        const count = extractFollowerCount(payload.roomInfo);
        if (count > 0) setFollowerBaseForChannel(deps, payload.channel, count);
      }

      if (payload.state === 'desconectado' || payload.state === 'sin-canales') {
        const total = removeViewerCount(state, payload);
        bus.emit('ws:broadcast', { type: 'viewers', total });
        if (payload.channel) state.activeTiktokChannels.delete(payload.channel);
        recomputeFollowerBase(deps);
        if (state.activeTiktokChannels.size === 0) {
          // Migracion de clearLikePendingTimers (backend-viejo/server.js:599) —
          // sin esto, timers de debounce de likes pendientes de un canal ya
          // desconectado podian disparar un broadcast de likes fantasma.
          for (const pending of state.likePendingTimers.values()) {
            if (pending && pending.timer) clearTimeout(pending.timer);
          }
          state.likePendingTimers.clear();
        }
      }
    }, 'overlay');

    // ── Rutas ─────────────────────────────────────────────────────────────
    app.get('/api/overlay-stats', overlayStats(state, goalStore.goal));
    app.post('/api/goal/set', setGoal(deps));
    app.post('/api/goal/reset', resetGoal(deps));
    app.post('/api/test/goal', testGoal(deps));
    app.get('/api/gifts-list', giftsList(logger));
    app.post('/api/test/gift', testGift(deps));
    app.post('/api/test/follow', testFollow(deps));
    app.post('/api/test/share', testShare(deps));
    app.post('/api/test/likes', testLikes(deps));
    app.post('/api/test/donors', testDonors(deps));
    app.post('/api/test/viewers', testViewers(deps));
    app.post('/api/test/evento', testEvento(deps));

    // ── MCP ──────────────────────────────────────────────────────────────
    const slice = () => {
      return {
        overlay: {
          followCount: state.followCount,
          baseFollowerCount: state.baseFollowerCount,
          viewerCount: totalViewerCount(state.viewerCountByChannel),
          topLikers: rankTop(state.topLikers, 'totalLikes', MAX_TOP_ROWS),
          topDonors: rankTop(state.topDonors, 'totalCoins', MAX_TOP_ROWS),
          recentSharers: [...state.credits.sharers.values()].slice(-10).map((s) => s.user),
          recentDonors: [...state.credits.donors.values()].slice(-10),
        },
      };
    };
    mcpRegistry.registerStateProvider(slice, 'overlay');
    // Idiom alternativo (demo): responder al pull por bus mcp:state.
    bus.on('mcp:state', (respond) => { if (typeof respond === 'function') respond(slice()); }, 'overlay');

    mcpRegistry.registerTool({
      name: 'overlay_stats', domain: 'overlay', readOnly: true,
      title: 'Overlay stats',
      description: 'Follower count, top likers, top donors (by coins), recent sharers, gift/donor credits (session).',
      inputSchema: { type: 'object', properties: {} },
      handler: () => slice().overlay,
    });

    return { rutas: 10, listeners: 8 };
  },
};
