import { createFileRoute } from "@tanstack/react-router";

import { handleSpeech } from "@/lib/server/speech.server";

export const Route = createFileRoute("/api/tts")({
  server: { handlers: { POST: ({ request }) => handleSpeech(request) } },
});
