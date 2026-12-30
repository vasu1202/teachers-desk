import { PageScanner } from "@/core/PageScanner";
import { openExternal } from "@/core/openExternal";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  Download,
  FileText,
  FolderOpen,
  HardDrive,
  Languages,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DEFAULT_FEATURE_IDS, FEATURES_CONFIG } from "@/app/featureRegistry";
import { SUBJECTS, STANDARDS } from "@/core/samples";
import { OutputActions } from "@/core/OutputActions";
import { ACCEPTED_FILE_EXTENSIONS, extractTextFromFile } from "@/core/extractFile";
import {
  MAX_STORAGE_BYTES,
  LOCAL_BACKUP_KEYS,
  parseWorkspaceBackup,
  workspaceStorageBytes,
} from "@/core/useWorkspace";
import { useFeatureDraft } from "@/core/useFeatureDraft";
import { useLanguage } from "@/core/LanguageProvider";
import { LANGUAGES, isLanguage, detectLanguage } from "@/core/languages";
import { useJobs } from "@/core/JobsProvider";
import { VAULT_FILE_CAP, vaultSlots, FREE_FEATURE_IDS } from "@/app/config";
import type { FeatureProps, Resource } from "@/core/types/workspace";

const SUBJECT_TONES: Record<string, string> = {
  "Natural Science": "sage",
  "Physical Science": "peach",
  "Social Science": "sun",
  English: "lilac",
  Malayalam: "sky",
  Mathematics: "sky",
};
const blank: Omit<Resource, "id" | "updatedAt"> = {
  title: "",
  content: "",
  subject: "Natural Science",
  standard: "Class 8",
  language: "en",
};

export default function ResourceVault(props: FeatureProps) {
  const { workspace, onNavigate } = props;
  const { language: appLanguage, t } = useLanguage();
  const { runJob } = useJobs();
  const slots = vaultSlots(workspace.resources);
  const [pending, setPending] = useState<Resource[]>([]);
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("All subjects");
  const [language, setLanguage] = useState("all");
  const [sort, setSort] = useState("recent");
  const [filters, setFilters] = useState(false);
  const [standard, setStandard] = useState("All classes");
  const [tab, setTab] = useState<"resources" | "manage">("resources");
  const [form, setForm] = useFeatureDraft<Resource | null>(workspace, "vault-editor", null);
  const [editor, setEditor] = useState(false);
  const [view, setView] = useState<Resource | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [full, setFull] = useState(false);
  const fileResources = workspace.resources.filter((item) => !item.sample && !item.externalUrl);
  const subjectOptions = [...new Set([...SUBJECTS, ...workspace.resources.map((item) => item.subject)])].filter(Boolean);
  const [bytes, setBytes] = useState(0);
  const uploadRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const enabled = FEATURES_CONFIG.filter(
    (feature) =>
      workspace.enabledFeatureIds.includes(feature.id) && !FREE_FEATURE_IDS.has(feature.id),
  );

  useEffect(() => {
    if (workspace.ready) setBytes(workspaceStorageBytes());
  }, [
    workspace.ready,
    workspace.resources,
    workspace.outputs,
    workspace.patterns,
    workspace.drafts,
  ]);

  const resources = workspace.resources
    .filter(
      (resource) =>
        (subject === "All subjects" || resource.subject === subject) &&
        (standard === "All classes" || resource.standard === standard) &&
        (language === "all" || resource.language === language) &&
        `${resource.title} ${resource.subject} ${resource.content}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "title" ? a.title.localeCompare(b.title) : b.updatedAt.localeCompare(a.updatedAt),
    );

  function add() {
    setError("");
    if (slots >= VAULT_FILE_CAP) {
      setFull(true);
      return;
    }
    setPending([]);
    setForm({
      ...blank,
      language: appLanguage,
      id: crypto.randomUUID(),
      updatedAt: new Date().toISOString(),
    });
    setEditor(true);
  }

  function scanned(text: string) {
    if (slots >= VAULT_FILE_CAP) { setFull(true); return; }
    setPending([]);
    setForm((current) => current && editor ? { ...current, content: text } : { ...blank, title: "Scanned page", content: text, language: detectLanguage(text, appLanguage), id: crypto.randomUUID(), updatedAt: new Date().toISOString() });
    setEditor(true);
  }
  async function upload(files: File[]) {
    if (!files.length) return;
    if (slots + files.length > VAULT_FILE_CAP) {
      setError(
        `Only ${Math.max(0, VAULT_FILE_CAP - slots)} file slots are available. No files were added.`,
      );
      setFull(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const previews = await Promise.all(
        files.map((file) =>
          runJob(`Extract: ${file.name}`, async (signal) => {
            const content = await extractTextFromFile(
              file,
              ({ message }) => setProgress(message),
              appLanguage,
              signal,
            );
            if (signal.aborted) throw new Error("Upload cancelled");
            return {
              ...blank,
              title: file.name.replace(/\.(txt|md|pdf|png|jpe?g)$/i, ""),
              content,
              language: detectLanguage(content, appLanguage),
              id: crypto.randomUUID(),
              updatedAt: new Date().toISOString(),
            };
          }),
        ),
      );
      setForm(previews[0] ?? null);
      setPending(previews.slice(1));
      setEditor(true);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Files could not be read. No new files were saved.",
      );
    } finally {
      setBusy(false);
      setProgress("");
    }
  }
  function saveForm() {
    if (!form) return;
    if (form.externalUrl && !/^https:\/\/[^\s/]+/.test(form.externalUrl)) {
      setError("Enter a complete secure https:// link.");
      return;
    }
    if (
      !workspace.saveResource({
        ...form,
        title: form.title.trim(),
        content: form.externalUrl
          ? `External resource: ${form.externalUrl}\n${form.content}`
          : form.content,
        updatedAt: new Date().toISOString(),
      })
    )
      return;
    if (pending.length) {
      setForm(pending[0] ?? null);
      setPending((items) => items.slice(1));
    } else {
      setEditor(false);
      setForm(null);
      workspace.clearDraft("vault-editor");
    }
  }

  function remove(resource: Resource) {
    if (!window.confirm(`Delete “${resource.title}”? You can undo immediately afterwards.`)) return;
    workspace.deleteResource(resource.id);
    if (view?.id === resource.id) setView(null);
    if (props.source?.id === resource.id) onNavigate("resource-vault");
    toast("Resource deleted", {
      action: { label: "Undo", onClick: () => workspace.saveResource(resource) },
    });
  }

  function exportBackup() {
    const backup = {
      resources: workspace.resources,
      outputs: workspace.outputs,
      patterns: workspace.patterns,
      drafts: workspace.drafts,
      enabledFeatureIds: workspace.enabledFeatureIds,
      localData: Object.fromEntries(
        LOCAL_BACKUP_KEYS.flatMap((key) => {
          const value = localStorage.getItem(key);
          return value === null ? [] : [[key, value]];
        }),
      ),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `bed-desk-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  async function importBackup(file: File | undefined) {
    if (!file) return;
    try {
      const raw = await file.text();
      const restored = parseWorkspaceBackup(raw, DEFAULT_FEATURE_IDS);
      const metadata = JSON.parse(raw) as { localData?: Record<string, unknown> };
      if (metadata.localData && typeof metadata.localData === "object") {
        for (const key of LOCAL_BACKUP_KEYS) {
          const value = metadata.localData[key];
          if (typeof value === "string" && value.length < 1_000_000)
            localStorage.setItem(key, value);
        }
      }
      workspace.restoreWorkspace(restored);
      toast.success("Backup restored on this device. Use Sync to cloud to keep a cloud copy.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This backup could not be restored.");
    }
  }

  function clearSamples() {
    const samples = workspace.resources.filter((resource) => resource.sample);
    if (!samples.length) return;
    workspace.clearSamples();
    if (view?.sample) setView(null);
    toast("Sample data cleared", {
      action: { label: "Undo", onClick: () => samples.forEach(workspace.saveResource) },
    });
  }

  return (
    <>
      <section>
        <h1 className="page-title">{t("Resource vault")}</h1>
      </section>

      <section className="mt-5">
        <div className="mb-5 grid grid-cols-1 items-center gap-3 border-b pb-4 no-print sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <p className="font-medium">{slots}/10 file slots used</p>
            {slots === 9 && (
              <p role="status" className="mt-1 text-sm text-sun-foreground">
                {t("Only 1 slot left")}
              </p>
            )}
            {slots >= 10 && (
              <p role="status" className="mt-1 text-sm text-sun-foreground">
                Vault full · remove a file or add cloud storage
              </p>
            )}
          </div>
          <div className="flex min-w-0 flex-wrap justify-start gap-2 sm:justify-end">
            {slots >= 9 && (
              <Button variant="outline" onClick={() => setTab("manage")}>
                {t("Manage Resources")}
              </Button>
            )}
          </div>
        </div>
        <p className="mb-4 text-xs text-muted-foreground no-print">
          Sample notes do not use file slots. Need more room? Remove files or add cloud storage.
        </p>
        {form && !editor && (
          <Button variant="outline" className="mb-4" onClick={() => setEditor(true)}>
            Resume unsaved resource
          </Button>
        )}
        {slots >= 10 && (
          <Button
            variant="outline"
            className="mb-4"
            onClick={() => setFull(true)}
          >
            Make room for more files
          </Button>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid w-full grid-cols-2 gap-1 border-b no-print sm:flex sm:w-auto sm:gap-6">
            <Button
              variant="ghost"
              className={`tab-button min-w-0 px-1 text-[11px] sm:px-3 sm:text-sm ${tab === "resources" ? "selected" : ""}`}
              onClick={() => setTab("resources")}
            >
              <FolderOpen className="size-4" />
              {t("Resource vault")}
              <span className="pill bg-muted text-muted-foreground">
                {workspace.resources.length}
              </span>
            </Button>
            <Button
              variant="ghost"
              className={`tab-button min-w-0 px-1 text-[11px] sm:px-3 sm:text-sm ${tab === "manage" ? "selected" : ""}`}
              onClick={() => setTab("manage")}
            >
              <SlidersHorizontal className="size-4" />
              {t("Manage Resources")}
            </Button>
          </div>
          <div className="flex min-w-0 flex-wrap gap-2 no-print">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => uploadRef.current?.click()}
              disabled={!workspace.ready || busy}
            >
              <Upload className="size-3" />
              {busy ? "Extracting…" : "Upload notes (PDF or text)"}
            </Button>
            <PageScanner language={appLanguage} onExtract={scanned} />
            <Button size="sm" onClick={add} disabled={!workspace.ready}>
              <Plus />
              {t("Add resource")}
            </Button>
          </div>
          <input
            type="file"
            multiple
            accept={ACCEPTED_FILE_EXTENSIONS}
            ref={uploadRef}
            className="hidden"
            aria-label="Upload notes file"
            onChange={(event) => {
              void upload(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
        </div>

        <div className="my-5 flex flex-wrap items-center gap-3 no-print">
          <div className="search-box">
            <Search />
            <input
              className="field"
              aria-label="Search resources"
              placeholder="Search title, subject or note text…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="field w-auto max-w-full"
            aria-label="Filter by subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          >
            <option>All subjects</option>
            {subjectOptions.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            className="field w-auto max-w-full"
            aria-label="Filter by language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option value="all">All languages</option>
            {LANGUAGES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <Button variant="outline" onClick={() => setFilters(!filters)}>
            <SlidersHorizontal />
            More filters
          </Button>
          <select
            className="field ml-auto w-auto"
            aria-label="Sort resources"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="recent">Recently added</option>
            <option value="title">Title A–Z</option>
          </select>
        </div>
        {filters && (
          <div className="mb-5 flex flex-wrap items-end gap-3 rounded-md border bg-muted p-3 no-print">
            <label className="field-label">
              {t("Standard")}
              <select
                className="field w-auto"
                value={standard}
                onChange={(e) => setStandard(e.target.value)}
              >
                <option>All classes</option>
                {STANDARDS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setLanguage("all");
                setStandard("All classes");
                setSubject("All subjects");
              }}
            >
              <X />
              Reset filters
            </Button>
          </div>
        )}
        {busy && (
          <p className="mb-4 rounded-md bg-sage p-3 text-sm text-sage-foreground">
            {progress || "Preparing regional text extraction…"}
          </p>
        )}
        {error && (
          <p role="alert" className="my-3 text-sm text-destructive">
            {error}
          </p>
        )}

        {tab === "manage" ? (
          <div className="space-y-6 no-print">
            <div className="storage-panel">
              <div className="flex items-center gap-3">
                <HardDrive className="size-5 text-primary" />
                <div>
                  <h3 className="text-sm font-medium">On-device storage</h3>
                  <p className="text-xs text-muted-foreground">
                    {(bytes / 1024).toFixed(0)} KB used · safe limit 4.5 MB
                  </p>
                </div>
              </div>
              <progress
                aria-label="Local storage usage"
                className="storage-meter"
                max={MAX_STORAGE_BYTES}
                value={bytes}
              />
              {bytes / MAX_STORAGE_BYTES > 0.8 && (
                <p className="mt-2 text-xs text-sun-foreground">
                  Storage is nearly full. Export a backup and remove unused work.
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={exportBackup}>
                <Download />
                Export JSON
              </Button>
              <Button variant="outline" onClick={() => importRef.current?.click()}>
                <Upload />
                Import JSON
              </Button>
              <input
                ref={importRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                aria-label="Import workspace backup"
                onChange={(event) => {
                  void importBackup(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <Button
                variant="ghost"
                className="text-destructive"
                disabled={!workspace.resources.some((resource) => resource.sample)}
                onClick={clearSamples}
              >
                <Trash2 />
                Clear Sample Data
              </Button>
            </div>
            <div className="manage-list">
              {resources.map((resource) => (
                <div key={resource.id} className="manage-row">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{resource.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {resource.subject} · {resource.standard} ·{" "}
                      {LANGUAGES.find((item) => item.id === resource.language)?.label ?? "English"}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setForm(resource);
                      setEditor(true);
                    }}
                  >
                    <Pencil />
                    {t("Edit")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    onClick={() => remove(resource)}
                  >
                    <Trash2 />
                    {t("Delete")}
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="mb-4 flex justify-between text-xs text-muted-foreground">
              <span>
                {resources.length} resources{query ? " found" : ""}
              </span>
              <span className="flex items-center gap-1.5">
                <Languages className="size-3" />6 languages
              </span>
            </div>
            <div className="resource-grid">
              {resources.map((resource) => {
                const tone = SUBJECT_TONES[resource.subject] ?? "sage";
                return (
                  <article key={resource.id} className="resource-card">
                    <div className={`resource-preview tone-${tone}`}>
                      <div className="mb-3 flex items-center justify-between">
                        <span className="flex items-center gap-2 text-[10px] font-semibold tracking-widest">
                          <BookOpen className="size-3.5" />
                          {resource.sample ? "SCERT · CHAPTER NOTES" : "YOUR NOTES"}
                        </span>
                        <FileText className="size-5 opacity-40" />
                      </div>
                      <div
                        className="line-clamp-3 font-serif text-[11px] leading-relaxed opacity-65"
                        lang={resource.language}
                      >
                        {resource.content}
                      </div>
                    </div>
                    <div className="flex flex-1 flex-col p-5 pt-4">
                      <div className="mb-3 flex flex-wrap gap-2">
                        <span className={`pill tone-${tone}`}>{resource.subject}</span>
                        <span className="pill bg-muted text-muted-foreground">
                          {resource.standard}
                        </span>
                      </div>
                      <h3 className="resource-title">
                        <Button
                          variant="link"
                          className="h-auto w-full justify-start whitespace-normal p-0 text-left font-serif text-[19px] font-medium leading-snug text-foreground"
                          onClick={() => setView(resource)}
                        >
                          {resource.title}
                        </Button>
                      </h3>
                      <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>
                          {LANGUAGES.find((item) => item.id === resource.language)?.label ??
                            "English"}{" "}
                          · {resource.content.split(/\s+/).filter(Boolean).length} words
                        </span>
                        {resource.sample && (
                          <span className="flex items-center gap-1">
                            <Check className="size-3" />
                            Sample
                          </span>
                        )}
                      </div>
                      <div className="mt-5 flex items-center justify-between gap-1 border-t pt-3">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 p-0 text-primary"
                          onClick={() => setView(resource)}
                        >
                          View resource
                          <ArrowRight className="size-3" />
                        </Button>
                        <div className="flex flex-wrap items-center gap-1">
                          {enabled.map((feature) => (
                            <Button
                              key={feature.id}
                              variant="ghost"
                              size="icon"
                              className="size-7 text-muted-foreground"
                              title={feature.resourceAction}
                              aria-label={`${feature.resourceAction}: ${resource.title}`}
                              onClick={() => onNavigate(feature.id, resource)}
                            >
                              <feature.icon className="size-3.5" />
                            </Button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            {!resources.length && (
              <div className="empty-state">
                <FolderOpen className="mx-auto mb-4 size-9 opacity-40" />
                <h3 className="font-serif text-xl text-foreground">No matching resources</h3>
                <p className="mt-2">Add a note or change your filters.</p>
              </div>
            )}
          </>
        )}
      </section>

      <Dialog open={full} onOpenChange={setFull}>
        <DialogContent className="flex max-h-[90dvh] w-[calc(100vw-1.5rem)] flex-col sm:w-[min(92vw,640px)] no-print">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">Your vault is full</DialogTitle>
            <DialogDescription>
              {slots}/{VAULT_FILE_CAP} file slots used. Remove files you no longer need, then upload again, or add cloud storage for more room.
            </DialogDescription>
          </DialogHeader>
          <ul className="min-h-0 flex-1 divide-y overflow-auto rounded-md border">
            {fileResources.map((resource) => (
              <li key={resource.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{resource.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {resource.subject} · {resource.standard}
                  </span>
                </span>
                <Button variant="outline" size="sm" onClick={() => remove(resource)}>
                  <Trash2 />
                  Remove
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setFull(false);
                props.access.addToCart("storage");
                onNavigate("subscription-cart");
              }}
            >
              Add cloud storage · ₹49/mo
            </Button>
            <Button onClick={() => setFull(false)}>Done</Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={editor} onOpenChange={setEditor}>
        <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-2xl no-print">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">
              {form && workspace.resources.some((resource) => resource.id === form.id)
                ? "Edit resource"
                : "Add a resource"}
            </DialogTitle>
            <DialogDescription>
              Review extracted text before saving. Only text and note details are stored.
            </DialogDescription>
          </DialogHeader>
          {pending.length > 0 && (
            <p className="my-3 text-sm text-primary">
              Review this file · {pending.length} more to review
            </p>
          )}
          {form && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                saveForm();
              }}
              className="space-y-4"
            >
              <label className="field-label">
                {t("Title")}
                <input
                  className="field"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Give your notes a title"
                />
              </label>
              <div className="grid grid-cols-2 gap-4">
                <label className="field-label">
                  {t("Subject")}
                  <input
                    className="field"
                    list="vault-subjects"
                    value={form.subject}
                    placeholder="Type any subject"
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  />
                  <datalist id="vault-subjects">
                    {subjectOptions.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </label>
                <label className="field-label">
                  {t("Standard")}
                  <select
                    className="field"
                    value={form.standard}
                    onChange={(e) => setForm({ ...form, standard: e.target.value })}
                  >
                    {STANDARDS.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="field-label">
                {t("Language")}
                <select
                  className="field"
                  value={form.language}
                  onChange={(e) => {
                    if (isLanguage(e.target.value)) setForm({ ...form, language: e.target.value });
                  }}
                >
                  {LANGUAGES.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              {form.externalUrl !== undefined && (
                <label className="field-label">
                  {t("External Database / Drive Link")}
                  <input
                    className="field"
                    type="url"
                    required
                    value={form.externalUrl}
                    onChange={(event) => setForm({ ...form, externalUrl: event.target.value })}
                  />
                  <span className="text-xs text-muted-foreground">
                    0 file slots used · link contents are not downloaded
                  </span>
                </label>
              )}
              <label className="field-label">
                Editable extracted text / notes
                <textarea
                  className="field min-h-64"
                  required={!form.externalUrl}
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  placeholder="Paste, write, or upload notes. Fix any OCR or PDF errors here."
                />
              </label>
              <div className="flex flex-wrap justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => uploadRef.current?.click()}
                >
                  <Upload />
                  {busy ? "Extracting…" : "Upload PDF / text"}
                </Button>
                <PageScanner language={form.language} onExtract={scanned} />
                <Button
                  type="submit"
                  disabled={!form.title.trim() || (!form.content.trim() && !form.externalUrl)}
                >
                  <Check />
                  {t("Save resource")}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!view}
        onOpenChange={(open) => {
          if (!open) setView(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-3xl no-print">
          <DialogHeader>
            <DialogTitle className="pr-5 font-serif text-2xl leading-relaxed">
              {view?.title}
            </DialogTitle>
            <DialogDescription>
              {view
                ? `${view.subject} · ${view.standard} · ${LANGUAGES.find((item) => item.id === view.language)?.label ?? "English"}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {view && (
            <>
              <OutputActions
                text={view.content}
                title={view.title}
                onDictate={
                  workspace.enabledFeatureIds.includes("wpm-dictation")
                    ? () => onNavigate("wpm-dictation", view)
                    : undefined
                }
              />
              <pre className="document-text my-4" lang={view.language}>
                {view.content}
              </pre>
              {view.externalUrl && (
                <Button variant="outline" asChild>
                  <a href={view.externalUrl} target="_blank" rel="noopener noreferrer"
 onClick={openExternal}>
                    Open external resource ↗
                  </a>
                </Button>
              )}
              <div className="flex flex-wrap gap-2 border-t pt-4">
                {enabled.map((feature) => (
                  <Button
                    key={feature.id}
                    variant="outline"
                    size="sm"
                    onClick={() => onNavigate(feature.id, view)}
                  >
                    <feature.icon />
                    {t(feature.resourceAction)}
                  </Button>
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setForm(view);
                    setView(null);
                    setEditor(true);
                  }}
                >
                  <Pencil />
                  {t("Edit")}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => remove(view)}
                >
                  <Trash2 />
                  {t("Delete")}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
