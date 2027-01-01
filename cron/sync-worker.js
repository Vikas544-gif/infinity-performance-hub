/* Infinity Hub: cron warmer. Pages Functions cannot have a Cron Trigger, so this tiny Worker
   wakes the data worker's warm routine every 10 minutes. It carries no data logic. */
export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(ping(env, event && event.cron));
  },
  async fetch(request, env) {
    return new Response(await ping(env, ""), { status: 200, headers: { "content-type": "text/plain" } });
  },
};

async function ping(env, cron) {
  /* Two triggers on this Worker:
     "* * * * *"      -> only the Prospect payload (it is LIVE by rule; warming it means a page
                         never pays the 4-6 s Google read).
     anything else    -> the full warm routine (report payloads + dashboard mirror). */
  const fn = String(cron || "").trim() === "* * * * *" ? "__warmProspect" : "__warm";
  const base = String(env.DATA_URL || "https://infinity-performance-hub-data.pages.dev");
  try {
    const r = await fetch(base + "/api/rpc", {
      method: "POST",
      headers: { "content-type": "application/json" },
      /* 1 Jan: the shared warm secret is no longer in the repo - it is the worker secret
         WARM_SECRET (same value as this Worker's WARM_SECRET). */
      body: JSON.stringify({ fn: fn, args: [String(env.WARM_SECRET || "")] }),
    });
    const t = await r.text();
    return fn + " " + r.status + " " + t.slice(0, 300);
  } catch (e) {
    return fn + " error " + String((e && e.message) || e);
  }
}
