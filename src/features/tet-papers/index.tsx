import { useState } from "react";
import { ArrowLeft, Download, FileText, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/core/LanguageProvider";
import type { FeatureProps } from "@/core/types/workspace";
import { PaperViewer } from "./PaperViewer";

const PAPERS = [
  { id: "1", title: "TET Category I", classes: "Classes I–V" },
  { id: "2", title: "TET Category II", classes: "Classes VI–VIII" },
  { id: "3", title: "TET Category III", classes: "Classes VIII–X" },
  { id: "4", title: "TET Category IV", classes: "Language & specialist teachers" },
];

export default function TetPapers(props: FeatureProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState<string | null>(null);
  const paper = PAPERS.find((item) => item.id === open);

  if (paper)
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" onClick={() => setOpen(null)}>
            <ArrowLeft />
            All papers
          </Button>
          <Button variant="outline" asChild>
            <a href={`/api/tet-paper/${paper.id}`} download={`${paper.title}.pdf`}>
              <Download />
              Download PDF
            </a>
          </Button>
        </div>
        <h1 className="page-title mt-5">{paper.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{paper.classes} · Official model paper</p>
        <div className="mt-6">
          <PaperViewer url={`/api/tet-paper/${paper.id}`} />
        </div>
      </>
    );

  return (
    <>
      <div className="eyebrow">TEACHER ELIGIBILITY · ALWAYS FREE</div>
      <h1 className="page-title mt-2">{t("TET Question Papers")}</h1>
      <p className="mt-3 text-sm text-muted-foreground">Official TET model papers · open them right here</p>
      <div className="mt-7 grid gap-4 sm:grid-cols-2">
        {PAPERS.map((item) => (
          <article key={item.id} className="rounded-lg border bg-card p-5">
            <FileText className="size-7 text-primary" />
            <h2 className="mt-4 font-serif text-xl">{item.title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{item.classes}</p>
            <Button className="mt-5 w-full" onClick={() => setOpen(item.id)}>
              <FileText />
              Open paper
            </Button>
          </article>
        ))}
      </div>
      <div className="mt-7 flex flex-wrap gap-3">
        <Button variant="outline" onClick={() => props.onNavigate("resource-vault")}>
          <Upload />
          Add your paper to the vault
        </Button>
      </div>
    </>
  );
}
