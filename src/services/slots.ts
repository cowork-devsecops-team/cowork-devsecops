const HOUR_MS = 3_600_000;
const OPEN_HOUR = 9;
const CLOSE_HOUR = 17;

export function isBookableSlot(start: number, end: number): boolean {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end - start !== HOUR_MS || start % HOUR_MS !== 0) {
    return false;
  }
  const hour = new Date(start).getUTCHours();
  return hour >= OPEN_HOUR && hour < CLOSE_HOUR;
}

export function dailySlots(date: string) {
  const midnight = Date.parse(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== date) {
    throw new Error("Date invalide");
  }
  return Array.from({ length: CLOSE_HOUR - OPEN_HOUR }, (_, index) => {
    const start = midnight + (OPEN_HOUR + index) * HOUR_MS;
    return {
      startsAt: new Date(start).toISOString(),
      endsAt: new Date(start + HOUR_MS).toISOString(),
      available: true,
    };
  });
}
