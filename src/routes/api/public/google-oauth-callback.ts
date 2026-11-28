import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/google-oauth-callback")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        try {
          const { handleOAuthCallback } = await import("@/server/gbp/handlers");
          const { createClinicxGbpHandlerDeps } = await import("@/server/gbp/clinicx-adapter");
          const deps = await createClinicxGbpHandlerDeps({ allowSsoHeader: false });
          return await handleOAuthCallback(request, deps);
        } catch (err) {
          console.error("[GBP OAuth Callback Error]", (err as Error)?.message || err);
          return new Response(null, {
            status: 302,
            headers: {
              Location: "/dashboard/reviews?gbp=error&code=CONFIG",
              "Cache-Control": "no-store",
            },
          });
        }
      },
    },
  },
});
