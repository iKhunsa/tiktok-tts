// Sensor de la mision "Skin Hunter" (M06, 3 skins distintas): cada skin se avisa una sola vez por sesion de la app;
// el servidor igual cuenta valores distintos. Best-effort: un fallo nunca frena la interfaz.
const avisadas = new Set();

export function avisarSkinUsada(skin) {
  if (avisadas.has(skin)) return;
  avisadas.add(skin);
  fetch('/api/temporada/overlay-usado', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ skin }),
  }).catch(() => avisadas.delete(skin));
}
