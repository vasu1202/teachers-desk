import type { ComponentType, LazyExoticComponent } from "react";
import type { LucideIcon } from "lucide-react";

export type Language = "en" | "ml" | "ta" | "te" | "hi" | "kn";
export type WorkStatus = "in_progress" | "completed";

export interface Resource {
  id: string;
  title: string;
  subject: string;
  standard: string;
  language: Language;
  content: string;
  updatedAt: string;
  sample?: boolean;
  storagePath?: string;
  externalUrl?: string;
}

export interface GeneratedOutput {
  id: string;
  title: string;
  featureId: string;
  content: string;
  language: Language;
  status: WorkStatus;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export type NewOutput = Omit<GeneratedOutput, "id" | "createdAt" | "updatedAt" | "completedAt">;

export interface SavedPattern {
  id: string;
  title: string;
  featureId: string;
  language: Language;
  content: string;
  updatedAt: string;
}

export interface FeatureDraft {
  featureId: string;
  payload: unknown;
  updatedAt: string;
}

export interface WorkspaceData {
  resources: Resource[];
  outputs: GeneratedOutput[];
  patterns: SavedPattern[];
  drafts: Record<string, FeatureDraft>;
  enabledFeatureIds: string[];
}

export interface Workspace extends WorkspaceData {
  ready: boolean;
  storageError: string;
  saveResource: (resource: Resource) => boolean;
  deleteResource: (id: string) => void;
  clearSamples: () => void;
  savePattern: (pattern: SavedPattern) => void;
  deletePattern: (id: string) => void;
  saveDraft: (featureId: string, payload: unknown) => void;
  clearDraft: (featureId: string) => void;
  saveOutput: (output: NewOutput) => void;
  updateOutput: (output: GeneratedOutput) => void;
  deleteOutput: (id: string) => void;
  restoreWorkspace: (data: WorkspaceData) => void;
  mergeCloud: (resources: Resource[], outputs: GeneratedOutput[]) => void;
  toggleFeature: (id: string) => void;
}

export interface StudentProfile {
  remainingUses: Record<string, number>;
  planType: "free" | "monthly_pass";
  planExpiresAt: string | null;
  firstLoginAt: string;
  mobile: string | null;
  /** Per-tool subscription end dates, written only by server-side payment confirmation. */
  toolExpiries: Record<string, string>;
  isAdmin: boolean;
}

export interface ConsumeResult {
  ok: boolean;
  message?: string;
}

export interface FeatureAccess {
  profile: StudentProfile | null;
  hasActivePass: boolean;
  remainingUses: (featureId: string) => number;
  consumeUse: (featureId: string) => Promise<ConsumeResult>;
  openUpgrade: () => void;
  addToCart: (featureId: string, options?: { billingCycle: "monthly" }) => void;
  /** Re-reads the account's server-written access after a payment. */
  refresh?: () => Promise<void>;
}

export interface FeatureProps {
  workspace: Workspace;
  access: FeatureAccess;
  source: Resource | GeneratedOutput | null;
  onNavigate: (id: string, source?: Resource | GeneratedOutput) => void;
  onBack: () => void;
}

export interface FeatureDefinition {
  id: string;
  title: string;
  shortTitle: string;
  /** One or two words shown under the tool's bubble. */
  bubble?: string;
  description: string;
  microDialogue: string;
  icon: LucideIcon;
  tone: string;
  defaultEnabled: boolean;
  resourceAction: string;
  component: LazyExoticComponent<ComponentType<FeatureProps>>;
}
