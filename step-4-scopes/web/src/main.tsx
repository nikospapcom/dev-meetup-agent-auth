import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ClerkProvider } from "@clerk/react";
import { LoginPage } from "./pages/Login";
import { TasksPage } from "./pages/Tasks";
import { ConsentPage } from "./pages/Consent";
import "./styles.css";

// The web app: a login page, a tasks page and the OAuth consent page. The Hono server sends the same
// index.html for both paths; we pick the page here. Clerk's React SDK handles
// sign-in. Its publishable key comes from the same .env as the server (Vite
// exposes CLERK_PUBLISHABLE_KEY to the browser, and nothing else).

const pages: Record<string, React.ComponentType> = {
  "/login": LoginPage,
  "/": TasksPage,
  "/oauth-consent": ConsentPage,
};
const Page = pages[location.pathname] ?? TasksPage;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ClerkProvider
      publishableKey={import.meta.env.CLERK_PUBLISHABLE_KEY}
      afterSignOutUrl="/login"
      // Match Clerk's sign-in form and user button to our styles.css.
      appearance={{
        variables: { colorPrimary: "#4f46e5", fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif", borderRadius: "10px" },
      }}
    >
      <Page />
    </ClerkProvider>
  </StrictMode>,
);
