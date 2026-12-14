import { useAccounts } from "./accounts";
import { summarizeWindows } from "./limits";
import { useNow } from "./useHour";

/** This month, with the day each account's weekly limit resets. */
export function Calendar() {
  const accounts = useAccounts();
  const today = useNow();
  const year = today.getFullYear();
  const month = today.getMonth();
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const length = new Date(year, month + 1, 0).getDate();
  const resets = accounts
    .flatMap((account) => {
      const at = summarizeWindows(account.shown.limits.windows).weekly?.resetsAt;
      if (!at) return [];
      return [{ key: account.key, name: account.name, color: account.color, date: new Date(at) }];
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const onDay = (day: number) =>
    resets.find((reset) => reset.date.getMonth() === month && reset.date.getDate() === day);

  return (
    <div className="w-60 text-xs">
      <b>{today.toLocaleDateString("en", { month: "long", year: "numeric" })}</b>
      <div className="mt-1 grid grid-cols-7 gap-0.5 text-center">
        {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => (
          <span key={index} className="font-bold text-muted-foreground">
            {day}
          </span>
        ))}
        {Array.from({ length: lead }, (_, index) => (
          <span key={`lead-${index}`} />
        ))}
        {Array.from({ length }, (_, index) => {
          const reset = onDay(index + 1);
          return (
            <span
              key={index}
              className={`relative rounded py-0.5 ${index + 1 === today.getDate() ? "bg-primary font-bold text-primary-foreground" : ""}`}
            >
              {index + 1}
              {reset ? (
                <i
                  className="absolute bottom-0 left-1/2 size-1 -translate-x-1/2 rounded-full"
                  style={{ background: reset.color }}
                />
              ) : null}
            </span>
          );
        })}
      </div>
      {resets.length > 0 ? (
        <>
          <b className="mt-2 block text-muted-foreground">WEEKLY LIMITS RESET</b>
          {resets.map((reset) => (
            <div key={reset.key} className="flex justify-between gap-2">
              <span className="truncate" style={{ color: reset.color }}>
                {reset.name}
              </span>
              <span>
                {reset.date.toLocaleString("en", {
                  weekday: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                })}
              </span>
            </div>
          ))}
        </>
      ) : null}
    </div>
  );
}
