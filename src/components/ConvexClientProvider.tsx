"use client";

import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  ConvexProvider,
  ConvexReactClient,
  useMutation,
  useQuery,
} from "convex/react";
import { api } from "../../convex/_generated/api";
import { ToastProvider } from "./ToastProvider";

const convex = new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!);
const STORAGE_KEY = "tourbracket_session_token";

interface AuthContextValue {
  sessionToken: string | null;
  viewer: ReturnType<typeof useViewerQuery>;
  setSession: (token: string | null) => void;
  ready: boolean;
}

function useViewerQuery(token: string | null) {
  return useQuery(api.auth.viewer, { sessionToken: token ?? undefined });
}

const AuthContext = createContext<AuthContextValue>({
  sessionToken: null,
  viewer: undefined,
  setSession: () => {},
  ready: false,
});

function AuthInner({ children }: { children: ReactNode }) {
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const heartbeat = useMutation(api.auth.heartbeat);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) setSessionToken(saved);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!sessionToken) return;
    heartbeat({ sessionToken }).catch(() => {});
    const id = setInterval(() => {
      heartbeat({ sessionToken }).catch(() => {});
    }, 60 * 1000);
    return () => clearInterval(id);
  }, [sessionToken, heartbeat]);

  const viewer = useViewerQuery(sessionToken);

  function setSession(token: string | null) {
    setSessionToken(token);
    if (token) {
      window.localStorage.setItem(STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  }

  return (
    <AuthContext.Provider value={{ sessionToken, viewer, setSession, ready }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return (
    <ConvexProvider client={convex}>
      <ToastProvider>
        <AuthInner>{children}</AuthInner>
      </ToastProvider>
    </ConvexProvider>
  );
}
