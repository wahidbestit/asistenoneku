import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";

import { ChatExperience } from "@/components/chat/ChatExperience";
import { settingsQuery, threadMessagesQuery, threadsQuery } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/chat/$threadId")({
  head: () => ({
    meta: [
      { title: "Obrolan — Asisten One" },
      { name: "description", content: "Ngobrol dengan asisten AI berwajah yang bisa bicara dan mendengar." },
      { property: "og:title", content: "Obrolan — Asisten One" },
      { property: "og:description", content: "Ngobrol dengan asisten AI berwajah yang bisa bicara dan mendengar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context, params }) => {
    const [thread] = await Promise.all([
      context.queryClient.ensureQueryData(threadMessagesQuery(params.threadId)),
      context.queryClient.ensureQueryData(settingsQuery),
      context.queryClient.ensureQueryData(threadsQuery),
    ]);
    if (!thread.exists) throw redirect({ to: "/chat", replace: true });
  },
  pendingComponent: () => (
    <div className="grid h-dvh place-items-center bg-background bg-dots">
      <div className="size-12 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
    </div>
  ),
  component: ThreadPage,
});

function ThreadPage() {
  const { threadId } = Route.useParams();
  const { data } = useSuspenseQuery(threadMessagesQuery(threadId));
  return <ChatExperience key={threadId} threadId={threadId} initialMessages={data.messages} />;
}
