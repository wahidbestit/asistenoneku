export const GUEST_STORAGE_KEY = "asistenone_guest_user";
export const GUEST_USER_ID = "guest-user-local";

export const GUEST_USER = {
  id: GUEST_USER_ID,
  email: "tamu@asistenone.local",
  role: "authenticated",
  aud: "authenticated",
  created_at: new Date().toISOString(),
  user_metadata: { name: "Pengguna Tamu" },
  app_metadata: { provider: "local" },
};

export function isGuestMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(GUEST_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function enableGuestMode(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, "true");
  } catch {}
}

export function disableGuestMode(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(GUEST_STORAGE_KEY);
  } catch {}
}
