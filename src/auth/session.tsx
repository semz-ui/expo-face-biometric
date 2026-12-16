import * as SecureStore from 'expo-secure-store';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { getProfile, login } from '@/api/auth';
import { UnauthorizedError } from '@/api/client';
import type { Employee } from '@/api/types';
import { clearReferenceFace } from '@/face/reference';

const TOKEN_KEY = 'taxit.token';

type SessionState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; token: string; employee: Employee }
  /** Logged in, but the profile couldn't be loaded (offline, or not set up for attendance). */
  | { status: 'profileError'; token: string; error: string };

type SessionContextValue = {
  state: SessionState;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  /** Reloads the profile; on a 401 the user is signed out. */
  refreshProfile(): Promise<void>;
  /** Call when any API call reports the token is no longer valid. */
  handleUnauthorized(): Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>');
  return value;
}

/** The signed-in employee and token; only call from screens behind the signed-in guard. */
export function useSignedIn() {
  const { state } = useSession();
  if (state.status !== 'signedIn') throw new Error('Not signed in');
  return state;
}

function errorText(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  const signOut = useCallback(async () => {
    clearReferenceFace();
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setState({ status: 'signedOut' });
  }, []);

  const loadProfile = useCallback(
    async (token: string) => {
      try {
        const employee = await getProfile(token);
        setState({ status: 'signedIn', token, employee });
      } catch (e) {
        if (e instanceof UnauthorizedError) return signOut();
        setState({ status: 'profileError', token, error: errorText(e) });
      }
    },
    [signOut],
  );

  // Restore the login from the last session.
  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync(TOKEN_KEY)
      .catch(() => null)
      .then((token) => {
        if (!active) return;
        if (token) loadProfile(token);
        else setState({ status: 'signedOut' });
      });
    return () => {
      active = false;
    };
  }, [loadProfile]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const token = await login(email.trim(), password);
      await SecureStore.setItemAsync(TOKEN_KEY, token);
      await loadProfile(token);

      console.log(token, "token")
    },
    [loadProfile],
  );


  const refreshProfile = useCallback(async () => {
    if (state.status === 'signedIn' || state.status === 'profileError') await loadProfile(state.token);
  }, [state, loadProfile]);

  const value = useMemo(
    () => ({ state, signIn, signOut, refreshProfile, handleUnauthorized: signOut }),
    [state, signIn, signOut, refreshProfile],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}
