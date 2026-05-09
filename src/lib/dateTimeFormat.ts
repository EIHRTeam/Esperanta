const MONTH_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
});

export function formatMonth(date: Date) {
  return MONTH_FORMATTER.format(date).toUpperCase();
}

export function formatDay(date: Date) {
  return String(date.getDate());
}

export function formatDigitalTime(date: Date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${hours}:${minutes}`;
}
