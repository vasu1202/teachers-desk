import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export function ResultDialog({ open, onOpenChange, title, children }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; children: ReactNode }) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent closeLabel="Close editor" className="wide-dialog result-dialog max-h-[92dvh] flex flex-col overflow-hidden">
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>Edit, review, save or download your work.</DialogDescription></DialogHeader>
      <div className="result-dialog-body min-w-0">{children}</div>
    </DialogContent>
  </Dialog>;
}