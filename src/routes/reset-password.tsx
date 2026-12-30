import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password · B.Ed. Desk" },
      { name: "description", content: "Choose a new password for your B.Ed. Desk account." },
      { property: "og:title", content: "Set a new password · B.Ed. Desk" },
      { property: "og:description", content: "Choose a new password for your B.Ed. Desk account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setReady(true);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) setError(updateError.message);
    else setMessage("Your password has been changed. You can now go back and use the app.");
  }

  return (
    <main className="auth-page">
      <section className="auth-card text-left">
        <h1 className="font-serif text-3xl">Set a new password</h1>
        {!ready && !message && (
          <p className="mt-4 text-sm text-muted-foreground">
            Open this page from the reset link in your email. Links expire after a while; you can ask
            for a new one on the log-in screen.
          </p>
        )}
        {error && <p role="alert" className="mt-4 rounded-md bg-sun p-3 text-sm text-sun-foreground">{error}</p>}
        {message ? (
          <p className="mt-4 rounded-md bg-sage p-3 text-sm text-sage-foreground">{message}</p>
        ) : (
          ready && (
            <form onSubmit={save} className="mt-5 space-y-3">
              <label className="field-label">
                New password
                <input className="field" type="password" required minLength={6} autoComplete="new-password"
                  value={password} onChange={(event) => setPassword(event.target.value)} />
              </label>
              <label className="field-label">
                Confirm new password
                <input className="field" type="password" required minLength={6} autoComplete="new-password"
                  value={confirm} onChange={(event) => setConfirm(event.target.value)} />
              </label>
              <Button type="submit" className="w-full" disabled={busy}>
                <KeyRound />
                Save new password
              </Button>
            </form>
          )
        )}
        <Button asChild variant="link" className="mt-4 px-0">
          <Link to="/">Back to B.Ed. Desk</Link>
        </Button>
      </section>
    </main>
  );
}
