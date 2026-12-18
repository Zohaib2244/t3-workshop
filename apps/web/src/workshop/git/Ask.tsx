import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { T } from "gt-react";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../../components/ui/dialog";

export interface AskField {
  readonly key: string;
  readonly label: string;
  readonly placeholder?: string;
  readonly multiline?: boolean;
  readonly optional?: boolean;
  readonly initial?: string;
}

export interface AskSpec {
  readonly title: string;
  readonly note?: string;
  readonly fields?: ReadonlyArray<AskField>;
  readonly confirm: string;
  /** Marks the action as one that loses work, so the button looks like it. */
  readonly danger?: boolean;
}

export type Ask = (spec: AskSpec) => Promise<Record<string, string> | null>;

const AskContext = createContext<Ask>(() => Promise.resolve(null));

export function useAsk(): Ask {
  return useContext(AskContext);
}

/** One small sheet for every "name it" or "are you sure" in the Git panel. */
export function AskHost({ children }: { children: ReactNode }) {
  const [spec, setSpec] = useState<AskSpec | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const resolver = useRef<((value: Record<string, string> | null) => void) | null>(null);

  const ask: Ask = (next) => {
    resolver.current?.(null);
    setValues(
      Object.fromEntries((next.fields ?? []).map((field) => [field.key, field.initial ?? ""])),
    );
    setSpec(next);
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  };

  const close = (value: Record<string, string> | null) => {
    resolver.current?.(value);
    resolver.current = null;
    setSpec(null);
  };

  const ready = (spec?.fields ?? []).every(
    (field) => field.optional || (values[field.key] ?? "").trim().length > 0,
  );

  return (
    <AskContext value={ask}>
      {children}
      <Dialog open={spec !== null} onOpenChange={(open) => !open && close(null)}>
        <DialogPopup className="max-w-md">
          {spec ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (ready) close(values);
              }}
            >
              <DialogHeader>
                <DialogTitle>{spec.title}</DialogTitle>
              </DialogHeader>
              <DialogPanel>
                <div className="flex flex-col gap-3">
                  {spec.note ? <p className="text-sm text-muted-foreground">{spec.note}</p> : null}
                  {(spec.fields ?? []).map((field, index) => {
                    const common = {
                      value: values[field.key] ?? "",
                      placeholder: field.placeholder,
                      autoFocus: index === 0,
                      className:
                        "w-full rounded-md border border-border bg-transparent px-2.5 py-1.5 text-sm outline-none focus:border-primary",
                    };
                    return (
                      <label key={field.key} className="block text-xs font-medium">
                        {field.label}
                        <div className="mt-1">
                          {field.multiline ? (
                            <textarea
                              {...common}
                              rows={4}
                              onChange={(event) =>
                                setValues((current) => ({
                                  ...current,
                                  [field.key]: event.target.value,
                                }))
                              }
                            />
                          ) : (
                            <input
                              {...common}
                              onChange={(event) =>
                                setValues((current) => ({
                                  ...current,
                                  [field.key]: event.target.value,
                                }))
                              }
                            />
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </DialogPanel>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => close(null)}>
                  <T>Cancel</T>
                </Button>
                <Button
                  type="submit"
                  variant={spec.danger ? "destructive" : "default"}
                  disabled={!ready}
                >
                  {spec.confirm}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogPopup>
      </Dialog>
    </AskContext>
  );
}
