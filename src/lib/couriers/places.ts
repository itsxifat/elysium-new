// Matches our district and area names to a courier's own place list, which often uses the older
// English spellings (Chittagong for Chattogram, Comilla for Cumilla…).

const ALIASES: Record<string, string> = {
  chittagong: 'chattogram',
  comilla: 'cumilla',
  barisal: 'barishal',
  jessore: 'jashore',
  bogra: 'bogura',
  chapai: 'chapainawabganj',
  chapainababganj: 'chapainawabganj',
  jhalokati: 'jhalokathi',
  jhalakati: 'jhalokathi',
  maulvibazar: 'moulvibazar',
  netrakona: 'netrokona',
  khagrachari: 'khagrachhari',
  bbaria: 'brahmanbaria',
  coxbazar: 'coxsbazar',
};

export function placeKey(name: string): string {
  const k = name
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/\b(city|sadar|district|zilla|zila|thana|upazila)\b/g, '')
    .replace(/[^a-z]/g, '');
  return ALIASES[k] ?? k;
}

/** The best match for name in a list: exact key first, then one name containing the other. */
export function matchPlace<T>(name: string, list: T[], label: (t: T) => string): T | null {
  const key = placeKey(name);
  if (!key) return null;
  const keyed = list.map((t) => [placeKey(label(t)), t] as const);
  const exact = keyed.find(([k]) => k === key);
  if (exact) return exact[1];
  if (key.length < 4) return null;
  const partial = keyed.filter(([k]) => k.length >= 4 && (k.includes(key) || key.includes(k)));
  // Prefer the closest length, so "Mirpur" picks "Mirpur" over "Mirpur DOHS" when both contain it.
  partial.sort((a, b) => Math.abs(a[0].length - key.length) - Math.abs(b[0].length - key.length));
  return partial[0]?.[1] ?? null;
}
