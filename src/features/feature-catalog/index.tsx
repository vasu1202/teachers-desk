import { Switch } from "@/components/ui/switch";
import { FEATURES_CONFIG } from "@/app/featureRegistry";
import type { FeatureProps } from "@/core/types/workspace";
import { useLanguage } from "@/core/LanguageProvider";

export default function FeatureCatalog({ workspace }: FeatureProps) {
  const { t } = useLanguage();
  return (
    <div className="space-y-2">
      {FEATURES_CONFIG.map((feature) => (
        <div key={feature.id} className="flex items-center gap-4 border-b py-5 last:border-0">
          <div className={`tool-icon shrink-0 tone-${feature.tone}`}>
            <feature.icon className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <label htmlFor={`toggle-${feature.id}`} className="font-medium">
              {t(feature.shortTitle)}
            </label>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {feature.description}
            </p>
          </div>
          <Switch
            id={`toggle-${feature.id}`}
            checked={workspace.enabledFeatureIds.includes(feature.id)}
            onCheckedChange={() => workspace.toggleFeature(feature.id)}
          />
        </div>
      ))}
      <p className="pt-3 text-xs text-muted-foreground">
        Hidden tools keep their saved work. Re-enable them here at any time.
      </p>
    </div>
  );
}
