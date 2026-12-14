import { RouterProvider } from "@tanstack/react-router";

import { ElectronBrowserHost } from "./browser/ElectronBrowserHost";
import { QuitHoldOverlay } from "./components/QuitHoldOverlay";
import { I18nProvider } from "./i18n/I18nProvider";
import { AppAtomRegistryProvider } from "./rpc/atomRegistry";
import type { AppRouter } from "./router";
import { Dock } from "./workshop/Dock";
import { RoomLayer } from "./workshop/RoomLayer";
import { SectionTinter } from "./workshop/SectionTinter";

// Keep webviews outside the router but inside its atom registry so route changes preserve them.
export function AppRoot({ router }: { readonly router: AppRouter }) {
  return (
    <I18nProvider>
      <AppAtomRegistryProvider>
        <RoomLayer />
        <SectionTinter />
        <div className="ws-shell">
          <div id="ws-dock-wide" />
          <div className="ws-app">
            <RouterProvider router={router} />
          </div>
        </div>
        <Dock />
        <ElectronBrowserHost />
        <QuitHoldOverlay />
      </AppAtomRegistryProvider>
    </I18nProvider>
  );
}
