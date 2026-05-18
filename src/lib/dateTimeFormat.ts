const MONTH_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
});

export function formatMonth(date: Date) {
  return MONTH_FORMATTER.format(date).toUpperCase();
}

export function formatDay(date: Date) {
  return String(date.getDate());
}

export function formatDigitalTime(date: Date, mode: "24h" | "12h" = "24h") {
  const rawHours = date.getHours();
  const displayHours = mode === "12h" ? rawHours % 12 || 12 : rawHours;
  const hours = String(displayHours).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${hours}:${minutes}`;
}
