/**
 * Volumen de la voz de 0 a 2 (0-200 %). HTMLAudioElement.volume topa en 1, asi
 * que por encima hace falta un GainNode. Hasta 1 el <audio> suena como siempre,
 * sin Web Audio de por medio.
 */
export const VOLUMEN_MAXIMO = 2;

let contextoCompartido = null;
const nodos = new WeakMap(); // audio -> { fuente, ganancia }
const niveles = new WeakMap(); // audio -> ultimo nivel pedido

/** Se guarda en dos claves: `vol` (0-1) lo entienden tambien las versiones anteriores, que fallan con volume > 1. */
export const separarVolumen = (nivel) => ({ vol: Math.min(1, nivel), volBoost: Math.max(1, nivel) });

export const unirVolumen = ({ vol, volBoost }) => (vol < 1 ? vol : Math.min(VOLUMEN_MAXIMO, Math.max(1, volBoost || 1)));

export function aplicarVolumen(audio, nivel, crearContexto = () => new AudioContext()) {
  const acotado = Math.min(VOLUMEN_MAXIMO, Math.max(0, nivel));
  niveles.set(audio, acotado);
  const nodo = nodos.get(audio);
  if (nodo) { nodo.ganancia.gain.value = acotado; return; }
  audio.volume = Math.min(1, acotado);
  if (acotado <= 1) return;
  contextoCompartido ??= crearContexto();
  // Se conecta solo con el contexto en marcha: un <audio> enchufado a un contexto suspendido queda mudo.
  contextoCompartido.resume().then(() => amplificar(audio, contextoCompartido)).catch(() => {});
}

function amplificar(audio, contexto) {
  const nivel = niveles.get(audio);
  if (nivel === undefined || nivel <= 1 || nodos.has(audio)) return;
  const fuente = contexto.createMediaElementSource(audio);
  const ganancia = contexto.createGain();
  ganancia.gain.value = nivel;
  fuente.connect(ganancia).connect(contexto.destination);
  audio.volume = 1; // a partir de aqui manda el nodo
  nodos.set(audio, { fuente, ganancia });
}

export function liberarVolumen(audio) {
  niveles.delete(audio);
  const nodo = nodos.get(audio);
  if (!nodo) return;
  nodo.fuente.disconnect();
  nodo.ganancia.disconnect();
  nodos.delete(audio);
}
