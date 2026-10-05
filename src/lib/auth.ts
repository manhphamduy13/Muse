import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  signOut
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { UserProfile } from '../types';

// Prevent duplicate initialization
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
// Request Google Drive scope per user specification
provider.addScope('https://www.googleapis.com/auth/drive.file');
provider.setCustomParameters({
  prompt: 'select_account'
});

// Flag to indicate if we are in the middle of a sign-in flow.
let isSigningIn = false;
// Cache the access token in memory (never in localStorage per security requirements)
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: UserProfile, token: string) => void,
  onAuthFailure?: () => void
) => {
  if (window.electronAPI) {
    let active = true;
    window.electronAPI.restoreGoogleAuth().then(session => {
      if (!active) return;
      if (session) {
        cachedAccessToken = session.accessToken;
        onAuthSuccess?.(session.profile, session.accessToken);
      } else {
        onAuthFailure?.();
      }
    }).catch(() => active && onAuthFailure?.());
    return () => { active = false; };
  }

  return onAuthStateChanged(auth, async user => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.({ uid: user.uid, email: user.email, displayName: user.displayName, photoURL: user.photoURL }, cachedAccessToken);
      } else if (!isSigningIn) {
        // Token might need re-fetching or user needs to re-authenticate with popup
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const googleSignIn = async (clientId?: string): Promise<{ accessToken: string; profile: UserProfile } | null> => {
  try {
    isSigningIn = true;
    if (window.electronAPI) {
      const session = await window.electronAPI.googleSignIn(clientId || String(firebaseConfig.oAuthClientId || ''));
      cachedAccessToken = session.accessToken;
      return session;
    }
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google OAuth did not return an access token. Please try again.');
    }

    cachedAccessToken = credential.accessToken;
    const profile: UserProfile = {
      uid: result.user.uid,
      email: result.user.email,
      displayName: result.user.displayName,
      photoURL: result.user.photoURL,
    };

    return { accessToken: cachedAccessToken, profile };
  } catch (error: any) {
    console.error('Google Sign In Error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const setAccessToken = (token: string | null) => {
  cachedAccessToken = token;
};

export const logout = async () => {
  if (window.electronAPI) await window.electronAPI.googleLogout();
  else await signOut(auth);
  cachedAccessToken = null;
};
