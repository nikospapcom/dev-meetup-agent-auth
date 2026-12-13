import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The web app lives in web/. In development the Hono server runs Vite inside
// itself (see src/web.ts), so everything stays on one port. `npm run build`
// writes the production bundle to dist/.
export default defineConfig({
  root: "web",
  plugins: [react()],
  // Read the step's .env (one level up from web/), and expose only the
  // publishable key to the browser. CLERK_SECRET_KEY never matches this prefix.
  envDir: "..",
  envPrefix: ["VITE_", "CLERK_PUBLISHABLE_KEY"],
  build: { outDir: "../dist", emptyOutDir: true },
});
