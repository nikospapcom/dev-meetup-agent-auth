import type { ReactNode } from "react";
import { UserButton, useUser } from "@clerk/react";

// Small shared pieces: icons, the logo, and the top bar.

const svg = (size: number, path: ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {path}
  </svg>
);

export const CheckIcon = ({ size = 12 }: { size?: number }) => svg(size, <path d="M5 12.5l4.5 4.5L19 7.5" />);
export const PlusIcon = ({ size = 16 }: { size?: number }) => svg(size, <path d="M12 5v14M5 12h14" />);
export const InfoIcon = ({ size = 16 }: { size?: number }) =>
  svg(size, <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>);

export const Logo = ({ size = 16 }: { size?: number }) => (
  <span className="logo"><CheckIcon size={size} /></span>
);

// The top bar on signed-in pages: logo, your email, and Clerk's user button
// ("Manage account": profile, security, and an API keys tab once API keys are
// enabled in the Clerk Dashboard; plus "Sign out").
export function AppBar() {
  const { user } = useUser();
  return (
    <header className="appbar">
      <a className="brand" href="/"><Logo />Tasks</a>
      <div className="me">
        <span className="email">{user?.primaryEmailAddress?.emailAddress ?? user?.id}</span>
        <UserButton />
      </div>
    </header>
  );
}
