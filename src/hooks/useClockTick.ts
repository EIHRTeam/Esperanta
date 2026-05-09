import { useEffect, useState } from "react";

function getDelayToNextSecond(date: Date) {
  return 1000 - date.getMilliseconds();
}

export function useClockTick() {
  const [date, setDate] = useState(() => new Date());

  useEffect(() => {
    let timeoutId = 0;

    function scheduleNextTick() {
      timeoutId = window.setTimeout(() => {
        setDate(new Date());
        scheduleNextTick();
      }, getDelayToNextSecond(new Date()));
    }

    scheduleNextTick();

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, []);

  return date;
}
