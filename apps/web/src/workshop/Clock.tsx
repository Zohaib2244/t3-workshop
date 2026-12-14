import { useGT } from "gt-react";

import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";
import { Calendar } from "./Calendar";
import { useTrafficLights } from "./DayDial";
import { useNow } from "./useHour";

/** The time and date, in the window's top bar. Opens the calendar with your weekly reset days. */
export function Clock() {
  const now = useNow();
  const gt = useGT();
  // Beside the macOS buttons the clock only has to clear them; elsewhere it clears the picture.
  const trafficLights = useTrafficLights();
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={`ws-clock no-drag cursor-pointer ${
              trafficLights
                ? "ml-[calc(var(--desktop-window-controls-inset,90px)-var(--ws-gap,0px))]"
                : "ml-[58px]"
            }`}
            aria-label={gt`Calendar`}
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
