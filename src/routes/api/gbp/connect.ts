import { createFileRoute } from "@tanstack/react-router";

async function startOAuth({ request }: { request: Request }) {
  try {
    const { handleOAuthStart } = await import("@/server/gbp/handlers");
    const { createClinicxGbpHandlerDeps } = await import("@/server/gbp/clinicx-adapter");
    const deps = await createClinicxGbpHandlerDeps({ allowSsoHeader: true });
    return await handleOAuthStart(request, deps);
  } catch (err) {
    const message = (err as Error)?.message || "Google OAuth start failed";
    console.error("[GBP OAuth Start Error]", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
}

export const Route = createFileRoute("/api/gbp/connect")({
  server: {
    handlers: {
      GET: startOAuth,
      POST: startOAuth,
    },
  },
});
