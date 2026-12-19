import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
] as const;

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore if persistence is restricted in environment
});

export const googleProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  googleProvider.addScope(scope);
}

// Strict in-memory caching for Google Workspace OAuth access token (never stored in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const rawMessage = error instanceof Error ? error.message : String(error || '');
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Domain "${host}" is not authorized in Firebase Auth. Open from the primary app URL or add "${host}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`;
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow pop-ups for this site and tap Sign in with Google again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing login. Tap Sign in with Google again.';
    case 'auth/cancelled-popup-request':
      return 'Previous sign-in window was superseded. Please wait a second and tap Sign in with Google once.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In provider is disabled in Firebase Authentication Console.';
    case 'auth/network-request-failed':
      return 'Network error reaching Google Sign-In servers. Check your internet connection and retry.';
    default:
      return rawMessage || 'Google Sign-In failed. Please try again.';
  }
}

export function initAuth(
  onSignedInUser?: (user: User, firebaseIdToken: string, accessToken: string | null) => void,
  onSignedOut?: () => void
) {
  return onAuthStateChanged(auth, async (user) => {
    if (user) {
      try {
        const idToken = await user.getIdToken();
        onSignedInUser?.(user, idToken, cachedAccessToken);
      } catch {
        onSignedInUser?.(user, '', cachedAccessToken);
      }
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onSignedOut?.();
    }
  });
}

let activeSignInPromise: Promise<{ user: User; accessToken: string } | null> | null = null;

export async function googleSignIn(loginHintEmail?: string | null): Promise<{ user: User; accessToken: string } | null> {
  if (activeSignInPromise) {
    return activeSignInPromise;
  }

  activeSignInPromise = (async () => {
    isSigningIn = true;
    try {
      if (loginHintEmail) {
        googleProvider.setCustomParameters({ login_hint: loginHintEmail });
      } else {
        googleProvider.setCustomParameters({});
      }
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error('Failed to obtain Google Sheets access token. Please allow Google Drive & Sheets permissions.');
      }
      cachedAccessToken = credential.accessToken;
      return { user: result.user, accessToken: cachedAccessToken };
    } catch (error) {
      throw new Error(formatFirebaseAuthError(error));
    } finally {
      isSigningIn = false;
    }
  })();

  try {
    return await activeSignInPromise;
  } finally {
    activeSignInPromise = null;
  }
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearAccessToken(): void {
  cachedAccessToken = null;
}

export async function logout(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}
