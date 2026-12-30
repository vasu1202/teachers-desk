import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { activateWithSession } from "./sessionActivation";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import {
  activateStudentSession,
  consumeStudentToolUse,
  saveStudentMobile,
  validateStudentSession,
} from "./student.functions";
import type { ConsumeResult, StudentProfile } from "./types/workspace";

const DEVICE_KEY = "bed-desk-device-id";
const SESSION_KEY = "bed-desk-active-session-id";

function persistentId(key: string): string {
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const created = crypto.randomUUID();
    localStorage.setItem(key, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

function clearSessionId() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // The next sign-in can still create a fresh in-memory session.
  }
}

export function useStudent() {
  const [status, setStatus] = useState<"loading" | "signed_out" | "signed_in">("loading");
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [welcome, setWelcome] = useState(false);
  const [notice, setNotice] = useState("");
  const [authError, setAuthError] = useState("");
  const activationKey = useRef("");
  const authRevision = useRef(0);
  const queryClient = useQueryClient();
  const activate = useServerFn(activateStudentSession);
  const validate = useServerFn(validateStudentSession);
  const consume = useServerFn(consumeStudentToolUse);
  const storeMobile = useServerFn(saveStudentMobile);

  const activateUser = useCallback(
    async (id: string, userEmail: string) => {
      const deviceId = persistentId(DEVICE_KEY);
      const sessionId = persistentId(SESSION_KEY);
      const key = `${id}:${sessionId}`;
      if (activationKey.current === key) return;
      activationKey.current = key;
      setStatus("loading");
      setAuthError("");
      try {
        const result = await activateWithSession(
          async () => { const { data, error } = await supabase.auth.getSession(); return !error && data.session?.user.id === id; },
          () => activate({ data: { deviceId, sessionId } }),
        );
        if (activationKey.current !== key) return;
        setProfile(result.profile);
        setUserId(id);
        setEmail(userEmail);
        setWelcome(result.isFirstLogin);
        if (result.replacedDevice) {
          setNotice("This device is now active. Your previous device has been signed out.");
        }
        setStatus("signed_in");
      } catch (error) {
        if (activationKey.current !== key) return;
        activationKey.current = "";
        setAuthError(error instanceof Error ? error.message : "We could not open your student account. Check your connection and try again.");
        setStatus("signed_out");
      }
    },
    [activate],
  );

  useEffect(() => {
    let mounted = true;
    const revision = authRevision.current;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!mounted || revision !== authRevision.current) return;
      if (error || !data.user) {
        setStatus("signed_out");
        return;
      }
      void activateUser(data.user.id, data.user.email ?? "");
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        authRevision.current += 1;
        const user = session.user;
        window.setTimeout(() => {
          if (mounted) void activateUser(user.id, user.email ?? "");
        }, 0);
      } else if (event === "SIGNED_OUT") {
        authRevision.current += 1;
        activationKey.current = "";
        setUserId("");
        setProfile(null);
        setWelcome(false);
        setStatus("signed_out");
      }
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [activateUser]);

  useEffect(() => {
    if (status !== "signed_in" || !userId) return;
    const check = async () => {
      try {
        const result = await validate({
          data: { deviceId: persistentId(DEVICE_KEY), sessionId: persistentId(SESSION_KEY) },
        });
        if (!result.valid) {
          setNotice("Your account was opened on another device. Sign in again to switch back here.");
          clearSessionId();
          await supabase.auth.signOut({ scope: "local" });
        }
      } catch {
        // A temporary network failure should not sign a student out.
      }
    };
    void check();
    const interval = window.setInterval(() => void check(), 30_000);
    return () => window.clearInterval(interval);
  }, [status, userId, validate]);

  const consumeUse = useCallback(
    async (featureId: string): Promise<ConsumeResult> => {
      try {
        const result = await consume({ data: { featureId } });
        setProfile((current) =>
          current
            ? {
                ...current,
                remainingUses: {
                  ...current.remainingUses,
                  [featureId]: result.remainingUses,
                },
                planType: result.planType,
                planExpiresAt: result.planExpiresAt,
              }
            : current,
        );
        return result.allowed
          ? { ok: true }
          : { ok: false, message: "Your free uses for this tool are finished." };
      } catch {
        return { ok: false, message: "We could not verify your allowance. Please try again." };
      }
    },
    [consume],
  );

  const refresh = useCallback(async () => {
    try {
      const result = await activate({
        data: { deviceId: persistentId(DEVICE_KEY), sessionId: persistentId(SESSION_KEY) },
      });
      setProfile(result.profile);
    } catch {
      // The paid access is already saved on the server and shows on the next visit.
    }
  }, [activate]);

  async function saveMobile(mobile: string): Promise<boolean> {
    try {
      await storeMobile({ data: { mobile } });
      setProfile((current) => (current ? { ...current, mobile } : current));
      return true;
    } catch {
      return false;
    }
  }

  async function signOut() {
    activationKey.current = "";
    authRevision.current += 1;
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) { setNotice("Log out could not finish. Please try again."); return; }
    clearSessionId();
    setUserId("");
    setEmail("");
    setProfile(null);
    setStatus("signed_out");
  }

  function retry() {
    if (userId) void activateUser(userId, email);
    else window.location.reload();
  }

  return {
    status,
    userId,
    email,
    profile,
    welcome,
    notice,
    authError,
    consumeUse,
    signOut,
    saveMobile,
    refresh,
    retry,
    dismissWelcome: () => setWelcome(false),
    dismissNotice: () => setNotice(""),
  };
}
