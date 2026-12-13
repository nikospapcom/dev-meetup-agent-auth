import { useEffect } from "react";
import { SignIn, useUser } from "@clerk/react";
import { Logo } from "../components/ui";

// The login page. Clerk draws the sign-in form inside our page; new people
// can create an account in the same form.
export function LoginPage() {
  const { isLoaded, isSignedIn } = useUser();

  // Already signed in, and nobody is waiting for us elsewhere? Go to the tasks.
  const goHome = isLoaded && isSignedIn && !location.search.includes("redirect_url");
  useEffect(() => {
    if (goHome) location.replace("/");
  }, [goHome]);

  return (
    <main className="auth">
      <div className="auth-inner">
        <div className="auth-head">
          <Logo size={22} />
          <h1>Welcome to Tasks</h1>
          <p>Sign in to see your tasks.</p>
        </div>
        {isLoaded && !goHome && (
          <SignIn
            routing="hash"
            withSignUp
            // After signing in, go to the tasks page (unless the URL asks for
            // another place with ?redirect_url=, which Clerk handles itself).
            fallbackRedirectUrl="/"
            signUpFallbackRedirectUrl="/"
          />
        )}
      </div>
    </main>
  );
}
