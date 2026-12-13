/// <reference types="vite/client" />

interface ImportMetaEnv {
  // From the step's .env (see envPrefix in vite.config.ts).
  readonly CLERK_PUBLISHABLE_KEY: string;
}
