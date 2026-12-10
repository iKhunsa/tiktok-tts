'use strict';

const { getLocalIPCandidates } = require('../local-ip');

function localIp() {
  return (req, res) => {
    const ips = getLocalIPCandidates();
    // `ip` se mantiene por compatibilidad (el frontend lo consume); `ips` lista
    // todas las candidatas para entornos multi-interfaz.
    res.json({ ip: ips[0] || '127.0.0.1', ips, port: req.socket.localPort });
  };
}

module.exports = { localIp };
