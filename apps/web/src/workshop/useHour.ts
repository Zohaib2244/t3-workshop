import { useEffect, useState } from "react";

const read = () => new Date();

/** The current time, refreshed every 15 seconds. */
export function useNow(): Date {
  const [now, setNow] = useState(read);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(read()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
