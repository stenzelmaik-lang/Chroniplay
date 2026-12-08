/** Startkapital und Monatsgehalt aus dem Hintergrund Ressourcen (mit Pano abgestimmt am 08.12.2026). Beträge in Cent. */
export const SALARY_TABLE: readonly { resources: number; startMinor: number; monthlyMinor: number }[] = [
  { resources: 0, startMinor: 15_000, monthlyMinor: 0 },
  { resources: 1, startMinor: 30_000, monthlyMinor: 20_000 },
  { resources: 2, startMinor: 150_000, monthlyMinor: 45_000 },
  { resources: 3, startMinor: 600_000, monthlyMinor: 110_000 },
  { resources: 4, startMinor: 4_000_000, monthlyMinor: 325_000 },
  { resources: 5, startMinor: 25_000_000, monthlyMinor: 1_000_000 },
];
export const salaryFor = (resources: number) => SALARY_TABLE[Math.max(0, Math.min(5, Math.trunc(resources)))];

const isResources = (name: unknown) => typeof name === 'string' && /ressourc|resource/i.test(name);
/** Punkte im Hintergrund Ressourcen (0–5) aus einem Charakterbogen. */
export function resourcesDots(body: Record<string, unknown>) {
  const rows = Array.isArray(body.backgrounds) ? body.backgrounds : [];
  const total = rows.reduce((sum: number, row) => row && typeof row === 'object' && isResources((row as Record<string, unknown>).name)
    ? sum + Math.max(0, Number((row as Record<string, unknown>).value) || 0) : sum, 0);
  return Math.max(0, Math.min(5, Math.trunc(total)));
}

/** Fertig angelegt: von der SL bestätigt oder eine ältere Figur ohne Erstellungsstatus. */
export function characterReadyForMoney(body: Record<string, unknown>) {
  if (body.archived === true || body.lifecycleStatus === 'ARCHIVED' || body.recoveryOnly === true || body.testData === true) return false;
  return body.characterState === 'confirmed' || body.characterState === undefined || body.characterState === null;
}

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
/** "2027-01" → "Januar 2027" */
export const periodLabel = (period: string) => `${MONTHS[Number(period.slice(5, 7)) - 1] ?? period} ${period.slice(0, 4)}`;
export const previousPeriod = (period: string) => {
  const [y, m] = period.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};
export const nextPeriod = (period: string) => {
  const [y, m] = period.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};

/**
 * Anwesend "zwischen den Spielabenden": mindestens ein Tag mit Anmeldung im Gehaltsmonat
 * (nach dem letzten Zahltag bis einschließlich Zahltag), der selbst kein Spielabend war.
 */
export function presentBetweenEvenings(presenceDays: readonly string[], playedDays: readonly string[], period: string) {
  const from = `${previousPeriod(period)}-01`, until = `${period}-01`, played = new Set(playedDays);
  return presenceDays.some(day => day > from && day <= until && !played.has(day));
}
