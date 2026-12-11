'use strict';

const http = require('http');
const { elegirPuerto } = require('./elegir-puerto');

function startHttpServer(app, port, logger) {
  const server = http.createServer(app);

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      logger.log(
        'fatal',
        'core',
        'core/http-server.js#start',
        'core.http.puerto_en_uso',
        `El puerto ${port} ya esta en uso`,
        { port, error: error.message }
      );
    } else {
      logger.log(
        'fatal',
        'core',
        'core/http-server.js#start',
        'core.http.error_listen',
        `Error al escuchar en el puerto ${port}: ${error.message}`,
        { port, error: error.message, stack: error.stack }
      );
    }
  });

  const escuchar = (puerto) => {
    process.env.PORT = String(puerto);
    server.listen(puerto, () => {
      logger.log(
        'info',
        'core',
        'core/http-server.js#start',
        'core.http.iniciado',
        `Servidor HTTP escuchando en el puerto ${puerto}`,
        { port: puerto, pid: process.pid }
      );
    });
  };

  // PORT explicito (dev, tests) se respeta tal cual y escucha ya (los tests leen
  // server.address() al instante). Sin el: 3000 con respaldo, publicado en
  // process.env.PORT para los self-calls internos (mcp, canales, ventana, gif-browser).
  if (process.env.PORT) {
    escuchar(port);
  } else {
    elegirPuerto().then((elegido) => {
      if (elegido !== port) {
        process.env.PUERTO_ALTERNATIVO = '1'; // lo lee /api/status para avisar al usuario (overlays de OBS)
        logger.log(
          'warn', 'core', 'core/http-server.js#start', 'core.http.puerto_alternativo',
          `El puerto ${port} esta ocupado; se usa el ${elegido}`, { preferido: port, elegido }
        );
      }
      escuchar(elegido);
    });
  }

  return server;
}

module.exports = { startHttpServer };
