import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  loginAdmin,
  logoutAdmin,
  restoreAdminSession,
  type AdminUser,
} from "@/lib/admin-auth-api";
import type { AdminAuthStatus } from "@/lib/admin-auth-state";

type AdminAuthState =
  | { status: "idle" | "loading" | "unauthenticated"; user: null }
  | { status: "authenticated"; user: AdminUser }
  | { status: "error"; user: null; message: string };

type AdminAuthContextValue = {
  state: AdminAuthState;
  restore: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);
const apiBaseUrl = import.meta.env.VITE_API_URL ?? "";

function authStatus(state: AdminAuthState): AdminAuthStatus {
  return state.status;
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AdminAuthState>({
    status: "idle",
    user: null,
  });
  const stateRef = useRef(state);
  const restorePromise = useRef<Promise<void> | null>(null);

  const updateState = useCallback((nextState: AdminAuthState) => {
    stateRef.current = nextState;
    setState(nextState);
  }, []);

  const restore = useCallback(async () => {
    const currentStatus = authStatus(stateRef.current);
    if (currentStatus === "authenticated" || currentStatus === "unauthenticated") {
      return;
    }
    if (restorePromise.current) {
      return restorePromise.current;
    }

    updateState({ status: "loading", user: null });
    const task = (async () => {
      try {
        const user = await restoreAdminSession(apiBaseUrl);
        updateState(
          user
            ? { status: "authenticated", user }
            : { status: "unauthenticated", user: null },
        );
      } catch (error) {
        updateState({
          status: "error",
          user: null,
          message:
            error instanceof Error
              ? error.message
              : "Unable to verify your admin session.",
        });
      } finally {
        restorePromise.current = null;
      }
    })();
    restorePromise.current = task;
    return task;
  }, [updateState]);

  const login = useCallback(
    async (email: string, password: string) => {
      updateState({ status: "loading", user: null });
      try {
        const user = await loginAdmin(email, password, apiBaseUrl);
        updateState({ status: "authenticated", user });
      } catch (error) {
        updateState({ status: "unauthenticated", user: null });
        throw error;
      }
    },
    [updateState],
  );

  const logout = useCallback(async () => {
    const previousState = stateRef.current;
    try {
      await logoutAdmin(apiBaseUrl);
      updateState({ status: "unauthenticated", user: null });
    } catch (error) {
      updateState(previousState);
      throw error;
    }
  }, [updateState]);

  return (
    <AdminAuthContext.Provider value={{ state, restore, login, logout }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error("useAdminAuth must be used within AdminAuthProvider.");
  }
  return context;
}
