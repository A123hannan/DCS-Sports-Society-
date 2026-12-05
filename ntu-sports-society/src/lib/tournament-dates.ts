function parseDate(dateValue: string): Date | null {
  const date = new Date(`${dateValue}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateValue) {
    return null;
  }
  return date;
}

export function getTournamentEventDatesInRange(startDate: string, endDate: string): string[] {
  const date = parseDate(startDate);
  const end = parseDate(endDate);
  if (!date || !end || date > end) return [];
  const eventDates: string[] = [];
  while (date <= end) {
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) {
      eventDates.push(date.toISOString().slice(0, 10));
    }
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return eventDates;
}

export function getTournamentEventDates(startDate: string, days: number): string[] {
  if (!Number.isInteger(days) || days < 1) return [];

  const date = parseDate(startDate);
  if (!date) return [];

  const eventDates: string[] = [];
  while (eventDates.length < days) {
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) {
      eventDates.push(date.toISOString().slice(0, 10));
    }
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return eventDates;
}

export function formatTournamentEventDate(date: string): string {
  const parsedDate = parseDate(date);
  if (!parsedDate) return "";

  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(parsedDate);
}
