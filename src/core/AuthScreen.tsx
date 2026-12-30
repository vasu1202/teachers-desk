import { useState } from "react";
import { BookOpen, KeyRound, LogIn, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";

function GoogleMark() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

type Mode = "signup" | "login" | "forgot";
export const MOBILE_PATTERN = /^\+?[0-9]{10,13}$/;

export function AuthScreen({ notice, error }: { notice?: string; error?: string }) {
  const [mode, setMode] = useState<Mode>("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mobile, setMobile] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [localError, setLocalError] = useState("");

  function switchMode(next: Mode) {
    setMode(next);
    setMessage("");
    setLocalError("");
  }

  async function google() {
    setBusy(true);
    setLocalError("");
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      setLocalError("Google sign-in could not start. Please use email and password instead.");
      setBusy(false);
    }
    if (!result.redirected && !result.error) setBusy(false);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setLocalError("");
    setMessage("");
    const address = email.trim();
    if (mode === "signup") {
      const phone = mobile.replace(/[\s-]/g, "");
      if (!MOBILE_PATTERN.test(phone)) {
        setBusy(false);
        setLocalError("Enter a valid mobile number (10 digits, country code optional).");
        return;
      }
      const { data, error: authError } = await supabase.auth.signUp({
        email: address,
        password,
        options: { emailRedirectTo: window.location.origin, data: { mobile: phone } },
      });
      setBusy(false);
      if (authError) setLocalError(authError.message);
      else if (!data.session)
        setMessage("Account created. Open the confirmation link we emailed you, then log in here.");
    } else if (mode === "login") {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: address, password });
      setBusy(false);
      if (authError) setLocalError(authError.message);
    } else {
      const { error: authError } = await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      setBusy(false);
      if (authError) setLocalError("The reset email could not be sent. Check the address and try again.");
      else setMessage("Check your email for a link to set a new password.");
    }
  }

  const heading =
    mode === "signup" ? "Create your account" : mode === "login" ? "Welcome back" : "Reset your password";
  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand-mark mx-auto mb-5 border-border text-primary">
          <BookOpen className="size-6" />
        </div>
        <div className="eyebrow">B.ED. DESK</div>
        <h1 className="mt-3 font-serif text-3xl">{heading}</h1>
        {mode !== "forgot" && (
          <div className="mt-5 grid grid-cols-2 gap-2" role="tablist" aria-label="Account type">
            <Button
              role="tab"
              aria-selected={mode === "signup"}
              variant={mode === "signup" ? "default" : "outline"}
              onClick={() => switchMode("signup")}
            >
              <UserPlus />
              First-time user
            </Button>
            <Button
              role="tab"
              aria-selected={mode === "login"}
              variant={mode === "login" ? "default" : "outline"}
              onClick={() => switchMode("login")}
            >
              <LogIn />
              Log in
            </Button>
          </div>
        )}
        {(notice || error || localError) && (
          <p role="alert" className="mt-5 rounded-md bg-sun p-3 text-sm text-sun-foreground">
            {localError || notice || error}
          </p>
        )}
        {message && <p className="mt-5 rounded-md bg-sage p-3 text-sm text-sage-foreground">{message}</p>}
        <form onSubmit={submit} className="mt-5 space-y-3 text-left">
          <label className="field-label">
            Email address
            <input className="field" type="email" autoComplete="email" required value={email}
              onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
          </label>
          {mode !== "forgot" && (
            <label className="field-label">
              {mode === "signup" ? "Set password" : "Password"}
              <input className="field" type="password" required minLength={6}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
          )}
          {mode === "signup" && (
            <label className="field-label">
              Mobile number
              <input className="field" type="tel" inputMode="tel" autoComplete="tel" required
                value={mobile} onChange={(event) => setMobile(event.target.value)} placeholder="9876543210" />
              <span className="text-xs text-muted-foreground">We use it to remind you before a subscription ends.</span>
            </label>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {mode === "signup" ? <UserPlus /> : mode === "login" ? <LogIn /> : <KeyRound />}
            {mode === "signup" ? "Create account" : mode === "login" ? "Log in" : "Send reset link"}
          </Button>
        </form>
        {mode === "login" && (
          <Button variant="link" className="mt-2" onClick={() => switchMode("forgot")}>
            Forgot password?
          </Button>
        )}
        {mode === "forgot" && (
          <Button variant="link" className="mt-2" onClick={() => switchMode("login")}>
            Back to log in
          </Button>
        )}
        {mode !== "forgot" && (
          <>
            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" />
            </div>
            <Button variant="outline" className="google-button w-full" disabled={busy} onClick={google}>
              <GoogleMark />
              Continue with Google
            </Button>
          </>
        )}
        <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">
          One active device per account. Every paid tool includes 2 free trial uses.
        </p>
      </section>
    </main>
  );
}
