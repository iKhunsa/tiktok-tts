const PASO_MS = 50;

/** Lleva el volumen de `audio` hasta `destino` en `ms`; devuelve el intervalo, para poder cancelarlo. */
export function fundir(audio, destino, ms, alTerminar) {
  const salto = (destino - audio.volume) / (ms / PASO_MS);
  const intervalo = setInterval(() => {
    const falta = destino - audio.volume;
    if (Math.abs(falta) > Math.abs(salto)) {
      audio.volume += salto;
      return;
    }
    audio.volume = destino;
    clearInterval(intervalo);
    alTerminar?.();
  }, PASO_MS);
  return intervalo;
}
