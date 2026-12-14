import { useState } from "react";

import { Button } from "../components/ui/button";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../components/ui/dialog";
import {
  ACCOUNT_COLORS,
  useAccounts,
  type ResolvedAccount,
} from "./accounts";
import { ACCOUNT_GLYPHS, AccountGlyph } from "./AccountGlyph";
import { summarizeWindows } from "./limits";
import { useWorkshop, type AccountLook } from "./store";
import { suggestMerges } from "./accounts";

function useAccountActions() {
  const looks = useWorkshop((state) => state.looks);
  const merges = useWorkshop((state) => state.merges);
  const notSame = useWorkshop((state) => state.notSame);
  const set = useWorkshop((state) => state.set);
  return {
    look: (key: string, patch: Partial<AccountLook>) => {
      const next = { ...looks[key], ...patch };
      for (const field of ["name", "color", "icon"] as const) {
        if (!next[field]) delete next[field];
      }
      set({ looks: { ...looks, [key]: next } });
    },
    merge: (from: ResolvedAccount, into: ResolvedAccount) => {
      // Members that were folded into `from` follow it.
      const moved = Object.fromEntries(
        from.members.map((member) => [member.key, into.key] as const),
      );
      set({ merges: { ...merges, ...moved } });
    },
    split: (account: ResolvedAccount) => {
      const next = { ...merges };
      for (const member of account.members) delete next[member.key];
      set({ merges: next });
    },
    notSame: (a: ResolvedAccount, b: ResolvedAccount) =>
      set({ notSame: [...notSame, a.key < b.key ? `${a.key}|${b.key}` : `${b.key}|${a.key}`] }),
  };
}

function Card({ account, others }: { account: ResolvedAccount; others: ResolvedAccount[] }) {
  const actions = useAccountActions();
  const [icons, setIcons] = useState(false);
  const { sessionLeft, weekLeft } = summarizeWindows(account.shown.limits.windows);
  return (
    <div className="ws-acct" style={{ "--c": account.color } as React.CSSProperties}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="ws-acct-icon"
          title="Pick an icon"
          onClick={() => setIcons((value) => !value)}
        >
          {account.icon && ACCOUNT_GLYPHS[account.icon] ? (
            <AccountGlyph icon={account.icon} className="size-4" />
          ) : (
            <i className="size-2.5 rounded-full" style={{ background: account.color }} />
          )}
        </button>
        <input
          className="ws-acct-name"
          value={account.look.name ?? ""}
          placeholder={account.autoName}
          maxLength={24}
          onChange={(event) => actions.look(account.key, { name: event.target.value })}
        />
        <small className="ml-auto shrink-0 text-muted-foreground tabular-nums">
          {sessionLeft === null ? "" : `${sessionLeft}% · `}
          {weekLeft === null ? "no weekly" : `wk ${weekLeft}%`}
        </small>
      </div>
      {icons ? (
        <div className="ws-acct-row">
          {Object.keys(ACCOUNT_GLYPHS).map((icon) => (
            <button
              key={icon}
              type="button"
              data-on={icon === account.icon ? "" : undefined}
              onClick={() => actions.look(account.key, { icon })}
            >
              <AccountGlyph icon={icon} className="size-3.5" />
            </button>
          ))}
          <button type="button" onClick={() => actions.look(account.key, { icon: "" })}>
            none
          </button>
        </div>
      ) : null}
      <div className="ws-acct-row">
        {ACCOUNT_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            title={color}
            data-on={color === account.color ? "" : undefined}
            className="ws-swatch"
            style={{ background: color }}
            onClick={() => actions.look(account.key, { color })}
          />
        ))}
        <input
          type="color"
          className="ws-swatch-input"
          value={/^#[0-9a-f]{6}$/i.test(account.color) ? account.color : "#c9bba3"}
          onChange={(event) => actions.look(account.key, { color: event.target.value })}
          title="Any colour"
        />
        {account.look.color || account.look.icon || account.look.name ? (
          <button
            type="button"
            className="ml-auto text-2xs text-muted-foreground underline"
            onClick={() => actions.look(account.key, { name: "", color: "", icon: "" })}
          >
            reset look
          </button>
        ) : null}
      </div>
      <div className="mt-1 text-2xs text-muted-foreground">
        {account.members.map((member) => (
          <div key={member.key} className="truncate">
            {member.displayName ?? member.email ?? member.key}
            {member.plan ? ` · ${member.plan}` : ""}
            {" · "}
            {member.environments.map((env) => env.label).join(", ") ||
              member.sourceLabel ||
              "hub"}
          </div>
        ))}
      </div>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {account.members.length > 1 ? (
          <Button size="xs" variant="outline" onClick={() => actions.split(account)}>
            Split apart
          </Button>
        ) : null}
        {others.length > 0 ? (
          <select
            className="ws-acct-merge"
            value=""
            onChange={(event) => {
              const target = others.find((other) => other.key === event.target.value);
              if (target) actions.merge(account, target);
            }}
          >
            <option value="">Merge into…</option>
            {others.map((other) => (
              <option key={other.key} value={other.key}>
                {other.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>
    </div>
  );
}

/** Rename, recolour and merge the subscriptions the app has found. */
export function AccountsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const accounts = useAccounts();
  const notSame = useWorkshop((state) => state.notSame);
  const actions = useAccountActions();
  const suggestions = suggestMerges(accounts, notSame);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPopup className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Your subscriptions</DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <p className="mb-2 text-xs text-muted-foreground">
            Names, colours and icons set here show everywhere: the limits, thread rows, the model
            picker and new chats. They stay on this computer.
          </p>
          {suggestions.length > 0 ? (
            <div className="mb-3 flex flex-col gap-1.5">
              <b className="text-xs">LOOK LIKE THE SAME SUBSCRIPTION</b>
              {suggestions.map(({ a, b, why }) => (
                <div key={`${a.key}|${b.key}`} className="ws-suggest">
                  <span className="min-w-0 flex-1">
                    <b style={{ color: a.color }}>{a.name}</b> + <b style={{ color: b.color }}>{b.name}</b>
                    <small className="block text-muted-foreground">{why}</small>
                  </span>
                  <Button size="xs" onClick={() => actions.merge(b, a)}>
                    Merge into one
                  </Button>
                  <Button size="xs" variant="outline" onClick={() => actions.notSame(a, b)}>
                    Different
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
          <div className="flex flex-col gap-2">
            {accounts.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No subscriptions with limits found yet.
              </p>
            ) : null}
            {accounts.map((account) => (
              <Card
                key={account.key}
                account={account}
                others={accounts.filter(
                  (other) => other.key !== account.key && other.driver === account.driver,
                )}
              />
            ))}
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
