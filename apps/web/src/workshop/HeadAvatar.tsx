import { UserButton, useAuth } from "@clerk/react";
import { useMessages } from "gt-react";

import { hasCloudPublicConfig } from "../cloud/publicConfig";
import { T3_CONNECT_ACCOUNT_PAGES } from "../components/clerk/T3ConnectAccountPages";
import { DayDial, useFullscreen } from "./DayDial";

function SignedInAvatar() {
  const { isLoaded, isSignedIn } = useAuth();
  const m = useMessages();
  if (!isLoaded || !isSignedIn) return <DayDial />;
  return (
    <span className="ws-avatar">
      <UserButton
        appearance={{
          elements: {
            avatarBox: "size-8",
            userButtonTrigger: "rounded-full! p-0! hover:bg-transparent!",
          },
        }}
      >
        {T3_CONNECT_ACCOUNT_PAGES.map((page) => (
          <UserButton.UserProfilePage
            key={page.url}
            label={m(page.label)}
            labelIcon={page.icon}
            url={page.url}
          >
            {page.content}
          </UserButton.UserProfilePage>
        ))}
      </UserButton>
    </span>
  );
}

/**
 * The corner beside the clock: the T3 account's own picture (with its account menu) when signed
 * in to T3 Connect, otherwise the small sun-and-moon dial.
 */
export function HeadAvatar() {
  const fullscreen = useFullscreen();
  // With the window's own buttons in this corner there is no room for either.
  if (!fullscreen && window.desktopBridge) return null;
  if (!hasCloudPublicConfig()) return <DayDial />;
  return <SignedInAvatar />;
}
