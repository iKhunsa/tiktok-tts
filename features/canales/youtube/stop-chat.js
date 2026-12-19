'use strict';

function stopYoutubeChat(chat, reason = 'stop') {
  if (!chat) return;
  try { chat.stop(reason); } catch (_) { /* best-effort */ }
  try {
    chat.removeAllListeners();
    // Una peticion ya en vuelo puede fallar despues del stop, y un EventEmitter
    // sin listener de 'error' lanza: dentro de youtube-chat acaba en crash.
    chat.on('error', () => {});
  } catch (_) { /* best-effort */ }
}

module.exports = { stopYoutubeChat };
