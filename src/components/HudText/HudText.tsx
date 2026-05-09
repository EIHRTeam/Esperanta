import { formatDay, formatDigitalTime, formatMonth } from "../../lib/dateTimeFormat";
import "./HudText.css";

type HudTextProps = {
  date: Date;
};

export function HudText({ date }: HudTextProps) {
  return (
    <div className="hudText" aria-label="Wallpaper date and time">
      <time className="hudText__date" dateTime={date.toISOString()}>
        <span className="hudText__month">{formatMonth(date)}</span>
        <span className="hudText__day">{formatDay(date)}</span>
      </time>

      <time className="hudText__time" dateTime={date.toISOString()}>
        {formatDigitalTime(date)}
      </time>
    </div>
  );
}
