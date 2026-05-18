import { formatDay, formatDigitalTime, formatMonth } from "../../lib/dateTimeFormat";
import "./HudText.css";

type HudTextProps = {
  date: Date;
  clockMode: "24h" | "12h";
  showDate: boolean;
  showDigitalTime: boolean;
};

export function HudText({ date, clockMode, showDate, showDigitalTime }: HudTextProps) {
  return (
    <div className="hudText" aria-label="Wallpaper date and time">
      {showDate ? (
        <time className="hudText__date" dateTime={date.toISOString()}>
          <span className="hudText__month">{formatMonth(date)}</span>
          <span className="hudText__day">{formatDay(date)}</span>
        </time>
      ) : null}

      {showDigitalTime ? (
        <time className="hudText__time" dateTime={date.toISOString()}>
          {formatDigitalTime(date, clockMode)}
        </time>
      ) : null}
    </div>
  );
}
