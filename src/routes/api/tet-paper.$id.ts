import { createFileRoute } from "@tanstack/react-router";

// Fetches an official TET model paper on the server so the app can show it in place,
// without sending teachers to an outside site. Only these fixed papers can be fetched.
const PAPERS: Record<string, string> = {
  "1": "https://ktet.kerala.gov.in/modelquestion/question1.pdf",
  "2": "https://ktet.kerala.gov.in/modelquestion/question2.pdf",
  "3": "https://ktet.kerala.gov.in/modelquestion/question3.pdf",
  "4": "https://ktet.kerala.gov.in/modelquestion/question4.pdf",
};

export const Route = createFileRoute("/api/tet-paper/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const url = PAPERS[params.id];
        if (!url) return new Response("Paper not found", { status: 404 });
        try {
          const upstream = await fetch(url, { headers: { Accept: "application/pdf" } });
          if (!upstream.ok || !upstream.body) {
            console.error("TET paper fetch failed", params.id, upstream.status);
            return new Response("This paper is unavailable right now.", { status: 502 });
          }
          return new Response(upstream.body, {
            headers: {
              "Content-Type": "application/pdf",
              "Content-Disposition": `inline; filename="tet-model-paper-${params.id}.pdf"`,
              "Cache-Control": "public, max-age=86400",
            },
          });
        } catch (error) {
          console.error("TET paper fetch error", params.id, error);
          return new Response("This paper is unavailable right now.", { status: 502 });
        }
      },
    },
  },
});
