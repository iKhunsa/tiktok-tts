/** Roce de papel sintetizado (ruido filtrado que sube y se apaga): sin archivo ni licencia que cargar. */
export function sonarPapel(duracionS = 0.45) {
  try {
    const audio = new AudioContext();
    const muestras = audio.createBuffer(1, audio.sampleRate * duracionS, audio.sampleRate);
    const canal = muestras.getChannelData(0);
    for (let i = 0; i < canal.length; i++) {
      const envolvente = Math.sin((Math.PI * i) / canal.length) ** 2;
      canal[i] = (Math.random() * 2 - 1) * envolvente * (0.6 + 0.4 * Math.random());
    }
    const fuente = Object.assign(audio.createBufferSource(), { buffer: muestras });
    const filtro = Object.assign(audio.createBiquadFilter(), { type: 'bandpass' });
    filtro.frequency.value = 3200;
    filtro.Q.value = 0.7;
    const volumen = audio.createGain();
    volumen.gain.value = 0.12;
    fuente.connect(filtro).connect(volumen).connect(audio.destination);
    fuente.onended = () => audio.close();
    fuente.start();
  } catch (_) { /* decorativo: sin audio la carta sigue */ }
}
