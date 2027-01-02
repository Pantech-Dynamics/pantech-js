# Pantech Dynamics SDK for TypeScript and JavaScript

[![CI](https://github.com/Pantech-Dynamics/pantech-js/actions/workflows/ci.yml/badge.svg)](https://github.com/Pantech-Dynamics/pantech-js/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@pantechdynamic/sdk.svg)](https://www.npmjs.com/package/@pantechdynamic/sdk)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

The official client for the [Pantech Dynamics public API](https://docs.pantechdynamics.com/api):
instances, VPC networks, firewalls, public IPs, load balancers, volumes, snapshots, object storage,
managed databases, managed Kubernetes, SSH keys, webhooks, billing, usage, and moving from another
cloud.

- Zero runtime dependencies. Uses the global `fetch` and Web Crypto, so it runs on Node.js 18+,
  Bun, Deno and edge runtimes.
- ESM and CommonJS, with types generated from the API's OpenAPI spec.
- Retries, idempotency keys, typed errors, pagination, operation waiting and webhook
  verification built in.

```sh
npm install @pantechdynamic/sdk
```

### Supported runtimes

| Runtime | Versions | How CI checks it |
| --- | --- | --- |
| Node.js | 18, 20, 22 and newer | Type check, lint, build and a smoke test of the built package on 18, 20 and 22; the unit tests on 20 and 22 |
| Bun | 1.x | Smoke test of the built package |
| Deno | 2.x | Smoke test of the built package |

The package itself needs only the global `fetch` (Node.js 18+). Webhook verification also needs Web Crypto,
which Node.js 18 provides behind `--experimental-global-webcrypto`. Node.js 18 has reached its end of life
upstream, so plan to move to 20 or newer; the SDK keeps working on 18 until a major version says otherwise.

## Quickstart

Create an API key in the console under **Organization › API keys**, then:

```ts
import { Pantech } from "@pantechdynamic/sdk";

const client = new Pantech({ apiKey: process.env.PANTECH_API_KEY });

// Order an instance and wait until it is running.
const order = await client.instances.create({
  name: "web-1",
  plan_slug: "starter",
  image_slug: "ubuntu-24-04",
  ssh_key_id: "sshk_…",
});
await client.instanceOrders.wait(order);

const vm = await client.instances.get(order.instance_id);
console.log(vm.public_ipv4);

// Every write returns an operation; wait for it.
await client.operations.wait(await client.instances.stop(vm.id));
```

`apiKey` defaults to `PANTECH_API_KEY`, and `baseURL` to `PANTECH_API_URL`, else
`https://api.pantechdynamics.com/public/v1`. Request and response fields are exactly as the API
sends them (`plan_slug`, `next_cursor`); methods are camelCase.

```ts
new Pantech({
  apiKey: "PAN_…",
  baseURL: "https://api.example.com/public/v1",
  maxRetries: 3, // default
  timeout: 60_000, // per attempt, in ms (default)
  maxResponseBytes: 32 * 1024 * 1024, // largest response read (default 32 MiB)
  fetch: customFetch, // default: globalThis.fetch
});
```

Every method takes per-call options last: `{ signal, timeout, maxRetries, idempotencyKey, headers }`.

The client never follows a redirect: the API does not send any, and following one could carry your
request, and its API key, to another address. A `3xx` answer throws a `PantechError` that says so;
check that `baseURL` is the API's own `https://…/public/v1` address. A response body larger than
`maxResponseBytes` is abandoned as soon as it passes the limit and throws, so a broken or hostile
server cannot exhaust your memory. A custom `fetch` receives `redirect: "manual"` and should honour it.

## Resources

| Family | Examples |
|---|---|
| Account | `me.get()`, `me.revoke()` |
| Catalogue | `regions.list()`, `plans.list({ placement })`, `images.list({ visibility })`, `images.get/create/update/delete` (custom images), `apps.list/get` (one-click apps), `diskOfferings.list({ currency })`, `diskOfferings.quote(slug, { size_gb, currency })`, `databaseEngines.list()`, `kubernetesVersions.list()`, `pricing.estimate({...})`, `pricing.rateCard()`, `ipPresets.get(name)` |
| Instances | `instances.list/listAll/create/get/delete/start/stop/reboot/rebuild/rename/resize/restore/…`, `instances.snapshots.*`, `instances.sshAccess.*`, `instances.dynamicIp.*`, `instances.app.get/revealCredentials/openAdmin/addSubnetRules`, `instances.access(id)`, `instances.sizing(id)`, `instances.activity(id)`, `instanceOrders.wait(order)` |
| Networks | `networks.*`, `networks.subnets.list(networkId)`, `networks.firewallRules.create(subnetId, {...})` |
| Public IPs | `publicIps.*`, `publicIps.portForwardingRules.*` |
| Load balancers | `loadBalancers.*`, `loadBalancers.setSecurity(id, {...})`, `loadBalancers.listWafEvents(id)` / `listAllWafEvents(id)` |
| Pantech Tunnel | `tunnels.list/listAll/create/get/update/delete/summary`, `tunnels.domains.*` (`add`, `update`, `verify`, `remove`), `tunnels.credentials.*` (`create`, `revoke`) |
| Kubernetes | `kubernetes.*`, `kubernetes.nodePools.*`, `kubernetes.addons.toggle(...)`, `kubernetes.getCosts(id, { from, to, group_by })`, `kubernetes.getCostRecommendations(id)`, `kubernetes.getCostInsights(id)` / `setCostInsights(id, { enabled })` |
| Security groups | `securityGroups.*`, `securityGroups.replaceRules(id, {...})` |
| Volumes and snapshots | `volumes.*`, `volumes.snapshots.*`, `snapshots.*` |
| Object storage | `objectStorage.getStatus/getUsage/updateSettings`, `objectStorage.keys.*`, `buckets.*` (`listShared`), `buckets.objects.*` (`createUploadForm`, `restoreVersion`), `buckets.multipart.*` (`list`, `signParts`), `buckets.shares.*`, `buckets.notifications.*`, `buckets.domains.*` |
| Databases | `databases.*` (settings, replicas, blue-green, logs, insights, exports, private endpoints and more), `databases.snapshots.*`, `databaseParameterGroups.*`, `databaseEncryptionKeys.*`, `databaseOrders.wait(order)` |
| SSH keys, webhooks | `sshKeys.*`, `webhooks.*`, `webhooks.deliveries.*` |
| Resource map | `resourceMap.get()` |
| Goals | `goals.list/create/draft/get/update/delete`, `goals.proposals.list/listAll/approve/reject` |
| Billing and usage | `billing.credit.get()`, `billing.credit.purchases.create(...)`, `billing.receipts.getPdf(id)`, `billing.focus.get(month)`, `billing.focus.csv(month)`, `usage.get()` |
| Move from another cloud | `migrate.providers.list()`, `migrate.connections.*` (`enrollAgent`, `revokeAgent`), `migrate.scans.*`, `migrate.migrations.*` (`sendInvites`), `migrate.migrations.proposals.*` (`create`, `wait`, `apply`), `migrate.copyAccess.get/set`, `migrate.bucketImports.*`, `migrate.serverCopies.*`, `migrate.databaseImports.*`, `migrate.kubernetesMoves.*` |
| DNS | `dns.zones.*` (`exportZoneFile`, `importZoneFile`, `verify`, `wait`), `dns.records.*` (`batch`, `wait`) |
| Certificates | `certificates.request/import/get/list/update/verify/reimport/export/revoke/delete`, `certificates.wait(id)` |
| Monitoring and alerts | `alerts.rules.list/get/create/update/delete/test`, `alerts.list/listAll/acknowledge` |
| Audit log | `auditLog.list/listAll`, `auditLog.export/exportAll` (CSV) |
| Teams and access policies | `iam.members.list()`, `iam.actions.list()`, `iam.settings.*`, `iam.teams.*`, `iam.teams.members.*`, `iam.policies.*`, `iam.policies.attachments.*`, `iam.effectiveAccess(userId)`, `iam.simulate({...})` |
| Container registry | `registry.namespace.get/set`, `registry.repositories.*`, `registry.tags.*`, `registry.tokens.*` |
| Domains | `domains.search({ query })`, `domains.register({...})`, `domains.transfer({...})`, `domains.renew(id)`, `domains.orders.wait(result)` |
| Operations | `operations.get(id)`, `operations.wait(id)`, `operations.stream(id)` |

Every operation in the public spec has a method, except agent sessions, which answer only AI apps
connected through Pantech's MCP server, and the email, instance password reset, instance public IPs
and database CA certificate endpoints, which have no method yet (`scripts/not-in-sdk.json`);
`test/coverage.test.ts` fails if one is missing.
For anything else, `client.request({ method, path, query, body })` sends a raw request with the
same auth, retries and errors.

## Pagination

`list()` returns one page (`{ data, next_cursor }`). `listAll()` follows the cursor for you:

```ts
for await (const vm of client.instances.listAll({ observed_state: "running" })) {
  console.log(vm.id, vm.name);
}
for await (const subnet of client.networks.subnets.listAll("net_…")) console.log(subnet.cidr);
```

## Waiting

```ts
const op = await client.operations.wait(accepted, { timeoutMs: 10 * 60_000, onUpdate: (o) => console.log(o.status) });
await client.databaseOrders.wait(order); // paid, provisioned, and its create operation done
for await (const o of client.operations.stream("op_…")) console.log(o.status); // Server-Sent Events
```

A failed operation rejects with `OperationFailedError` (`code`, `detail` from its `failure`), a
failed or unpaid order with `OrderFailedError`, a failed cloud connection or scan with
`CloudFailedError`, a failed DNS zone or record change with `DNSFailedError`, a certificate that
cannot be issued with `CertificateFailedError`, and a wait that runs out with `WaitTimeoutError`.

## Dynamic IP

`client.instances.dynamicIp` manages a rotating public outbound address on a standard instance:
outbound traffic leaves from a dynamic IP that changes on your schedule (`every_12_hours`, `daily`,
`weekly`, or `monthly`), while inbound traffic continues to reach the instance's static address.

```ts
// Enable Dynamic IP at creation time:
const order = await client.instances.create({
  name: "worker-1",
  plan_slug: "starter",
  image_slug: "ubuntu-24-04",
  ssh_key_id: "sshk_…",
  security_group_id: "sg_…",
  address_rotation: { schedule: "weekly", connections: "keep" },
});

// Or manage Dynamic IP on an existing instance:
await client.instances.dynamicIp.set("vm_…", { schedule: "daily", connections: "move", on_demand: true });
const ip = await client.instances.dynamicIp.get("vm_…");
console.log(ip.state, ip.current_address, ip.next_rotation_at);

// Rotate immediately (requires on_demand: true; sent once and never retried after an error):
await client.instances.dynamicIp.rotate("vm_…");

// Turn off Dynamic IP and end its surcharge:
await client.instances.dynamicIp.disable("vm_…");
```

The image decides where an instance can have one: `dynamic_ip_zones` of `client.images.list()` lists the
zones, and `agent_zones` those where it can have the Pantech agent (`agent_enabled` at creation). Some
images take the agent but no dynamic IP.

## SSH and RDP access

`client.instances.access(id)` says who connected to an instance's SSH (22) and RDP (3389) ports
over the last seven days: one row per source address and port, the most frequent first, with a
count, when it was first and last seen, and its country and network once location data is
available. It is recorded from connection metadata on the host: addresses, ports and counts, never
what a connection carried.

```ts
const access = await client.instances.access("vm_…");
if (access.available) {
  for (const src of access.sources) console.log(src.service, src.ip, src.count, src.last_seen);
}
```

## Cost, size and activity

`client.instances.sizing(id)` says what an instance costs a month and so far this billing period
(before VAT), how much of its plan it uses, and whether the plan is the right size. `suggestion` is
a plan that fits better, or `null`; nothing changes until you act on it yourself. `not_enough_data`
means it cannot be judged yet, for example in its first day; `idle` means it has done almost
nothing for a week (no plan is suggested, and nothing is ever stopped for you); `reason` says why.
`partner_recommendation` is true when a partner's recommendation produced or agreed with the
advice; the advice only ever names Pantech plans.

```ts
const sizing = await client.instances.sizing("vm_…");
console.log(sizing.verdict, sizing.reason);
console.log(sizing.monthly_price?.amount_minor, sizing.monthly_price?.currency); // minor units; null without a price
if (sizing.suggestion?.how === "resize") {
  console.log("resize to", sizing.suggestion.plan.name, "for", sizing.suggestion.monthly_difference.amount_minor, "more");
}
```

`client.instances.activity(id)` says what uses it right now: CPU, memory, disk, network and the
busiest programs of the last half hour by name. Names come from inside the instance: show them as
text, never act on them. `examples/right-size.ts` goes through every instance.

```ts
const now = await client.instances.activity("vm_…");
for (const program of now.programs) console.log(program.name, program.cpu_percent, program.memory_mb);
```

## Resource map

`client.resourceMap.get()` returns everything your organization runs on one map: `nodes` (instances,
volumes, networks, subnets, public IPs, load balancers, databases, buckets, Kubernetes clusters and
functions) with what each has cost this calendar month so far (`monthly_cost`, `null` without
`billing:Read`), and `edges` between them. An edge is `configured` (`attached_to`, `in_subnet`,
`in_network`, `ip_of`, `targets`, `database_network`) or `measured`: `traffic` between two of your
instances over the last 24 hours, with `bytes_from_to` and `bytes_to_from`. Kinds that could not be
read in time are named in `partial`; call again for the rest.

```ts
const map = await client.resourceMap.get();
const names = new Map(map.nodes.map((n) => [n.id, n.name]));
for (const e of map.edges.filter((e) => e.kind === "traffic")) {
  console.log(names.get(e.from), "→", names.get(e.to), e.bytes_from_to, "bytes in 24 hours");
}
if (map.partial.length > 0) console.log("not on the map yet:", map.partial.join(", "));
```

## Goals

Say what you want and Pantech proposes the changes: `stop_on_schedule`, `rightsize`, `stop_idle` or
`cleanup_storage`. Each proposal has its monthly effect and a risk, and nothing runs until a person
approves it, unless the goal's `approval_mode` (`ask_every_change`, `allow_low_risk`, `allow_all`)
lets it; a delete always needs a person. Every write except `goals.draft` sends an
`Idempotency-Key`, and its retries reuse it.

```ts
// Draft from a sentence (creates nothing), then create it once it is right.
const draft = await client.goals.draft({ sentence: "Stop my dev VMs at 7pm on weekdays and start them at 7:30" });
const goal = await client.goals.create({
  name: draft.name,
  kind: "stop_on_schedule",
  template: {
    instances: { tag_key: "env", tag_value: "dev" },
    schedule: { stop_at: "19:00", start_at: "07:30", time_zone: "Africa/Lagos", days: ["mon", "tue", "wed", "thu", "fri"] },
  },
});

for await (const p of client.goals.proposals.listAll(goal.id)) {
  if (!p.approvable) continue;
  // monthly_effect is null without billing:Read (or when it cannot be priced): show "hidden", not 0.
  const effect = p.monthly_effect ? `${p.monthly_effect.amount_minor} ${p.monthly_effect.currency}` : "hidden";
  console.log(p.change, p.resource.name, p.current, "→", p.proposed, effect, p.risk);
  const approved = await client.goals.proposals.approve(p.id, { version: p.version });
  if (approved.operation_id) await client.operations.wait(approved.operation_id);
}

await client.goals.update(goal.id, { status: "paused" });
```

`goals.proposals.reject(id)` dismisses one. The members need `goals:Read`, `goals:Create`,
`goals:Update`, `goals:Delete` or `goals:Approve`, and approving also needs the change's own
permission on the resource (`instances:Stop`, `instances:Resize`, `volumes:Delete`…). Goal errors
are in `GOAL_ERROR_CODES` (`GoalErrorCode`): a proposal that cannot be approved is a `409`
`PROPOSAL_STALE` (read the proposals again), `PROPOSAL_EXPIRED`, `PROPOSAL_ALREADY_DECIDED` or
`PROPOSAL_NOT_APPROVABLE`, `GOAL_PAUSED_BY_PANTECH` (Pantech paused the goal; only Pantech support
resumes it, and its proposals can still be rejected) or `CONFLICT` (the proposal changed while its
operation was asked for); `GOAL_LIMIT_REACHED` (20 goals), `GOAL_MODE_CREATOR_ONLY`,
`GOAL_DRAFT_INVALID`, `GOAL_PLANNER_UNAVAILABLE` (drafting only), `GOALS_UNAVAILABLE`,
`IDEMPOTENCY_CONFLICT` and `VALIDATION_FAILED`. An organization may draft 5 goals a minute and 100 a
day: past that `goals.draft` throws a `RateLimitError` (`RATE_LIMITED`) with `retryAfterSeconds`; a
wait of up to a minute is retried for you, a longer one is thrown at once. A delete approved with an
AI app's key also needs its `delete` scope (`403 INSUFFICIENT_SCOPE`). See `examples/goals.ts`.

## FOCUS cost export

`client.billing.focus.get(month)` returns a calendar month's billed charges as
[FinOps FOCUS 1.2](https://focus.finops.org) rows, and `client.billing.focus.csv(month)` the same
month as the CSV file any FOCUS-aware cost tool loads. Amounts are exactly what was billed, in your
billing currency, as decimal strings in the major unit (`"12.50"`).

```ts
const { columns, rows } = await client.billing.focus.get("2026-11");
for (const row of rows) console.log(row.ChargeCategory, row.BilledCost, row.BillingCurrency);
writeFileSync("pantech-focus-2026-11.csv", await client.billing.focus.csv("2026-11"));
```

## Kubernetes cost insights

`client.kubernetes.getCosts(id)` says what a cluster's nodes cost over a window of days and how that
splits between your workloads (`items`, by `namespace` or `workload`), capacity nobody used
(`idle_minor`) and what runs the cluster itself (`shared_minor`), day by day (`daily`), with this
month's `forecast`. Amounts are in minor units, plus VAT, and null when `priced` is false (usage
figures are still given); `forecast` is null before a first complete day. `from` is the first day
and `to` the day after the last (`YYYY-MM-DD`, UTC; the last 30 days by default, at most 92).

```ts
const costs = await client.kubernetes.getCosts("k8s_…", { from: "2026-12-01", to: "2027-01-01", group_by: "workload" });
if (costs.priced) {
  console.log(costs.total_minor, costs.currency, "excl. VAT; idle:", costs.idle_minor);
  for (const item of costs.items) console.log(item.namespace, item.workload, item.cost_minor);
}
console.log(costs.status.state); // collecting, waiting, off, paused, not_running, unreachable…

const advice = await client.kubernetes.getCostRecommendations("k8s_…");
for (const pool of advice.node_pools) console.log(pool.name, pool.verdict, pool.suggested_workers);
```

Figures come from a read-only cost add-on in the cluster, on for every cluster until you turn it
off: `client.kubernetes.getCostInsights(id)` says how collection is going, and
`client.kubernetes.setCostInsights(id, { enabled: false })` removes the add-on (figures already
collected are kept for 90 days). Reading needs `kubernetes:ReadCosts`, the setting
`kubernetes:ManageInsights`. The codes are in `KUBERNETES_COST_ERROR_CODES`
(`KubernetesCostErrorCode`): `INVALID_COST_WINDOW`, `INVALID_COST_GROUP_BY`,
`KUBERNETES_CLUSTER_NOT_FOUND`, `KUBERNETES_COST_WINDOW_TOO_LARGE` (ask for a shorter window) and
`KUBERNETES_COSTS_UNAVAILABLE`.

## Object storage

`client.objectStorage` and `client.buckets` manage S3-compatible buckets, org-wide Block All Public
Access settings, scoped access keys, binary uploads and downloads, browser POST upload forms,
version restore, per-object visibility, multipart uploads (including listing and batch part
signing), cross-organization shares, event notifications, custom domains, and bucket rules (CORS,
lifecycle, tags, encryption, and object lock).

```ts
const status = await client.objectStorage.getStatus();
const key = await client.objectStorage.keys.create({ name: "app", region: "af-abj" });
// key.secret_access_key is shown once and is non-enumerable (console.log / JSON.stringify omit it).

const bucket = await client.buckets.create({ name: "media-assets", region: "af-abj" });

// Upload raw bytes (Uint8Array, ArrayBuffer, Blob, or string) and download as ArrayBuffer:
await client.buckets.objects.upload(bucket.id, { key: "images/hero.png" }, pngBytes, {
  headers: { "Content-Type": "image/png" },
});
const data = await client.buckets.objects.download(bucket.id, { key: "images/hero.png" });

// Publish one object and read its public URL:
const vis = await client.buckets.objects.setVisibility(bucket.id, { key: "images/hero.png", public: true });
console.log(vis.public_url);

// Multipart upload for large objects:
const session = await client.buckets.multipart.start(bucket.id, { key: "backups/db.tar.gz" });
const part1 = await client.buckets.multipart.uploadPart(
  bucket.id,
  { key: "backups/db.tar.gz", upload_id: session.upload_id, part_number: 1 },
  chunk1,
);
await client.buckets.multipart.complete(bucket.id, {
  key: "backups/db.tar.gz",
  upload_id: session.upload_id,
  parts: [{ part_number: 1, etag: part1.etag }],
});
```

## Move from another cloud

`client.migrate` connects another cloud read-only, scans what runs there, and plans the move with a
price comparison and a Terraform export. Nothing is created on Pantech until you apply the
Terraform or start a copy. `migrate.providers.list()` names every cloud it can read and how:
AWS, Google Cloud, Azure and Huawei Cloud are `federated` (Pantech signs short-lived tokens your
cloud trusts, so no keys are shared); DigitalOcean, Hetzner, Linode, Vultr, Contabo and OpenStack
are read by the Pantech Migrate `agent`, which keeps your read-only token on your machine. Any
connection, federated ones included, can have one agent for the copy steps that read from inside
your network: server copies, database imports and Kubernetes moves.

```ts
let conn = await client.migrate.connections.create({ name: "Production AWS" });
console.log(conn.setup.quick_create_url); // create the stack in AWS, then send its RoleArn output
await client.migrate.connections.update(conn.id, { role_arn: "arn:aws:iam::…:role/…" });
conn = await client.migrate.connections.wait(conn.id); // CloudFailedError if the role cannot be assumed

const scan = await client.migrate.scans.wait((await client.migrate.scans.start(conn.id)).id);
const plan = await client.migrate.migrations.create({ scan_id: scan.id, name: "Move to Pantech" });
console.log(plan.estimate?.pantech_monthly_minor, plan.estimate?.source_monthly_minor);
const { files } = await client.migrate.migrations.exportTerraform(plan.id); // main.tf, variables.tf
```

`migrate.migrations.updateItem(id, { key, excluded: true })` leaves an item out, or changes its
plan, size, address range or role, before you export. See `examples/migrate-from-aws.ts`.

A scan also reads each server's CPU, network and disk use from the source cloud's own monitoring
(`inventory.instances[].usage`, null where the source did not report it) and, on AWS, the account's
crypto-mining, backdoor and trojan findings (`security_findings`). A plan's
`estimate.source_list_monthly_minor` prices the planned servers at their provider's public list
price, useful where the source's own bill cannot be read. It is given only where Pantech's estimate
for the same servers is lower; otherwise `source_list_hidden_reason` is `pantech_not_cheaper` (and
`null` when nothing was hidden). The source's own bill follows the same rule: when Pantech's estimate,
priced in the bill's currency, is not lower, `source_monthly_minor` is null and
`source_bill_hidden_reason` is `pantech_not_cheaper`, while `source_known`, `source_currency` and
`source_months` stay.

Pantech reviews every plan's scanned resources automatically. A plan whose `risk_level` is
`review` or `high` has `review_status` `pending` until Pantech has looked at it (`risk_reasons` say
why, in words safe to show); until then every move answers `409 MIGRATION_REVIEW_REQUIRED`, and
`409 MIGRATION_REVIEW_REJECTED` if it was not approved. The plan's creator is emailed the decision.

Pantech's AI planner proposes, item by item, which servers, databases and volumes to move, onto
which Pantech plan, in which wave, and which to leave behind, with a safety summary, risks,
questions to answer and the monthly saving. It reads only sizes, instance types, regions and
prices, and changes nothing until you apply the proposal:

```ts
const started = await client.migrate.migrations.proposals.create(plan.id);
const proposal = await client.migrate.migrations.proposals.wait(plan.id, started.id); // usually under 90 s
if (proposal.status === "proposed") {
  await client.migrate.migrations.proposals.apply(plan.id, proposal.id); // sets plans, excludes the rest
} else if (proposal.status === "held") {
  // The plan needs Pantech's review first.
}
```

A failed proposal rejects `wait` with `MigrationProposalFailedError`. `MIGRATE_PLANNER_UNAVAILABLE`
(503) means the planner is not offered on this deployment: plan by hand with `updateItem`.
`MIGRATE_ERROR_CODES` lists Migrate's problem codes, and `BILLING_ERROR_CODES` the FOCUS export's.

Other clouds connect the same way. For Google Cloud, Azure and Huawei Cloud, run the script in
`conn.setup.template` and send what it prints with `update`; for an agent provider, enroll the
agent where it will run:

```ts
const gcp = await client.migrate.connections.create({ provider: "gcp", name: "Production GCP" });
await client.migrate.connections.update(gcp.id, {
  gcp: { project_number: "…", pool_id: "…", provider_id: "…", service_account_email: "…", project_ids: ["…"] },
});

const hetzner = await client.migrate.connections.create({ provider: "hetzner", name: "Hetzner" });
const { enroll_command } = await client.migrate.connections.enrollAgent(hetzner.id); // shown once
await client.migrate.connections.wait(hetzner.id); // connected once the agent has enrolled
```

`enrollAgent` works on every connection and is sent once and never retried, since each call
issues a new code; `revokeAgent(id)` ends the agent at once. A plan lists the people it found as items of kind
`user`; `migrate.migrations.sendInvites(planId, { keys })` invites them with their roles, and is
safe to repeat.

Then move the data across. Each copy is free; what it creates bills as usual.

```ts
// Buckets: choose them, deploy the copy role, then import.
await client.migrate.copyAccess.set(conn.id, { buckets: ["assets"] }); // returns the copy role template
await client.migrate.copyAccess.set(conn.id, { role_arn: "arn:aws:iam::…:role/…" }); // CopyRoleArn output
const imp = await client.migrate.bucketImports.start({
  connection_id: conn.id,
  source_bucket: "assets",
  destination_bucket_name: "assets",
});
await client.migrate.bucketImports.resync(imp.id); // copies only what changed

// Servers: copy the disks, copy what changed, then cut over to a new instance.
const copy = await client.migrate.serverCopies.start(plan.id, { item_key: "…", subnet_id: "…" });
await client.migrate.serverCopies.sync(copy.id);
await client.migrate.serverCopies.cutOver(copy.id); // stop the application first

// Databases, through the Migrate agent: the source's credentials stay on it.
const dbi = await client.migrate.databaseImports.start(plan.id, {
  item_key: "…",
  destination_database_id: "…",
  source_ref: "prod-db",
  mode: "replicate",
});
await client.migrate.databaseImports.cutOver(dbi.id); // stop writes to the source first

// Kubernetes: preview, apply, then cut over.
const move = await client.migrate.kubernetesMoves.start(plan.id, { item_key: "…", cluster_id: "…" });
await client.migrate.kubernetesMoves.preview(move.id);
await client.migrate.kubernetesMoves.apply(move.id);
await client.migrate.kubernetesMoves.cutOver(move.id, { source_writes_stopped: true });
const manifests = await client.migrate.kubernetesMoves.downloadManifests(move.id); // YAML, for GitOps
```

Each step is asynchronous: follow it with `get` (`bucketImports.get`, `serverCopies.get`,
`databaseImports.get`, `kubernetesMoves.get`) until its `status` says it is ready for the next.
Windows servers are copied with the agent only, once Windows is enabled for your organization.

## Certificates

`client.certificates` issues TLS certificates through a publicly trusted CA and renews them by
itself, or holds certificates you import, for Pantech load balancers and your own servers.

```ts
let cert = await client.certificates.request({ names: ["example.com", "*.example.com"], exportable: true });
for (const v of cert.validations) {
  // Names outside your Pantech DNS zones: add this CNAME once.
  if (v.method === "cname") console.log(v.cname_name, "CNAME", v.cname_target);
}
cert = await client.certificates.wait(cert.id); // CertificateFailedError if it cannot be issued

const exported = await client.certificates.export(cert.id); // needs the delete scope; owners are emailed
await writeKeyFile(exported.private_key_pem); // non-enumerable: console.log and JSON.stringify leave it out
```

`certificates.import({ certificate_pem, private_key_pem })` imports one, `reimport` replaces it
before it expires, `verify` re-checks CNAMEs now, and `revoke` and `delete` retire it. The SDK never
logs request or response bodies, so an imported key is not logged either. See
`examples/certificates.ts`.

An appliance load balancer can end TLS with one: `client.loadBalancers.create({ …, protocol:
"https", certificate_id: cert.id, tls_policy: "modern", redirect_http: true })`; renewals reach it
by themselves. VPC native load balancers pass TLS through as `tcp`, and a certificate in use cannot
be revoked or deleted (`CERTIFICATE_IN_USE`).

## Teams and access policies

`client.iam` controls who in your organization may do what. Policies are statements that allow or
deny actions (`instances:Stop`, `goals:Approve`, `dns:*`, `*:Read`) on resources (`*`, an id, or `name:staging-*`),
optionally only from some addresses or with MFA; attach them to members or teams. The `iam` helper
builds statements and checks the API's limits before the call.

```ts
import { iam } from "@pantechdynamic/sdk";

const team = await client.iam.teams.create({ name: "Platform" });
const policy = await client.iam.policies.create({
  name: "staging-operators",
  statements: [
    iam.allow(["instances:Read", "instances:Start", "instances:Stop"], ["name:staging-*"], { sourceIp: ["102.89.0.0/16"] }),
    iam.deny(["*:Delete"]),
  ],
});
await client.iam.policies.attachments.attach(policy.id, { principal_type: "team", principal_id: team.id });
await client.iam.teams.members.add(team.id, "usr_…");

const sim = await client.iam.simulate({ user_id: "usr_…", action: "instances:Delete", resource: "vm_…" });
console.log(sim.allowed, sim.decision); // false "explicit_deny"
```

`iam.policies.update(id, body, { ifMatch: policy.version })` refuses a lost update.
`iam.actions.list()` is the action catalogue (an action with `named_only`, such as
`audit_logs:Read`, is granted only by naming it exactly: no wildcard grants it), `iam.effectiveAccess(userId)` what applies to a
member, `iam.settings` the organization's `member_baseline`, and `iam.MANAGED_POLICY_IDS`
Pantech's ready-made policies. See `examples/access-policies.ts`.

## Monitoring and alerts

Alert rules watch your organization and tell you when something looks wrong: `vm_burst`,
`delete_burst`, `spend_spike`, `sign_in_new_country`, `failed_sign_ins`, `api_key_new_location`,
`team_change`, `risky_network` and `high_egress`, one rule per type. Alerts go by email, to the
console's inbox and as the `alert.fired` webhook event, and each has a plain-English `summary` and
`suggested_action`. They only tell: nothing is ever blocked or changed. Monitoring and alerts are
part of Pantech Pro: without it the calls throw a `PaymentRequiredError` with code `PRO_REQUIRED`
(turn Pro on in the console's [Billing page](https://console.pantechdynamics.com/billing)). After
Pro lapses, reads keep working for the time Pro covered and changes need Pro again. Reading needs
`alerts:Read`, a change `alerts:Manage`. `alerts.rules.list()` also returns `alert_types`: every
type with its parameters, defaults and ranges.

```ts
const rule = await client.alerts.rules.create({
  type: "spend_spike",
  parameters: { multiplier_percent: 200, daily_budget_minor: 5_000_000 }, // minor units, plus VAT
  channels: { email: true, inbox: true, webhook: true },
});
await client.alerts.rules.test(rule.id); // one test a minute per rule

for await (const alert of client.alerts.listAll()) {
  if (alert.acknowledged_at) continue;
  console.log(alert.severity, alert.summary, alert.suggested_action);
  await client.alerts.acknowledge(alert.id);
}
```

`alerts.rules.update(id, body)` keeps the fields you leave out and merges `parameters` onto the
rule's, but replaces `channels` as a whole: a channel left out is turned off and a missing
`email_recipients` means the owners and admins. To change one channel, read the rule with
`alerts.rules.get(id)` and send its full `channels` with that change:

```ts
const current = await client.alerts.rules.get("alr_…");
await client.alerts.rules.update(current.id, { channels: { ...current.channels, webhook: true } });
```

A second rule of a type is a `409 ALERT_RULE_EXISTS`; a retried create returns the rule the first
attempt made. Changing, deleting and testing a rule and acknowledging an alert are sent once, since
the API does not replay them. A second test within a minute throws a `RateLimitError` with code
`ALERT_TEST_TOO_SOON` and `retryAfterSeconds` at once; it is not waited out. Database alert rules
stay on each database (`databases.listAlerts`). The codes are in `ALERT_ERROR_CODES`
(`AlertErrorCode`), and the field codes of a `422 VALIDATION_FAILED` rule in
`ALERT_RULE_FIELD_ERROR_CODES`.

## Audit log

`client.auditLog` reads the organization's audit log (Pantech Pro, 13 months of history): members'
sign-ins with their address and approximate place, account security changes (passwords,
two-factor, passkeys, recovery codes, email, sessions signed out; `kind: "account_security"` with
an `account_security` object), and every change made through the console and the API, newest
first. Only the time the organization had Pantech Pro (paid or granted months and the grace days
after them) is shown. Filter by `member_id`, `api_key_id`, `action` (exact or a prefix such as
`account_security.`), `resource_type`, `resource_id`, `outcome` (`allowed`, `refused`), `kind`
(`action`, `sign_in`, `account_security`), `from` (inclusive) and `to` (exclusive), as RFC 3339
times. `list` returns one page (`{ data, next_cursor }`); `listAll` follows the cursor for you.

```ts
for await (const row of client.auditLog.listAll({ outcome: "refused", from: "2026-12-01T00:00:00Z" })) {
  console.log(row.occurred_at, row.summary, row.actor.name ?? row.actor.api_key_name, row.ip);
}

// CSV, up to 5,000 rows a request; each page starts with its own header row.
const { csv, next_cursor } = await client.auditLog.export({ kind: "sign_in" });
let first = true;
for await (const page of client.auditLog.exportAll({ kind: "action" })) {
  // Keep the first page's header row only; the rest of each page is its records.
  const headerEnd = page.csv.indexOf("\n");
  const rows = first ? page.csv : headerEnd < 0 ? "" : page.csv.slice(headerEnd + 1);
  appendFileSync("audit.csv", rows);
  first = false;
}
```

The key's member needs `audit_logs:Read` (owners and admins have it; `*:Read` does not grant it),
and the key's own policy must name `audit_logs:Read` too: a key with no policy, even an owner's,
is refused with a `403`, so create a key whose policy allows it. Without Pantech Pro the calls
throw a `PaymentRequiredError` with code `PRO_REQUIRED`; after Pro lapses the log stays readable
for the time Pro covered. The codes are in `AUDIT_LOG_ERROR_CODES`
(`AuditLogErrorCode`): `INVALID_QUERY`, `INVALID_FILTER`, `FILTER_BY_MEMBER` (over 1,000 members:
filter by `member_id` or `kind: "action"`) and `AUDIT_LOG_UNAVAILABLE`.

## Serverless functions

`client.functions` runs your code on each request to its own URL, on a schedule, or when invoked.

```ts
const fn = await client.functions.create({ name: "hello", zone_id: "af-abj-1", auth: "public" });
await client.functions.deploy(fn.id, {
  runtime: "nodejs24",
  environment: [{ name: "TOKEN", value: process.env.TOKEN ?? "", secret: true }],
  source: {
    filename: "index.mjs",
    content: `export async function handler(event) {
  return { status: 200, body: "hello " + (event.query.name ?? "world") };
}`,
  },
});
// Or a zip of a folder, with its dependencies installed at build (package.json,
// requirements.txt, go.mod, Gemfile or composer.json):
// await client.functions.deployZip(fn.id, { runtime: "go1.27" }, await readFile("fn.zip"));

const result = await client.functions.invoke(fn.id, { query: { name: "Ada" } });
// Or hand it work to run later, retried if the handler fails:
const queued = await client.functions.asyncInvocations.create(fn.id, { order_id: 42 });
for await (const call of client.functions.invocations.listAll(fn.id, { outcome: "error" })) {
  console.log(call.request_id, call.status);
}
await client.functions.schedules.create(fn.id, { expression: "0 6 * * *", time_zone: "Africa/Lagos" });
```

Runtimes: `nodejs22`, `nodejs24`, `python3.12`, `python3.13`, `python3.14`, `bun1.3` (TypeScript and
JavaScript), `go1.27`, `ruby3.3` and `php8.4`, plus `go1.25`, which still deploys but is deprecated
(a version on it carries `runtime_notice` saying to move to `go1.27`). The `runtime` field is typed with all ten.

Once `versions.list` shows the version `ready`, `fn.url` answers. See the
[guide](https://docs.pantechdynamics.com/compute/serverless-functions).

## Container registry

`client.registry` manages your private registry at `registry.pantechdynamics.com`: one namespace per
organization, repositories (private by default), their tags, and registry-only tokens for CI and
clusters. Push and pull with `docker`, logged in with an API key or a registry token.

```ts
await client.registry.namespace.set({ name: "acme" }); // once; images are registry.pantechdynamics.com/acme/…
const repo = await client.registry.repositories.create({
  name: "api/server",
  immutable_tags: true,
  retention: { keep_last: 50, keep_pattern: "v*" },
});
for await (const tag of client.registry.tags.listAll(repo.id)) console.log(tag.name, tag.digest);

const token = await client.registry.tokens.create({ name: "github-actions", permission: "push", repositories: ["api/server"] });
await saveToCiSecrets(token.secret); // shown only now (null on a replayed create)
```

The token's `secret` is non-enumerable: `token.secret` reads it, but `console.log(token)` and
`JSON.stringify(token)` leave it out. `docker login registry.pantechdynamics.com -u pantech -p
<secret>` then works for that repository; `registry.tokens.delete(id)` revokes it. See
`examples/container-registry.ts`.

## Custom images and first-boot scripts

A custom image is a copy of one of your servers' main disk that new instances can start from, so
every server of a fleet starts identical and ready, instead of being set up by hand each time. Make
one from a **stopped** instance or from a snapshot of an instance's main disk:

```ts
const op = await client.images.create({ name: "web-golden-2026-12", source: { instance_id: "vm_…" } });
await client.operations.wait(op); // the image's status is then `available`
const image = await client.images.get(op.resource_id!);

const order = await client.instances.create({
  name: "web-2",
  plan_slug: "s-2vcpu-4gb",
  image_id: image.id, // instead of image_slug
  ssh_key_id: "key_…",
  user_data: "#cloud-config\npackages: [nginx]\n", // optional first-boot script
});
await client.instanceOrders.wait(order);
```

Before imaging, remove secrets (API keys, private keys, `.env` files) and machine-specific files
from the server: everyone who can launch the image gets a copy of its disk. `images.list({
visibility: "private" })` lists only your images; `images.delete(id)` stops their billing.

`user_data` (on `instances.create` and `instances.rebuild`) runs once at first boot. Treat it as a
secret if it holds one: the API never shows it back (an instance only reports
`user_data_present`), and a refusal (`USER_DATA_TOO_LARGE`, `USER_DATA_INVALID`…) says why, never
what the script held. Prefer fetching secrets at boot from your own secret store over writing them
into the script. Custom images need to be enabled for your organization
(`403 CUSTOM_IMAGES_NOT_ENABLED` until then). See `IMAGE_ERROR_CODES` for every code.

## One-click apps

Install ready-to-use software on a new instance at first boot: pick an app, then pass its `slug`
as `app_slug`.

```ts
const app = await client.apps.get("wordpress");
const order = await client.instances.create({
  name: "blog",
  plan_slug: app.min_plan_slug,
  ssh_key_id: "key_…",
  app_slug: app.slug,
  app_settings: { admin_email: "owner@example.com", domain: "blog.example.com" },
});
const { instance_id } = await client.instanceOrders.wait(order);
const installed = await client.instances.app.get(instance_id!);

if (installed.password_available) {
  // Returned once and deleted as it is returned: store it now.
  const creds = await client.instances.app.revealCredentials(instance_id!);
  await saveToPasswordManager(creds.username, creds.password);
}
```

- **Preseeded apps** get an administrator password Pantech generates. `revealCredentials` returns it
  **once**: a second call is `410 APP_CREDENTIALS_ALREADY_SHOWN` (`GoneError`). It is sent without
  an `Idempotency-Key` and never retried, because there is no copy to replay, and `password` is
  non-enumerable so `console.log(creds)` does not print it. An AI app's key cannot call it.
- **First-visitor apps** make whoever opens them first the administrator, so their admin page
  answers only your address (`app_settings.admin_access_cidr`, or the address you call from) until
  you have made your account and call `instances.app.openAdmin(id)`.

App settings that do not fit come back as a `422 VALIDATION_FAILED` whose `errors` entry names the
field and code, e.g. `plan_slug` `APP_PLAN_TOO_SMALL`; `APP_ERROR_CODES` lists them all.

### Apps in a VPC subnet

Outside a VPC the instance gets a firewall of its own that opens only the app's ports. In a VPC
subnet the firewall rules belong to the subnet, and **a subnet rule admits traffic to every server
in the subnet**, not only the app's. So Pantech never changes them by itself (`firewall_managed` is
`false`), and the app is not reachable from the internet until the rules exist, even with
`app_settings.public_ip`. `instances.app.get` lists what the app needs in `required_subnet_rules`
(each with `present` and a suggested free `number`), and `subnet_access` is
`configured_by_customer` once they are all in place.

Safest first: put the app in a subnet of its own; add narrower rules yourself with
`client.networks.firewallRules.create`; or, once you have reviewed the rules and accept that they
also apply to the other servers in the subnet, let Pantech add exactly the missing ones:

```ts
const app = await client.instances.app.get(instanceId);
for (const r of app.required_subnet_rules ?? []) {
  if (!r.present) console.log(`will add: ${r.protocol} ${r.port_start}-${r.port_end} from ${r.source} (${r.purpose})`);
}
// Must be true; anything else is 422 SUBNET_WIDE_ACKNOWLEDGEMENT_REQUIRED.
const updated = await client.instances.app.addSubnetRules(instanceId, { acknowledge_subnet_wide: true });
console.log(updated.subnet_access, updated.added_subnet_rule_ids);
```

Calling it again adds nothing; your own rules are never changed, and a deny rule of yours with a
lower number still takes precedence. The rules Pantech added are removed when the instance is
deleted. `409 APP_NOT_IN_VPC` means the instance is outside a VPC (its own firewall already opens
the ports); `422 RULE_NUMBER_TAKEN` means other rules took the suggested numbers at the same
moment: call again. Deleting such an instance with `public_ip` takes two steps:
`instances.delete` returns the operation that releases the static IP, and the instance itself is
deleted automatically about a minute later.

## Load balancer security

An `https` appliance load balancer can filter requests before they reach your servers: a web
application firewall (WAF), rate limits, IP allow and deny lists, country rules and trusted proxies.
`setSecurity` replaces the whole configuration, so send everything you want on:

```ts
await client.operations.wait(
  await client.loadBalancers.setSecurity("lb_…", {
    waf: { mode: "detect" }, // log first, then "block" once false positives are excluded
    rate_limits: [{ path_prefix: "/login", requests: 10, window_seconds: 60, key: "ip", action: "429" }],
    ip_deny: ["198.51.100.0/24"],
    trusted_proxies: { preset: "cloudflare" }, // behind Cloudflare: read the visitor's real address
  }),
);
for await (const e of client.loadBalancers.listAllWafEvents("lb_…", { action: "detected" })) {
  console.log(e.rule_id, e.uri);
}
```

Start the WAF in `detect` mode, read the events, add `waf.exclusions` for requests it wrongly
flags, then switch to `block`. The WAF and country rules are a paid add-on (see
`pricing.rateCard()`); rate limits, IP lists and trusted proxies are free. WAF events hold your
visitors' addresses and URLs, so reading them needs a `write` key and the
`load_balancers:ReadWafEvents` permission. `ipPresets.get("cloudflare")` shows the ranges a preset
stands for; Pantech keeps them current. `LOAD_BALANCER_ERROR_CODES` lists every code.

## Pantech Tunnel

A tunnel gives a service on your own machine a public HTTPS address,
`https://<name>.pfargotunnel.com` or your own domain, without opening a port on your router or
firewall: the `pantech-tunnel` client connects out to Pantech and traffic comes back through it.

```ts
const tunnel = await client.tunnels.create({ name: "myapp" });
const credential = await client.tunnels.credentials.create({ name: "laptop" });
await saveToSecretStore(credential.secret!); // shown only now
// On your machine:
//   pantech-tunnel login --credential <secret>
//   pantech-tunnel http 3000 --name myapp      (tunnel.run_command)

const domain = await client.tunnels.domains.add(tunnel.id, { hostname: "app.example.com" });
// Create the CNAME and TXT records in domain.records, then:
await client.tunnels.domains.verify(tunnel.id, domain.id);
```

A credential's `secret`, `enrollment_code` and `login_command` are returned once, are
non-enumerable (never printed by `console.log`), and the create is never retried: the API refuses
a replay with `409 TUNNEL_CREDENTIAL_REPLAYED` rather than send a secret twice. If an answer is
lost, list your credentials and revoke the one you never received. `enrollment: true` gives a
one-time login code, valid 15 minutes, instead of a long-lived secret: the safer choice for a
machine you set up by hand. For a secret, `login_command` never contains it: it reads it from the
`PANTECH_TUNNEL_CREDENTIAL` environment variable on standard input, so set that variable from your
secret store on the machine first. `domains.verify` rejects with `409 TUNNEL_DOMAIN_TAKEN` when the
host name is verified on another tunnel. Tunnels are a preview: `403 TUNNELS_NOT_ENABLED` until enabled for your
organization. See `TUNNEL_ERROR_CODES` and `examples/tunnel.ts`.

## Managed Valkey

`databases.create({ engine: "valkey", … })` creates a managed Valkey database (an in-memory key-value store for caches, sessions and queues).
Its `connection_uri` is `rediss://<user>@<host>:<port>/0` (TLS only, password not included), and
`eviction_policy` decides what happens at the memory limit: `noeviction` (the default) keeps every
key and refuses writes, which queues need; `allkeys-lru` suits a cache. Change it later with
`databases.update(id, { eviction_policy })`. SQL-only features answer `422
ENGINE_FEATURE_UNSUPPORTED` on Valkey.

## DNS and domains

`client.dns` hosts zones on Pantech DNS, Pantech's own name servers; `client.domains` buys,
transfers in and renews domains, paid from your credit. Each zone gets its own two name servers to
set at your registrar. Changes go live in the background: a record set is `pending` until it
answers, usually within a minute, and records added before the zone is `active` (delegated) stay
`pending` until it is. The first 5 zones are free; `client.dns.zones.quote()` gives the price of the
rest in your currency.

```ts
let zone = await client.dns.zones.create({ name: "example.com" });
zone = await client.dns.zones.wait(zone.id); // until it has its name servers
console.log(zone.name_servers); // set these at your registrar

const rec = await client.dns.records.create(zone.id, { name: "www", type: "A", values: ["203.0.113.10"] });
await client.dns.records.wait(zone.id, rec.id); // DNSFailedError if the change fails

// Change it only if nobody else did since you read it (412 PreconditionFailedError otherwise).
await client.dns.records.update(zone.id, rec.id, { values: ["203.0.113.11"] }, { ifMatch: rec.version });

await client.dns.records.batch(zone.id, {
  changes: [
    { action: "create", record: { name: "@", type: "MX", values: ["10 mail.example.com"] } },
    { action: "delete", record_id: "dnsr_…" },
  ],
});
const zoneFile = await client.dns.zones.exportZoneFile(zone.id); // BIND zone file, as a string

const { data } = await client.domains.search({ query: "example" });
const result = await client.domains.register({ name: "example.com", contact, accept_terms: true });
try {
  await client.domains.orders.wait(result); // OrderFailedError (amount refunded) if it fails
} catch (err) {
  if (!(err instanceof PaymentRequiredError)) throw err;
  // Your credit does not cover it: the order waits for a payment until err.paymentExpiresAt.
  // In US dollars your saved card is charged the difference; in naira, add credit.
  if (err.paymentUrl) sendUserTo(err.paymentUrl); // only when the bank asks to confirm the payment
  await client.domains.orders.wait(result, { waitForPayment: true });
  // Or, after saving a new card or adding credit: await client.domains.orders.retryPayment(result.order.id);
}
```

Privacy (ID protection) is on by default. Where a TLD's `privacy_minor` is above 0 it is priced on
its own: it adds `privacy_minor` for each year to a registration, transfer or renewal placed with it
(the order's `privacy_minor` is that part); send `privacy: false` to leave it out. Turn it off with
`update(domainId, { privacy: false })` (free; not charged at the next renewal) and back on with
`enablePrivacy(domainId)`, which places a `privacy` order for one year, paid from your credit before
privacy is turned on (`order` is null where it is free). `privacy_minor` 0 means privacy adds
nothing: free, always on, or included in the price.

Prices are before VAT. A TLD whose offer has `privacy_always_on: true` (the `.ng` family) has
privacy protection that cannot be turned off: asking for `privacy: false` is a `422` naming field
`privacy` with code `PRIVACY_ALWAYS_ON`. `.ng` contacts need `state` and `postal_code`, and
`name.ng` registrants must be people (`type: "person"`). Send `accept_terms: true` only once the
registrant has read and accepted the
[Domain Registration Agreement](https://pantechdynamics.com/legal/domain-registration).

`domains` also has `listTlds`, `checkTransfer`, `update` (auto-renew, transfer lock, privacy),
`setNameServers`, `getContact`/`updateContact`, `requestAuthCode`/`getAuthCode`,
`orders.list(domainId)`, `orders.get(orderId)` and `orders.retryPayment(orderId)`. The registrant
contact is personal data: the SDK never logs requests or responses. See `examples/dns-and-domains.ts`.

## Errors

Every error is a `PantechError` carrying `status`, `code`, `title`, `detail`, `requestId` and
`errors` (the field errors of a `422`). Branch on `code`, never on the message:

```ts
import { isPantechError, NotFoundError } from "@pantechdynamic/sdk";

try {
  await client.instances.get("vm_…");
} catch (err) {
  if (err instanceof NotFoundError) { /* gone */ }
  else if (isPantechError(err, "INSUFFICIENT_SCOPE")) { /* key lacks a scope */ }
  else throw err;
}
```

Subclasses: `BadRequestError` (400), `AuthenticationError` (401), `PaymentRequiredError` (402),
`PermissionDeniedError` (403), `NotFoundError` (404), `ConflictError` (409),
`GoneError` (410), `PreconditionFailedError` (412), `ValidationError` (422), `RateLimitError` (429),
`InternalServerError` (5xx), `APIConnectionError` and `APITimeoutError` (no answer).

DNS and domain codes are typed: `DNSErrorCode` and `DomainErrorCode` are unions of every code those
endpoints answer with (`DNS_RECORD_EXISTS`, `VERSION_CONFLICT`, `DOMAIN_NOT_AVAILABLE`…), listed at
runtime in `DNS_ERROR_CODES` and `DOMAIN_ERROR_CODES` (and `RegistryErrorCode`,
`REGISTRY_ERROR_CODES` for the container registry, `IamErrorCode`, `IAM_ERROR_CODES` for access
policies, `CertificateErrorCode`, `CERTIFICATE_ERROR_CODES` for certificates, `GoalErrorCode`,
`GOAL_ERROR_CODES` for goals, `ImageErrorCode` / `IMAGE_ERROR_CODES` for custom images and
`user_data`, `AppErrorCode` / `APP_ERROR_CODES` for one-click apps, `TunnelErrorCode` /
`TUNNEL_ERROR_CODES` for Pantech Tunnel, `LoadBalancerErrorCode` / `LOAD_BALANCER_ERROR_CODES` for
load balancers and their security, `DatabaseEngineErrorCode` / `DATABASE_ENGINE_ERROR_CODES` for
engine-specific database refusals, `PricingErrorCode` / `PRICING_ERROR_CODES` for prices,
`AlertErrorCode` / `ALERT_ERROR_CODES` for monitoring and alerts, `AuditLogErrorCode` /
`AUDIT_LOG_ERROR_CODES` for the audit log and `KubernetesCostErrorCode` /
`KUBERNETES_COST_ERROR_CODES` for Kubernetes cost insights), and `isPantechError(err, code)`
completes them. Pantech Pro features (monitoring and alerts, the audit log) throw a
`PaymentRequiredError` with code `PRO_REQUIRED` when the organization is not on Pantech Pro, and
with `PRO_RENEWAL_REQUIRED` while Pro's renewal is unpaid and in its grace days (recording and
alerting go on; the pages wait for the renewal). That error carries `graceUntil` and, when the
API sends them, `amountNeededMinor`, `totalMinor` (VAT included), `creditBalanceMinor` and
`currency`:

```ts
import { PaymentRequiredError } from "@pantechdynamic/sdk";

try {
  await client.auditLog.list();
} catch (err) {
  if (err instanceof PaymentRequiredError && err.code === "PRO_RENEWAL_REQUIRED") {
    console.log(`Renew Pantech Pro by ${err.graceUntil} in the console's Billing page:`, err.totalMinor, err.currency);
  } else throw err;
}
```

## Retries and idempotency

Every POST, PUT, PATCH and DELETE carries an `Idempotency-Key` (a random UUID, or yours via
`idempotencyKey`), and every retry of that call reuses it, so a change cannot happen twice. The
API treats the key as optional on a DELETE; the SDK still sends one, so a retried delete is
answered from the first attempt. `goals.draft` and `instances.app.revealCredentials` are the
exceptions: they take no key.
Network errors, timeouts, `429` (after `Retry-After`), `500`, `502`, `503` and `504` are retried up
to `maxRetries` times with jittered backoff.

The API does not replay some writes by key, so the SDK sends them once (except after a `429`,
which is refused before anything runs): creating and deleting SSH keys, opening an instance
console, issuing a volume key credential, rotating an instance's dynamic IP now
(`instances.dynamicIp.rotate`), creating object storage access keys and tunnel credentials, revealing a one-click app's password,
emptying a bucket, starting
and completing multipart uploads, testing, deleting, rotating the secret of and redelivering
webhooks, changing, deleting and testing alert rules, acknowledging alerts, and `DELETE /me`. A `429 ALERT_TEST_TOO_SOON` (one
alert rule test a minute) is thrown at once rather than retried after its `Retry-After`.

## Webhooks

```ts
import { verifyWebhook } from "@pantechdynamic/sdk";

await verifyWebhook({
  secret: process.env.PANTECH_WEBHOOK_SECRET!,
  header: request.headers.get("Pantech-Signature"),
  body: await request.text(), // the raw body, not re-serialised JSON
  toleranceSeconds: 300, // default
});
```

It rejects with `WebhookVerificationError` when the signature does not match any `v1` value or
the timestamp is too old. Event types are `<resource>.<past tense>` (and `<resource>.<verb>_failed`);
`webhooks.listEventTypes()` lists every one. Custom images publish `image.created`,
`image.create_failed`, `image.deleted` and `image.delete_failed`; Pantech Tunnel publishes
`tunnel.created`, `tunnel.deleted`, `tunnel.taken_down` (`data.reason` says why),
`tunnel.restored` and `tunnel.domain_verified`. Subscribe to `image.*` or `tunnel.*` for all of
them. Monitoring and alerts send `alert.fired` (with `test: true` for a test) to the webhooks that
subscribe to it, when a rule's `channels.webhook` is on. On Node.js 18, start node with `--experimental-global-webcrypto`
(Node.js 20+ needs nothing). See `examples/webhook-receiver.ts`.

## Examples

`examples/` has `create-instance.ts`, `list.ts`, `right-size.ts`, `goals.ts`, `webhook-receiver.ts`,
`migrate-from-aws.ts`, `dns-and-domains.ts`, `container-registry.ts`, `access-policies.ts`, `certificates.ts`,
`tunnel.ts`, `one-click-app.ts` and `load-balancer-security.ts`. With Node.js 23.6+:
`npm run build && PANTECH_API_KEY=PAN_… node examples/list.ts`.

## Development

```sh
npm ci
npm run spec:sync   # download the published spec into spec/public-api.yaml (or pass a path/URL)
npm run generate    # regenerate src/types.gen.ts and src/models.gen.ts from it
npm run typecheck && npm run lint && npm test && npm run build
```

The SDK is generated from the published [OpenAPI spec](https://docs.pantechdynamics.com/openapi/public-api.yaml).
See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow and how releases are made. Report security
issues as described in [SECURITY.md](SECURITY.md).

## License

MIT, see [LICENSE](LICENSE).
