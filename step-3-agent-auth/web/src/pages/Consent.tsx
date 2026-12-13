import { useEffect, useState } from "react";
import { useClerk, useUser } from "@clerk/react";
import { errorText } from "../api";
import { Logo } from "../components/ui";

type ConsentInfo = { oauthApplicationName?: string; redirectDomain?: string | null };

// NEW IN STEP 3 — the consent page. Clerk redirects here during an agent's
// login if you set this path in Clerk Dashboard → Configure → Paths → OAuth
// consent. (Leave that setting empty and Clerk shows its own consent screen;
// this step works either way.)
//
// It is all or nothing: Allow gives the agent everything, Deny gives it
// nothing. The form sends the ORIGINAL OAuth parameters back to Clerk
// unchanged. Step 4 turns this into a choice per permission.
export function ConsentPage() {
  const clerk = useClerk();
  const { isLoaded, isSignedIn, user } = useUser();
  const [info, setInfo] = useState<ConsentInfo | null>(null);
  const [error, setError] = useState("");

  const params = new URLSearchParams(location.search);
  const clientId = params.get("client_id") || "";

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      // Sign in first, then come straight back to this consent screen.
      void clerk.redirectToSignIn({ signInForceRedirectUrl: location.href, signUpForceRedirectUrl: location.href });
      return;
    }
    clerk.oauthApplication
      .getConsentInfo({
        oauthClientId: clientId,
        scope: params.get("scope") || undefined,
        redirectUri: params.get("redirect_uri") || undefined,
      })
      .then(setInfo)
      .catch((e) => setError(errorText(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, isSignedIn]);

  if (!isLoaded || !isSignedIn) return null;

  const appName = info?.oauthApplicationName || "An app";
  const email = user.primaryEmailAddress?.emailAddress ?? user.id;

  // Forward every original OAuth parameter, as Clerk requires. "consented"
  // and "organization_id" are controlled by the form itself.
  const forwarded = [...params].filter(([k]) => k !== "consented" && k !== "organization_id");

  return (
    <main className="consent-wrap">
      <form className="consent" method="POST" action={clerk.oauthApplication.buildConsentActionUrl({ clientId })}>
        <div>
          <Logo size={18} />
          <h1>{info ? <>{appName} wants access to your tasks</> : "Allow access?"}</h1>
          <p className="sub">
            {!info ? "Loading…" : info.redirectDomain
              ? <>It will send you back to <strong>{info.redirectDomain}</strong></>
              : <>Client <code>{clientId}</code></>}
          </p>
          <div className="who"><span className="avatar">{email.slice(0, 1)}</span>{email}</div>
        </div>

        <div>
          <h2>{info ? <strong>{appName}</strong> : "It"} will be able to</h2>
          <div className="perm locked">
            <span className="dot" />
            <span className="text">See, add, complete and delete <strong>all</strong> your tasks</span>
          </div>
          {forwarded.map(([k, v], i) => <input key={i} type="hidden" name={k} value={v} />)}

          <div className="trust">
            <h3>Make sure you trust {appName}</h3>
            <p>It acts as you. Allowing gives it everything above; you can't pick and choose yet.</p>
          </div>
          {error && <div className="error" role="alert">{error}</div>}
          <div className="actions">
            <button className="btn" type="submit" name="consented" value="false">Deny</button>
            <button className="btn primary" type="submit" name="consented" value="true">Allow</button>
          </div>
        </div>
      </form>
    </main>
  );
}
