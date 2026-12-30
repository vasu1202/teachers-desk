import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  CloudUpload,
  ShoppingCart,
  Sparkles,
  LayoutDashboard,
  LogOut,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DEFAULT_FEATURE_IDS, FEATURES_CONFIG } from "@/app/featureRegistry";
import { APP_FLAGS, FREE_FEATURE_IDS, MONTHLY_PRICES } from "@/app/config";
import { useWorkspace, parseWorkspaceBackup, STORAGE_KEY } from "@/core/useWorkspace";
import { useStudent } from "@/core/useStudent";
import { useLocalAccess } from "@/core/useLocalAccess";
import { useLanguage } from "@/core/LanguageProvider";
import { LANGUAGES, isLanguage } from "@/core/languages";
import { useCommerce, expiryApproaching } from "@/core/CommerceProvider";
import { AuthScreen } from "@/core/AuthScreen";
import { ToolGuide } from "@/core/ToolGuide";
import { WorkProgress } from "@/core/WorkProgress";
import { BubbleDesk, BubbleDock, MANAGE_BUBBLE, MY_WORK_BUBBLE, type DeskBubble } from "@/core/BubbleDesk";
import { loadAccountWorkspace, saveAccountWorkspace } from "@/lib/workspace.functions";
import { downloadCloudWorkspace } from "@/core/sync.functions";
import { hasActiveMonthlyPass, hasActiveToolSubscription, soonestToolExpiry } from "@/core/accessRules";
import { AdminDashboard } from "@/core/AdminDashboard";
import { MOBILE_PATTERN } from "@/core/AuthScreen";
import type { FeatureAccess, Resource, GeneratedOutput, Workspace } from "@/core/types/workspace";
const CompletionHub = lazy(() => import("@/features/completion-hub"));
const FeatureCatalog = lazy(() => import("@/features/feature-catalog"));
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "B.Ed. Desk — Your teaching workspace" },
      {
        name: "description",
        content:
          "A six-language teaching desk for lesson plans, sample-faithful question papers, presentations, dictation, free TET references and classroom notes.",
      },
      { property: "og:title", content: "B.Ed. Desk — Your teaching workspace" },
      {
        property: "og:description",
        content:
          "Prepare, save and teach with a six-language workspace for B.Ed. internship teachers.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});
function Index() {
  return APP_FLAGS.requireLogin ? <AccountWorkspace /> : <VerificationWorkspace />;
}
function VerificationWorkspace() {
  const workspace = useWorkspace(DEFAULT_FEATURE_IDS);
  const local = useLocalAccess();
  const { addToCart, cart, setCart } = useCommerce();
  // Only B.Ed. Desk sets end dates; without a confirmed account payment there is none to show.
  useEffect(() => {
    if (cart.expiresAt) setCart((value) => ({ ...value, expiresAt: "" }));
  }, [cart.expiresAt]);
  const access: FeatureAccess = {
    profile: null,
    hasActivePass: false,
    remainingUses: local.remainingUses,
    consumeUse: local.consumeUse,
    openUpgrade: () => {},
    addToCart,
  };
  return <WorkspaceShell workspace={workspace} access={access} />;
}
// Login and private cloud access stay isolated and are only mounted when login is re-enabled.
function AccountWorkspace() {
  const student = useStudent();
  if (student.status === "loading") return <main className="auth-page">Opening B.Ed. Desk…</main>;
  if (student.status === "signed_out") return <AuthScreen {...(student.notice ? { notice: student.notice } : {})} {...(student.authError ? { error: student.authError } : {})} />;
  return <SignedInWorkspace key={student.userId} student={student} />;
}
function SignedInWorkspace({ student }: { student: ReturnType<typeof useStudent> }) {
  const workspace = useWorkspace(DEFAULT_FEATURE_IDS, student.userId ?? undefined);
  const { addToCart, setCart } = useCommerce();
  const serverExpiry = student.profile?.planExpiresAt ?? "";
  useEffect(() => {
    setCart((value) => ({ ...value, expiresAt: serverExpiry }));
  }, [serverExpiry]);
  const download = useServerFn(downloadCloudWorkspace);
  const load = useServerFn(loadAccountWorkspace);
  const save = useServerFn(saveAccountWorkspace);
  const [message, setMessage] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const revision = useRef(0);
  const lastSaved = useRef("");
  const [conflict, setConflict] = useState(false);
  const pendingKey = `${STORAGE_KEY}:pending:${student.userId}`;
  const serialized = JSON.stringify({ resources: workspace.resources, outputs: workspace.outputs, patterns: workspace.patterns, drafts: workspace.drafts, enabledFeatureIds: workspace.enabledFeatureIds });
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: (result, variables) => {
      if (!result.ok) { setConflict(true); setMessage("A newer save exists on another device. Your device copy is safe; export a backup before reloading cloud work."); return; }
      revision.current = result.revision;
      lastSaved.current = variables.data.workspace;
      try { localStorage.removeItem(pendingKey); } catch { /* Device cache is optional. */ }
      setMessage("Saved to your account");
    },
    onError: () => setMessage("Cloud save failed. Your device copy is safe. Tap Sync to cloud to retry."),
  });
  const busy = mutation.isPending;
  const downloaded = useRef("");
  useEffect(() => {
    if (!workspace.ready || student.status !== "signed_in" || !student.userId || downloaded.current === student.userId)
      return;
    downloaded.current = student.userId;
    let cancelled = false;
    void load().then(async (value) => {
      if (cancelled) return;
      if (value) {
        revision.current = value.revision;
        workspace.restoreWorkspace(parseWorkspaceBackup(value.workspace, DEFAULT_FEATURE_IDS));
        lastSaved.current = value.workspace;
      } else {
        const legacy = await download();
        if (cancelled) return;
        workspace.mergeCloud(legacy.resources, legacy.outputs);
      }
      try {
        const raw = localStorage.getItem(pendingKey);
        if (raw) {
          const pending: unknown = JSON.parse(raw);
          if (pending && typeof pending === "object" && "workspace" in pending && typeof pending.workspace === "string" && "revision" in pending) {
            workspace.restoreWorkspace(parseWorkspaceBackup(pending.workspace, DEFAULT_FEATURE_IDS));
            if (pending.revision !== revision.current) {
              setConflict(true);
              setMessage("Your device has unsynced changes and another device saved newer work. Export a backup, then tap Sync to cloud to reload the account copy.");
            }
          }
        }
      } catch { setMessage("A device backup could not be opened. Your account copy is safe."); }
      setHydrated(true);
      setMessage((current) => current || "Account workspace opened");
    }).catch(() => { if (!cancelled) { downloaded.current = ""; setMessage("Cloud restore failed. Reload to try again; your device copy is safe."); } });
    return () => { cancelled = true; downloaded.current = ""; };
  }, [workspace.ready, student.status, student.userId]);
  useEffect(() => {
    if (!hydrated || serialized === lastSaved.current) return;
    try { localStorage.setItem(pendingKey, JSON.stringify({ workspace: serialized, revision: revision.current })); } catch { /* Workspace reports device storage failures. */ }
    if (busy || conflict || mutation.isError) return;
    const timer = window.setTimeout(() => mutation.mutate({ data: { workspace: serialized, revision: revision.current } }), 900);
    return () => window.clearTimeout(timer);
  }, [serialized, hydrated, busy, conflict, mutation.isError]);
  async function syncNow() {
    if (!hydrated) return;
    if (conflict) {
      if (!window.confirm("Reload the newer cloud workspace? This replaces this device’s unsynced work. Export a backup first if you need to keep it.")) return;
      try {
        const value = await load();
        if (!value) throw new Error("No account copy");
        revision.current = value.revision;
        lastSaved.current = value.workspace;
        workspace.restoreWorkspace(parseWorkspaceBackup(value.workspace, DEFAULT_FEATURE_IDS));
        localStorage.removeItem(pendingKey);
        setConflict(false);
        mutation.reset();
        setMessage("Opened the newer account copy");
      } catch { setMessage("Cloud reload failed. Your device copy is unchanged."); }
      return;
    }
    mutation.mutate({ data: { workspace: serialized, revision: revision.current } });
  }
  if (student.status === "loading") return <main className="auth-page">Opening B.Ed. Desk…</main>;
  if (student.status === "signed_out")
    return (
      <AuthScreen
        {...(student.notice ? { notice: student.notice } : {})}
        {...(student.authError ? { error: student.authError } : {})}
      />
    );
  if (!hydrated) return <main className="auth-page" role="status">{message || "Opening your saved account workspace…"}<Button variant="outline" onClick={() => window.location.reload()}>Retry opening workspace</Button></main>;
  const access: FeatureAccess = {
    profile: student.profile,
    hasActivePass: hasActiveMonthlyPass(student.profile),
    remainingUses: (id) =>
      FREE_FEATURE_IDS.has(id) ? Infinity : (student.profile?.remainingUses[id] ?? 0),
    consumeUse: (id) =>
      FREE_FEATURE_IDS.has(id) ? Promise.resolve({ ok: true }) : student.consumeUse(id),
    openUpgrade: () => {},
    addToCart,
    refresh: student.refresh,
  };
  return (
    <WorkspaceShell
      workspace={workspace}
      access={access}
      account={{
        email: student.email,
        sync: syncNow,
        signOut: student.signOut,
        busy,
        message: busy ? "Saving to your account…" : message,
        isAdmin: Boolean(student.profile?.isAdmin),
        needsMobile: !student.profile?.mobile,
        saveMobile: student.saveMobile,
      }}
    />
  );
}
interface Location {
  id: string;
  source: Resource | GeneratedOutput | null;
}
function WorkspaceShell({
  workspace,
  access: baseAccess,
  account,
}: {
  workspace: Workspace;
  access: FeatureAccess;
  account?: {
    email: string;
    sync: () => Promise<void>;
    signOut: () => Promise<void>;
    busy: boolean;
    message: string;
    isAdmin: boolean;
    needsMobile: boolean;
    saveMobile: (mobile: string) => Promise<boolean>;
  };
}) {
  const { language, setLanguage, t } = useLanguage();
  const { cart, addToCart } = useCommerce();
  const [location, setLocation] = useState<Location>({ id: "desk", source: null });
  const history = useRef<Location[]>([]);
  const [catalog, setCatalog] = useState(false),
    [admin, setAdmin] = useState(false),
    [mobile, setMobile] = useState(""),
    [mobileError, setMobileError] = useState(""),
    [needsCart, setNeedsCart] = useState("");
  const [notice, setNotice] = useState(""),
    [liked, setLiked] = useState("");
  const [dockMenuId, setDockMenuId] = useState<string | null>(null);
  const [visit, setVisit] = useState(0);
  const active = location.id;
  function navigate(id: string, source?: Resource | GeneratedOutput) {
    if (id === "feature-catalog") {
      setCatalog(true);
      return;
    }
    const normalized = id === "home" ? "resource-vault" : id;
    setVisit((n) => n + 1);
    history.current.push(location);
    setLocation({ id: normalized, source: source ?? null });
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function back() {
    setVisit((n) => n + 1);
    setLocation(history.current.pop() ?? { id: "desk", source: null });
  }
  const subscribed = (id: string) =>
    FREE_FEATURE_IDS.has(id) || hasActiveToolSubscription(baseAccess.profile, id);
  const access: FeatureAccess = {
    ...baseAccess,
    hasActivePass: baseAccess.profile ? subscribed(active) : baseAccess.hasActivePass,
    consumeUse: async (id) => {
      const result = await baseAccess.consumeUse(id);
      if (result.ok && !subscribed(id)) setLiked(id);
      else if (!result.ok) {
        setNotice(result.message ?? "Your free trial uses are finished.");
        setNeedsCart(id);
      }
      return result;
    },
    openUpgrade: () => {
      setNotice(
        "This tool’s free trial uses are finished. Add it to your cart to keep generating — your notes, drafts and exports stay available.",
      );
      setNeedsCart(active);
    },
    addToCart,
  };
  const current = FEATURES_CONFIG.find((feature) => feature.id === active);
  const Component = active === "completion-hub" ? CompletionHub : current?.component;
  const currentTitle =
    active === "completion-hub" ? t("My Work") : active === "desk" ? "B.Ed. Desk" : t(current?.shortTitle ?? "Resource vault");
  const props = { workspace, access, source: location.source, onNavigate: navigate, onBack: back };
  const features = FEATURES_CONFIG.filter((feature) =>
    workspace.enabledFeatureIds.includes(feature.id),
  );
  const paidUntil = (id: string) => !FREE_FEATURE_IDS.has(id) && subscribed(id);
  const bubbles: DeskBubble[] = [
    { ...MY_WORK_BUBBLE, label: t("My Work"), ...(workspace.outputs.length ? { badge: String(workspace.outputs.length) } : {}) },
    ...features.map((feature) => ({
      id: feature.id,
      label: t(feature.bubble ?? feature.shortTitle),
      icon: feature.icon,
      tone: feature.tone,
      ...(feature.id === "subscription-cart" && cart.tools.length
        ? { badge: String(cart.tools.length) }
        : paidUntil(feature.id) ? { badge: "✓" } : {}),
    })),
    { ...MANAGE_BUBBLE, label: t("Add tools") },
  ];
  return (
    <div className="workspace-shell min-h-dvh">
      <main className="app-main min-w-0">
        <header className="topbar compact-topbar no-print">
          <div className="flex min-w-0 items-center gap-2">
            {active !== "desk" && (
              <Button variant="outline" size="icon" className="topbar-control shrink-0" aria-label="Back" title={t("Back")} onClick={back}>
                <ArrowLeft />
              </Button>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <select
              aria-label="Workspace language"
              className="field language-select"
              value={language}
              onChange={(event) => {
                if (isLanguage(event.target.value)) setLanguage(event.target.value);
              }}
            >
              {LANGUAGES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            {account && (
              <Button variant="outline" size="icon" className="topbar-control" aria-label="Log out" title="Log out" onClick={() => void account.signOut()}>
                <LogOut />
              </Button>
            )}
          </div>
        </header>
        <div className="content-wrap">
          <WorkProgress />
          {account && (active === "desk" || /failed|newer|unsynced|could not/i.test(account.message)) && (
            <div className="mb-3 flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground no-print">
              <span className="min-w-0 break-all">{account.email}</span>
              <span role="status">· {account.message}</span>
              <Button variant="outline" size="icon" className="size-8" aria-label="Sync to cloud" title="Sync to cloud" disabled={account.busy} onClick={() => void account.sync()}>
                <CloudUpload />
              </Button>
              {account.isAdmin && (
                <Button variant="outline" size="icon" className="size-8" aria-label="Admin dashboard" title="Admin dashboard" onClick={() => setAdmin(true)}>
                  <LayoutDashboard />
                </Button>
              )}
            </div>
          )}
          <Dialog open={!!account?.needsMobile}>
            <DialogContent className="sm:max-w-md [&>button]:hidden">
              <DialogHeader><DialogTitle>Complete your account</DialogTitle><DialogDescription>Add your mobile number once for subscription reminders.</DialogDescription></DialogHeader>
            <form
              className="mb-5 flex flex-wrap items-end gap-3 rounded-md border p-3 no-print"
              onSubmit={async (event) => {
                event.preventDefault();
                const phone = mobile.replace(/[\s-]/g, "");
                if (!MOBILE_PATTERN.test(phone)) {
                  setMobileError("Enter a valid mobile number.");
                  return;
                }
                setMobileError((await account?.saveMobile(phone)) ? "" : "Could not save. Try again.");
              }}
            >
              <label className="field-label min-w-0 flex-1">
                Add your mobile number for subscription reminders
                <input className="field" type="tel" value={mobile} onChange={(event) => setMobile(event.target.value)} />
              </label>
              <Button type="submit">Save mobile</Button>
              {mobileError && <span className="text-xs">{mobileError}</span>}
            </form>
            </DialogContent>
          </Dialog>
          {(() => {
            const soon = soonestToolExpiry(baseAccess.profile);
            return soon ? (
              <div role="status" className="mb-5 rounded-md bg-sun p-4 text-sm text-sun-foreground no-print">
                Your {t(FEATURES_CONFIG.find((f) => f.id === soon.featureId)?.shortTitle ?? "tool")} subscription ends on{" "}
                {new Date(soon.expiresAt).toLocaleDateString()}. Renew it to keep using it.
                <Button variant="link" onClick={() => { addToCart(soon.featureId); navigate("subscription-cart"); }}>
                  Renew in cart
                </Button>
              </div>
            ) : null;
          })()}
          {!baseAccess.profile && expiryApproaching(cart) && (
            <div
              role="status"
              className="mb-5 rounded-md bg-sun p-4 text-sm text-sun-foreground no-print"
            >
              Subscription reminder: your saved expiry date is {cart.expiresAt}.
              <Button variant="link" onClick={() => navigate("subscription-cart")}>
                Review reminders
              </Button>
            </div>
          )}
          {(notice || workspace.storageError) && (
            <div
              role="status"
              className="mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md bg-sun p-3 text-sm text-sun-foreground no-print"
            >
              <span>{workspace.storageError || notice}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Dismiss notice"
                onClick={() => setNotice("")}
              >
                <X />
              </Button>
            </div>
          )}
          {liked && (
            <div className="mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b pb-4 no-print">
              <div className="min-w-0">
                <p className="text-sm">
                  Liked{" "}
                  {t(
                    FEATURES_CONFIG.find((feature) => feature.id === liked)?.shortTitle ??
                      "this tool",
                  )}
                  ?
                </p>
                <Button
                  variant="link"
                  className="whitespace-normal px-0 text-left"
                  onClick={() => {
                    addToCart(liked);
                    setLiked("");
                  }}
                >
                  Add to Monthly Subscription Cart
                </Button>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Dismiss cart suggestion"
                onClick={() => setLiked("")}
              >
                <X />
              </Button>
            </div>
          )}
          {current && !FREE_FEATURE_IDS.has(active) && (
            <div className="tool-access-bar mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border p-3 no-print sm:flex">
              {subscribed(active) ? (
                <span className="min-w-0 text-sm">
                  <Check className="mr-1 inline size-4" />
                  Subscribed
                  {baseAccess.profile?.toolExpiries[active]
                    ? ` until ${new Date(baseAccess.profile.toolExpiries[active] ?? "").toLocaleDateString()}`
                    : ""}
                </span>
              ) : (
                <>
                  <span className="min-w-0 text-sm">
                    <Sparkles className="mr-1 inline size-4" />
                    Have a trial · {Math.max(0, access.remainingUses(active))} free{" "}
                    {access.remainingUses(active) === 1 ? "use" : "uses"} left
                    {needsCart === active ? " — this tool is not in your subscription" : ""}
                  </span>
                  <Button
                    size="sm"
                    className="shrink-0 sm:ml-auto"
                    onClick={() => {
                      addToCart(active);
                      navigate("subscription-cart");
                    }}
                  >
                    <ShoppingCart />
                    Add to cart · 20 days
                  </Button>
                </>
              )}
            </div>
          )}
          <div key={`${active}:${visit}`} className="view-transition min-w-0">
            <ToolGuide featureId={active} />
            <Suspense fallback={<div className="empty-state">Opening your workspace…</div>}>
              {current && !FREE_FEATURE_IDS.has(active) && !subscribed(active) && access.remainingUses(active) <= 0 ? (
                <section className="rounded-lg border bg-card p-8 space-y-4 text-center">
                  <h1 className="page-title">Trial ended</h1>
                  <p>Your free trial for {currentTitle} has ended. Subscribe for 20 days to continue using this tool. Your saved history remains in My Work.</p>
                  <Button onClick={() => { addToCart(active); navigate("subscription-cart"); }}>Add to cart · 20 days · ₹{MONTHLY_PRICES[active]}</Button>
                  <Button variant="outline" onClick={() => navigate("completion-hub")}>View My Work</Button>
                </section>
              ) : active === "desk" ? (
                <section className="desk-home">
                  <h1>{t("B.Ed. Desk")}</h1>
                  <p className="max-w-md text-sm text-muted-foreground">{t("Upload your resource as PDF and grab your notes from the tools")}</p>
                  <BubbleDesk bubbles={bubbles} onOpen={navigate} />
                </section>
              ) : Component ? <Component {...props} /> : <p>Choose a tool from your workspace.</p>}
            </Suspense>
          </div>
          <footer className="footer no-print">
            <span className="flex items-center gap-1.5">
              <Check className="size-3" />
              {account ? "Saved to your account when online · device backup retained." : "Saved on this device · export backups for safekeeping."}
            </span>
          </footer>
        </div>
      </main>
      {active !== "desk" && (
        <BubbleDock
          bubbles={bubbles}
          active={active}
          onOpen={navigate}
          onLongPress={(id) => setDockMenuId(id)}
        />
      )}
      <Dialog open={!!dockMenuId} onOpenChange={(open) => { if (!open) setDockMenuId(null); }}>
        <DialogContent className="sm:max-w-sm no-print">
          {dockMenuId && (() => {
            const tool = FEATURES_CONFIG.find((item) => item.id === dockMenuId);
            const title = dockMenuId === "completion-hub" ? t("My Work") : t(tool?.shortTitle ?? "Tool");
            const isFree = dockMenuId === "completion-hub" || FREE_FEATURE_IDS.has(dockMenuId);
            const isSubscribed = !isFree && subscribed(dockMenuId);
            const expiry = baseAccess.profile?.toolExpiries[dockMenuId];
            const inCart = cart.tools.includes(dockMenuId);
            const price = MONTHLY_PRICES[dockMenuId];
            const freeLeft = Math.max(0, access.remainingUses(dockMenuId));
            return (
              <>
                <DialogHeader>
                  <DialogTitle>{title}</DialogTitle>
                  <DialogDescription>
                    {isFree
                      ? "Free tool — always available"
                      : isSubscribed
                        ? expiry
                          ? `Subscribed until ${new Date(expiry).toLocaleDateString()}`
                          : "Active subscription"
                        : `₹${price ?? 49} · 20 days · ${freeLeft} free ${freeLeft === 1 ? "use" : "uses"} left`}
                  </DialogDescription>
                </DialogHeader>
                <div className="flex flex-wrap gap-2">
                  {!isFree && !isSubscribed && !inCart && (
                    <Button
                      className="flex-1"
                      onClick={() => {
                        addToCart(dockMenuId);
                        setDockMenuId(null);
                      }}
                    >
                      <ShoppingCart /> Add to cart
                    </Button>
                  )}
                  {!isFree && (inCart || isSubscribed) && (
                    <Button
                      variant={inCart ? "default" : "outline"}
                      className="flex-1"
                      onClick={() => {
                        setDockMenuId(null);
                        navigate("subscription-cart");
                      }}
                    >
                      <ShoppingCart /> View cart
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => {
                      const id = dockMenuId;
                      setDockMenuId(null);
                      navigate(id);
                    }}
                  >
                    Open tool
                  </Button>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
      <Dialog open={catalog} onOpenChange={setCatalog}>
        <DialogContent className="no-print">
          <DialogHeader>
            <DialogTitle>{t("Manage features")}</DialogTitle>
            <DialogDescription>Your teaching toolkit</DialogDescription>
          </DialogHeader>
          <Suspense fallback={<p>Opening tools…</p>}>
            <FeatureCatalog {...props} />
          </Suspense>
        </DialogContent>
      </Dialog>
      <Dialog open={admin} onOpenChange={setAdmin}>
        <DialogContent className="no-print">
          <DialogHeader>
            <DialogTitle>Admin dashboard</DialogTitle>
            <DialogDescription>Users, subscriptions and earnings across B.Ed. Desk</DialogDescription>
          </DialogHeader>
          {admin && <AdminDashboard />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
