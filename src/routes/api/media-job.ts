import { createFileRoute } from "@tanstack/react-router";

import { authenticateRequest, unauthorized } from "@/lib/server/auth.server";
import { pollVideoJob } from "@/lib/server/media.server";

export const Route = createFileRoute("/api/media-job")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const ctx = await authenticateRequest(request);
        if (!ctx) return unauthorized();
        const id = new URL(request.url).searchParams.get("id") ?? "";
        if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ message: "ID tidak valid." }, { status: 400 });
        try {
          const status = await pollVideoJob(ctx, id);
          if (!status) return Response.json({ message: "Video tidak ditemukan." }, { status: 404 });
          return Response.json(status);
        } catch (error) {
          console.error("media-job poll failed", error);
          return Response.json({ status: "in_progress" });
        }
      },
    },
  },
});
