'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// Descarga + ejecuta un instalador real de GitHub Releases — mismo camino
// para ir hacia adelante (updater.js) o hacia atras (rollback.js). Separado
// en dos pasos porque el update hacia adelante necesita esperar la
// confirmacion del usuario ("Instalar ahora") despues de descargar; el
// rollback los encadena los dos de una. Como el instalador NSIS es
// perMachine:false, el codigo vive en %LOCALAPPDATA%\Programs\... y los
// datos de usuario en %APPDATA%\TikLiveTTS — correrlo de nuevo (subir o
// bajar de version) nunca toca esos datos.

// `signal` es opcional: quien llama puede cancelar una descarga en curso
// (boton "Cancelar" durante la descarga). Al cancelar se borra el archivo
// parcial. Si la descarga se corta por otra causa (red, estancamiento) el
// `.part` se conserva y el siguiente intento la REANUDA con `Range`.
// `estancamientoMs` (opcional): aborta si pasa ese tiempo sin recibir datos.
// Al terminar se verifica el tamaño contra el del release antes de entregarlo.
async function descargarInstalador(app, asset, onProgress, signal, { estancamientoMs = 0 } = {}) {
  const destino = path.join(app.getPath('temp'), asset.name);
  const parcial = `${destino}.part`;
  let previo = 0;
  try { previo = fs.statSync(parcial).size; } catch (_) { /* sin descarga previa */ }
  if (asset.size && previo > asset.size) { fs.unlinkSync(parcial); previo = 0; }

  if (!asset.size || previo < asset.size) {
    const control = new AbortController();
    if (signal) {
      if (signal.aborted) control.abort(signal.reason);
      else signal.addEventListener('abort', () => control.abort(signal.reason), { once: true });
    }
    let temporizador = null;
    const vigilar = () => {
      if (!estancamientoMs) return;
      clearTimeout(temporizador);
      temporizador = setTimeout(() => control.abort(new Error('descarga estancada')), estancamientoMs);
    };

    vigilar();
    try {
      const res = await fetch(asset.browser_download_url, { signal: control.signal, headers: previo ? { Range: `bytes=${previo}-` } : {} });
      if (!res.ok || !res.body) throw new Error(`descarga del instalador ${res.status}`);
      const reanuda = res.status === 206;
      if (!reanuda) previo = 0; // el servidor ignoro Range: se baja entero

      const total = asset.size || previo + (Number(res.headers.get('content-length')) || 0);
      let transferido = previo;
      const out = fs.createWriteStream(parcial, { flags: reanuda ? 'a' : 'w' });
      try {
        for await (const chunk of res.body) {
          out.write(chunk);
          transferido += chunk.length;
          vigilar();
          if (onProgress) onProgress({ transferido, total, percent: total ? Math.round((transferido / total) * 100) : 0 });
        }
      } catch (err) {
        out.destroy();
        if (signal && signal.aborted) { try { fs.unlinkSync(parcial); } catch (_) { /* nada que borrar */ } }
        throw err;
      }
      await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
    } finally {
      clearTimeout(temporizador);
    }
  }

  if (asset.size && fs.statSync(parcial).size !== asset.size) {
    fs.unlinkSync(parcial);
    throw new Error('instalador incompleto: el tamaño no coincide');
  }
  fs.renameSync(parcial, destino);
  return destino;
}

// `/S` = instalacion silenciosa de NSIS (sin el wizard propio del
// instalador — el usuario ya confirmo "Instalar ahora" DENTRO de la app).
// `--force-run` = el flag propio que agrega electron-builder para que el
// instalador asistido (oneClick:false, nuestro caso) vuelva a abrir la app
// el solo al terminar — SIN ese flag, un instalador silencioso NUNCA
// relanza nada: el "Run after finish" de NSIS esta atado al boton de la
// pagina de Finish, que en modo /S jamas se dibuja (confirmado leyendo
// installSection.nsh de app-builder-lib: `${if} isForceRun ${andIf}
// Silent` es la unica rama que relanza en un instalador asistido).
//
// No se espera a que el instalador termine: tiene que reemplazar el .exe
// que esta instalado ahi mismo, el mismo que esta app tiene abierto ahora
// — mientras sigamos vivos ese archivo queda bloqueado y el instalador no
// puede avanzar. Por eso se lanza detached+unref (como hace electron-updater
// en su propio NsisUpdater) y quien llama cierra la app enseguida despues.
//
// `silencioso: false` (instalador "un clic" de las versiones nuevas): sin `/S`, el instalador
// muestra su ventana de progreso; `--updated` le hace cerrar la app si sigue abierta y relanzarla
// al terminar. El rollback sigue en silencio: las versiones viejas traen el instalador asistido.
function ejecutarInstalador(destino, { silencioso = true } = {}) {
  const args = silencioso ? ['/S', '--force-run'] : ['--updated'];
  const hijo = spawn(destino, args, { stdio: 'ignore', detached: true });
  hijo.on('error', () => { /* best-effort: un listener vacio evita que un ENOENT tire abajo el proceso */ });
  hijo.unref();
}

module.exports = { descargarInstalador, ejecutarInstalador };
