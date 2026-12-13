import { useEffect, useState } from "react";
import { useClerk, useUser } from "@clerk/react";
import { SCOPES } from "../../../src/scopes";
import { errorText } from "../api";
import { Logo } from "../components/ui";

type ConsentInfo = {
  oauthApplicationName?: string;
  redirectDomain?: string | null;
  scopes: { scope: string; description?: string | null }[];
};

// Plain-language text for each scope. What the user reads on the consent
// screen is the real security boundary of agent auth.
const SCOPE_TEXT: Record<string, string> = {
  [SCOPES.read]: "See your tasks",
  [SCOPES.write]: "Create, complete and delete your tasks",
  openid: "Know who you are",
  profile: "See your name and picture",
  email: "See your email address",
  offline_access: "Stay connected when you're not using it",
};

// Scopes the user may switch off. Identity and refresh scopes stay on.
const OPTIONAL_SCOPES: string[] = [SCOPES.read, SCOPES.write];

// Clerk redirects here during an agent's authorization (set this path in
// Clerk Dashboard → Configure → Paths → OAuth consent).
//
// CHANGED IN STEP 4: no longer all or nothing. The user ticks which scopes
// to grant. The form sends the ORIGINAL OAuth parameters back to Clerk, with
// `scope` narrowed to the ticked boxes.
// Note: Clerk documents consent as allow/deny for the whole request; verify on
// your instance that the narrowed scope is what ends up in the token
// (the `whoami` tool shows the granted scopes).
export function ConsentPage() {
  const clerk = useClerk();
  const { isLoaded, isSignedIn, user } = useUser();
  const [info, setInfo] = useState<ConsentInfo | null>(null);
  const [error, setError] = useState("");

  const params = new URLSearchParams(location.search);
  const clientId = params.get("client_id") || "";
  const requested = (params.get("scope") || "").split(" ").filter(Boolean);
  const [ticked, setTicked] = useState<string[]>(requested);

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
  const described = new Map((info?.scopes ?? []).map((s) => [s.scope, s.description]));
  const toggle = (scope: string, on: boolean) =>
    setTicked((t) => (on ? [...t, scope] : t.filter((s) => s !== scope)));
  // Nothing useful to grant? Then only Deny makes sense.
  const canAllow = ticked.some((s) => OPTIONAL_SCOPES.includes(s));

  // Forward every original OAuth parameter, as Clerk requires. "consented"
  // and "organization_id" are controlled by the form itself, and "scope" is
  // replaced by the ticked boxes.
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
          <h2>Select what {info ? <strong>{appName}</strong> : "it"} can do</h2>
          {requested.map((s) => {
            const optional = OPTIONAL_SCOPES.includes(s);
            return (
              <label className={"perm" + (optional ? "" : " locked")} key={s}>
                <span className="dot" />
                <span className="text">
                  {SCOPE_TEXT[s] || described.get(s) || s}
                  <small><code>{s}</code>{optional ? "" : " · always included"}</small>
                </span>
                <input type="checkbox" checked={ticked.includes(s)} disabled={!optional} onChange={(e) => toggle(s, e.target.checked)} />
              </label>
            );
          })}
          {forwarded.map(([k, v], i) => (
            <input key={i} type="hidden" name={k} value={k === "scope" ? requested.filter((s) => ticked.includes(s)).join(" ") : v} />
          ))}

          <div className="trust">
            <h3>Make sure you trust {appName}</h3>
            <p>It acts as you, within what you allow here.</p>
            <p>You can disconnect it any time from your <a href="/">Tasks home</a>.</p>
          </div>
          {error && <div className="error" role="alert">{error}</div>}
          <div className="actions">
            <button className="btn" type="submit" name="consented" value="false">Deny</button>
            <button className="btn primary" type="submit" name="consented" value="true" disabled={!canAllow}>Allow</button>
          </div>
        </div>
      </form>
    </main>
  );
}
