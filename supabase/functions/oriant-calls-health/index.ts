import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

Deno.serve((req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "GET") {
    return Response.json(
      { ok: false, error: "method_not_allowed" },
      { status: 405, headers: { ...corsHeaders, "Cache-Control": "no-store" } },
    );
  }

  return Response.json(
    {
      ok: true,
      service: "oriant-calls",
      component: "supabase-edge",
      version: "1",
      timestamp: new Date().toISOString(),
    },
    { headers: { ...corsHeaders, "Cache-Control": "no-store" } },
  );
});
