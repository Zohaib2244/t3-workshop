import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";
import { Calendar } from "./Calendar";
import { useNow } from "./useHour";

/** The time and date, in the window's top bar. Opens the calendar with your weekly reset days. */
export function Clock() {
  const now = useNow();
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="ws-clock no-drag ml-[var(--workspace-titlebar-content-left)] cursor-pointer"
            aria-label="Calendar"
          >
            <b>{now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</b>
            <span>
              {now.toLocaleDateString("en", { weekday: "short" })}
              <br />
              {now.getDate()} {now.toLocaleDateString("en", { month: "short" })}
            </span>
          </button>
        }
      />
      <PopoverPopup side="bottom" align="start">
        <Calendar />
      </PopoverPopup>
    </Popover>
  );
}
