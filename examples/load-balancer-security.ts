// Turns on a load balancer's web application firewall in detect mode, rate
// limits the login page, and trusts Cloudflare's ranges for visitor addresses.
//
//   PANTECH_API_KEY=PAN_… node examples/load-balancer-security.ts lb_…
//
// Why detect first: the WAF logs what it would block without blocking it, so
// you can find false positives in the WAF events and exclude them before you
// switch to block mode. Reading WAF events needs a write key and the
// load_balancers:ReadWafEvents permission, because they hold visitor
// addresses and URLs.
import { isPantechError, Pantech } from "@pantechdynamic/sdk";

const [loadBalancerId] = process.argv.slice(2);
if (!loadBalancerId) {
  console.error("Usage: node examples/load-balancer-security.ts <load-balancer-id>");
  process.exit(2);
}

const client = new Pantech();

try {
  const cloudflare = await client.ipPresets.get("cloudflare");
  console.log(`Cloudflare preset: ${cloudflare.cidrs.length} ranges, updated ${cloudflare.updated_at}`);

  // The whole configuration: anything left out is switched off.
  const op = await client.loadBalancers.setSecurity(loadBalancerId, {
    waf: { mode: "detect", paranoia: 1 },
    rate_limits: [{ path_prefix: "/login", requests: 10, window_seconds: 60, key: "ip", action: "429" }],
    trusted_proxies: { preset: "cloudflare" },
  });
  if (op.operation_id) await client.operations.wait(op);
  console.log("Security settings applied.");

  for await (const event of client.loadBalancers.listAllWafEvents(loadBalancerId, { limit: 100 })) {
    console.log(`${event.rule_id} ${event.uri}: ${event.message}`);
  }
} catch (err) {
  if (!isPantechError(err)) throw err;
  console.error(`${err.status ?? ""} ${err.code ?? ""}: ${err.detail ?? err.message}`);
  process.exitCode = 1;
}
