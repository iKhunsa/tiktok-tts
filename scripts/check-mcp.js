'use strict';

// Pre-check rápido (corre en `npm test` vía test/mcp-registry.test.js, y también
// standalone): todo features/<x>/index.js que monte rutas de escritura debe
// registrar al menos una tool MCP. Ver features/mcp/PROTOCOL.md.

const fs = require('fs');
const path = require('path');

const FEATURES_DIR = path.join(__dirname, '..', 'features');
const ESCRITURA = /\bapp\.(post|patch|delete|put)\s*\(/;
const REGISTRA_TOOL = /mcpRegistry\.registerTool\s*\(|mcp\.registerTool\s*\(/;

// Dominios exentos, con justificación:
//  - chat: su lectura la sirve get_recent_chat (dominio mcp); no expone acciones.
//  - reporte-bug: POST /api/report-bug hace un post externo a Discord "en nombre
//    del usuario" — no es una acción que un agente deba disparar solo. El panel
//    MCP tiene un botón manual para eso (Fase 5).
// sugerencias tambien publica feedback externo por decision manual de la
// persona usuaria; un agente MCP no debe enviarlo autonomamente.
// gifs e imagenes son las bibliotecas de medios del editor de canvas ("Mis GIFs", "Mis sonidos" y las imagenes subidas):
// sus rutas de escritura importan una URL o suben un archivo que la persona elige a mano en la interfaz; no hay una accion
// que un agente deba disparar solo.
// temporada: POST /api/temporada/overlay-usado es el eco de que la persona eligio "Usar" una skin en la tienda de
// Winter Season (campos-overlay/index.js#aplicarSkin) -- progreso de una mision, no una accion que un agente deba fingir.
// telemetria: POST /api/telemetria/recuperar rota la credencial de ingesta de esta instalacion con un codigo de un solo
// uso que da soporte. Es una accion de seguridad que la persona hace a mano en Ajustes; un agente MCP (que puede ser remoto
// con token) no debe poder dispararla ni probar codigos.
const EXENTOS = new Set(['chat', 'reporte-bug', 'sugerencias', 'gifs', 'imagenes', 'temporada', 'telemetria']);

function check() {
  const problemas = [];
  for (const dom of fs.readdirSync(FEATURES_DIR)) {
    if (EXENTOS.has(dom)) continue;
    const idx = path.join(FEATURES_DIR, dom, 'index.js');
    if (!fs.existsSync(idx)) continue;
    const src = fs.readFileSync(idx, 'utf8');
    if (ESCRITURA.test(src) && !REGISTRA_TOOL.test(src)) {
      problemas.push(dom);
    }
  }
  return problemas;
}

if (require.main === module) {
  const problemas = check();
  if (problemas.length) {
    console.error(`\n[check-mcp] dominios con rutas de escritura sin mcp.registerTool: ${problemas.join(', ')}`);
    console.error('Registrá una tool en su register() o agregá el dominio a EXENTOS con justificación.\n');
    process.exit(1);
  }
  console.log('[check-mcp] ok');
}

module.exports = { check };
