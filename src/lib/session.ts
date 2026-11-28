// FR-5: long-lived tokens in localStorage. Player and admin keys are separate,
// so the game master can be logged in as both in the same browser (spec §2).

const PLAYER_KEY = "wf.session";
const ADMIN_KEY = "wf.admin";

function read(key: string): string | undefined {
  try {
    return localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined; // private mode / blocked storage
  }
}

function write(key: string, value: string | undefined) {
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage unavailable: the card stays the key, scanning again restores the session.
  }
}

export const getSessionToken = () => read(PLAYER_KEY);
export const setSessionToken = (token: string | undefined) => write(PLAYER_KEY, token);
export const getAdminToken = () => read(ADMIN_KEY);
export const setAdminToken = (token: string | undefined) => write(ADMIN_KEY, token);
