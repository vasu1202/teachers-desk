import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { isLanguage, localize } from "./languages";
import type { Language } from "./types/workspace";
const Context = createContext({
  language: "en" as Language,
  setLanguage: (_value: Language) => {},
  t: (text: string) => text,
});
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("en");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const value = localStorage.getItem("bed_desk_language");
      const parsed = value?.replace(/^"|"$/g, "");
      if (isLanguage(parsed)) setLanguage(parsed);
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    if (ready) {
      try {
        localStorage.setItem("bed_desk_language", language);
      } catch {}
    }
  }, [language, ready]);
  return (
    <Context.Provider value={{ language, setLanguage, t: (text) => localize(language, text) }}>
      {children}
    </Context.Provider>
  );
}
export function useLanguage() {
  return useContext(Context);
}
