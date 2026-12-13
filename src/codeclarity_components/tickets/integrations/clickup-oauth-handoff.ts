// Holds the ClickUp OAuth token in memory between the callback page and the setup dialog.
let pendingToken: string | null = null;

export function holdClickUpOAuthToken(token: string): void {
  pendingToken = token;
}

// Returns the held token once, then forgets it.
export function takeClickUpOAuthToken(): string | null {
  const token = pendingToken;
  pendingToken = null;
  return token;
}

// Only the hash of a connection's state is kept in the tab.
const STATE_HASH_KEY = "clickup_oauth_state_hash";

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

// Keeps the hash of the state the API gave for this connection.
export async function keepClickUpOAuthState(state: string): Promise<void> {
  sessionStorage.setItem(STATE_HASH_KEY, await sha256Hex(state));
}

// True when ClickUp's state is the one kept; the kept one is forgotten either way.
export async function takeClickUpOAuthStateMatch(
  state: unknown,
): Promise<boolean> {
  const kept = sessionStorage.getItem(STATE_HASH_KEY);
  sessionStorage.removeItem(STATE_HASH_KEY);
  if (!kept || typeof state !== "string" || state === "") return false;
  return (await sha256Hex(state)) === kept;
}
