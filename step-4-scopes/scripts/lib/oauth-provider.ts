import type {
  OAuthClientProvider,
  OAuthClientMetadata,
  OAuthDiscoveryState,
  StoredOAuthClientInformation,
  StoredOAuthTokens,
} from "@modelcontextprotocol/client";

// A minimal MCP OAuth client provider. The MCP SDK does the protocol work
// (discovery, PKCE, resource parameter, iss validation, token refresh,
// step-up on insufficient_scope). We only supply storage and "open a browser".

export type AuthorizationHandler = (authorizationUrl: URL) => Promise<URLSearchParams>;

export class DemoOAuthProvider implements OAuthClientProvider {
  private _tokens?: StoredOAuthTokens;
  private _verifier?: string;
  private _discovery?: OAuthDiscoveryState;
  /** Resolves with the callback query (?code=...&iss=...) once the user approves. */
  pendingCallback?: Promise<URLSearchParams>;

  constructor(
    private readonly clientId: string,
    private readonly redirectUri: string,
    private readonly onAuthorize: AuthorizationHandler,
  ) {}

  get redirectUrl() {
    return this.redirectUri;
  }

  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: "Demo CLI agent",
      redirect_uris: [this.redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
  }

  // Pre-registered client: we already know our client_id.
  clientInformation(): StoredOAuthClientInformation {
    return { client_id: this.clientId };
  }

  tokens() {
    return this._tokens;
  }
  saveTokens(tokens: StoredOAuthTokens) {
    this._tokens = tokens;
  }

  saveCodeVerifier(verifier: string) {
    this._verifier = verifier;
  }
  codeVerifier() {
    if (!this._verifier) throw new Error("No PKCE verifier saved");
    return this._verifier;
  }

  // Which authorization server we started with. Kept alongside the PKCE
  // verifier so the SDK can check the callback came from that same server.
  saveDiscoveryState(state: OAuthDiscoveryState) {
    this._discovery = state;
  }
  discoveryState() {
    return this._discovery;
  }

  redirectToAuthorization(authorizationUrl: URL) {
    this.pendingCallback = this.onAuthorize(authorizationUrl);
  }

  /** For logging in the demo: the scopes we currently hold. */
  get grantedScopes(): string {
    return this._tokens?.scope ?? "(none)";
  }
}
