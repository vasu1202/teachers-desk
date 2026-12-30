import { Loader } from "lucide-react";

export function Spinner({ className = "" }: { className?: string }) {
  return <Loader aria-hidden="true" className={`spinner ${className}`} />;
}
