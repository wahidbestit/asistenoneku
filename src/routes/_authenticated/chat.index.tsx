import { createFileRoute, redirect } from "@tanstack/react-router";

import { createThread, threadsQuery } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/chat/")({
  head: () => ({
    meta: [
      { title: "Ngobrol — Asisten One" },
      { name: "description", content: "Mulai obrolan dengan asisten AI pribadimu." },
      { property: "og:title", content: "Ngobrol — Asisten One" },
      { property: "og:description", content: "Mulai obrolan dengan asisten AI pribadimu." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    const threads = await context.queryClient.fetchQuery({ ...threadsQuery, staleTime: 0 });
    const threadId = threads[0]?.id ?? (await createThread());
    if (!threads[0]) await context.queryClient.invalidateQueries({ queryKey: threadsQuery.queryKey });
    throw redirect({ to: "/chat/$threadId", params: { threadId }, replace: true });
  },
});
