import { useEffect, useState } from "react";

function getDelayToNextSecond(date: Date) {
  return 1000 - date.getMilliseconds();
}

export function useClockTick() {
  const [date, setDate] = useState(() => new Date());

  useEffect(() => {
    let timeoutId = 0;

    function clearScheduledTick() {
      if (timeoutId !== 0) {
        window.clearTimeout(timeoutId);
        timeoutId = 0;
      }
    }

    function scheduleNextTick() {
      if (document.hidden) {
        return;
      }

      timeoutId = window.setTimeout(() => {
        setDate(new Date());
        scheduleNextTick();
      }, getDelayToNextSecond(new Date()));
    }

    function handleVisibilityChange() {
      clearScheduledTick();

      if (!document.hidden) {
        setDate(new Date());
        scheduleNextTick();
      }
    }

    scheduleNextTick();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearScheduledTick();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return date;
}
