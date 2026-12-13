/** Domene til en logaritmisk akse. Alltid to positive tall, med det laveste først. */
export function logDomain(values: readonly number[]): [number, number] {
  const finite = values.filter((value) => value > 0 && Number.isFinite(value));
  if (finite.length === 0) return [1, 10];
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  let low = min / 2;
  let high = max * 1.7;
  if (!(high > low)) {
    low = min / 2;
    high = min * 2;
  }
  if (!(high > low) || !(low > 0) || !Number.isFinite(low) || !Number.isFinite(high)) {
    const anchor = max > 0 && Number.isFinite(max) ? max : 1;
    return [anchor / 2, anchor * 2];
  }
  return [low, high];
}
