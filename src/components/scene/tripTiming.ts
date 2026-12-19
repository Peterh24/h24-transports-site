// Une unité correspond à la distance entre deux haltes, en partant de zéro.
// La carte, la chaussée et les roues suivent le même avancement.
export function routeFraction(step: number) {
  const x = Math.max(0, Math.min(1, step - 4.5));
  return x * x * (3 - 2 * x);
}

// Après l'arrêt, rejouer la séquence de manutention à l'envers, puis signer.
export function handlingTime(step: number) {
  if (step < 5) return step;
  const unloading = Math.min(1, Math.max(0, (step - 5.51) / 0.42));
  return 4.45 - 0.69 * unloading;
}
