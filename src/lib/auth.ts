import type { UserProfile } from '../types';
import { isTauri, tauriInvoke } from './tauriBridge';

// OAuth access tokens exist only in memory and are never bundled or written to
// localStorage. Muse does not ship a Google/Firebase API key or OAuth client ID.
let cachedAccessToken: string | null = null;

export const initAuth = (
  _onAuthSuccess?: (user: UserProfile, token: string) => void,
  onAuthFailure?: () => void,
) => {
  onAuthFailure?.();
  return () => {};
};

export const googleSignIn = async (
  clientId?: string,
): Promise<{ accessToken: string; profile: UserProfile }> => {
  if (!isTauri()) {
    throw new Error('Google Drive sign-in is available only in the Muse desktop app.');
  }
  if (!clientId?.trim()) {
    throw new Error('Add your own Google OAuth Desktop Client ID in Settings → Google Drive before connecting.');
  }

  const native = await tauriInvoke<{
    access_token: string;
    profile: { id: string; email?: string; name?: string; picture?: string };
  }>('google_oauth_sign_in', { clientId: clientId.trim() });
  if (!native?.access_token) throw new Error('Google sign-in did not complete.');

  cachedAccessToken = native.access_token;
  return {
    accessToken: native.access_token,
    profile: {
      uid: native.profile.id,
      email: native.profile.email || null,
      displayName: native.profile.name || null,
      photoURL: native.profile.picture || null,
    },
  };
};

export const getAccessToken = async (): Promise<string | null> => cachedAccessToken;

export const setAccessToken = (token: string | null) => {
  cachedAccessToken = token;
};

export const logout = async () => {
  cachedAccessToken = null;
};
