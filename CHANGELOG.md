# Changelog

A new version heading here (`## X.Y.Z (YYYY-MM-DD)`) pushed to main is
tagged `vX.Y.Z` and published to npm. Add changes under `## Unreleased`
until then.

## 0.18.1 (2027-01-02)

- A send-once call (`noRetry`, or one with `noRetryCodes` such as `alerts.rules.test`) whose error body cannot be
  read, because it is over `maxResponseBytes` or the connection drops, is no longer retried: its code, which may
  be `ALERT_TEST_TOO_SOON`, cannot be checked. Replayed calls and readable `RATE_LIMITED` answers are retried as
  before.
- Types follow the published spec: retrying a successful `alerts.rules.create` with the same Idempotency-Key
  returns the rule (only a second create with another key answers `409 ALERT_RULE_EXISTS`), `alerts.rules.update`
  says `channels` is replaced as a whole, changing and testing a rule and acknowledging an alert describe their
  Idempotency-Key as not replayed, and an `ai_app` key without `delete` may delete an alert rule.
- README: the audit log CSV example keeps only the first page's header row.

## 0.18.0 (2027-01-02)

- Monitoring and alerts (Pantech Pro): `alerts.rules.list` (with `alert_types`, the catalogue of types and their
  parameters), `get`, `create`, `update`, `delete` and `test`; `alerts.list`, `alerts.listAll` and
  `alerts.acknowledge`. `alerts.rules.update` documents that `channels` is replaced as a whole (read the rule with
  `get` and send its full `channels` to change one), while `parameters` is merged. A create is retried as usual
  (the API replays it); changing, deleting and testing a rule and acknowledging an alert are sent once, since the
  API does not replay them, and a `429 ALERT_TEST_TOO_SOON` is thrown at once (a `RateLimitError` with
  `retryAfterSeconds`) instead of being waited out. Types `AlertRule`, `AlertTypeSpec`, `Alert`, `AlertChannels`,
  `AlertParameters` and the rest come from the spec.
- Audit log (Pantech Pro): `auditLog.list` (`{ data, next_cursor }`), `auditLog.listAll`, `auditLog.export` (a CSV
  page as `{ csv, next_cursor }`, the cursor read from the `Pantech-Next-Cursor` header) and `auditLog.exportAll`.
  Rows of `kind: "account_security"` (password, two-factor, passkey, recovery code, email and session changes)
  carry an `account_security` object; `detail` is an object or null; `from` is inclusive and `to` exclusive. The
  key's own policy must name `audit_logs:Read`.
- Kubernetes cost insights: `kubernetes.getCosts(id, { from, to, group_by })`, `kubernetes.getCostRecommendations`,
  `kubernetes.getCostInsights` and `kubernetes.setCostInsights(id, { enabled })`. Amounts are in minor units, plus
  VAT, and null when `priced` is false.
- IAM: `iam.actions.list()` entries carry `named_only`: such an action (`audit_logs:Read`,
  `audit_logs:ManageStreaming`) is granted only by naming it exactly, never by a wildcard. New actions such as
  `alerts:Read`, `alerts:Manage`, `kubernetes:ReadCosts` and `kubernetes:ManageInsights` can be named in statements.
- Errors: typed code lists, accepted by `isPantechError`: `ALERT_ERROR_CODES` (with `PRO_REQUIRED`,
  `PRO_RENEWAL_REQUIRED`, `ALERTS_UNAVAILABLE`, `ALERT_RULE_EXISTS`, `ALERT_TEST_TOO_SOON`…),
  `ALERT_RULE_FIELD_ERROR_CODES` (the field codes of a `422` rule), `AUDIT_LOG_ERROR_CODES` and
  `KUBERNETES_COST_ERROR_CODES`. `PRO_REQUIRED` and `PRO_RENEWAL_REQUIRED` are a `PaymentRequiredError` (402), which
  now carries the problem's `graceUntil`, `amountNeededMinor`, `totalMinor` (VAT included), `creditBalanceMinor` and
  `currency` when the API sends them (type `PaymentProblemFields`).
- `client.request` takes `noRetryCodes` (problem codes thrown at once instead of retried) and
  `responseType: "textWithHeaders"` (a text body with its response headers, as `TextWithHeaders`), still capped at
  `maxResponseBytes`.
- The vendored spec adds the instance public IP list, add and detach operations, which have no method yet
  (`scripts/not-in-sdk.json`; call `client.request`), and the API's newer wording for suspended organizations and
  rate limits.
- Functions: `runtime` accepts `"go1.27"` (Go 1.27); `"go1.25"` is deprecated but still deploys. `FunctionVersion.runtime_notice` carries the API's notice on a version whose runtime is deprecated.

## 0.17.0 (2026-12-27)

### Security

- Security: the client never follows redirects (`redirect: "manual"`); a `3xx` answer throws a `PantechError`, so the
  API key is never sent to another address. Response bodies are capped at `maxResponseBytes` (default 32 MiB, as in
  the Go and Python SDKs): a larger one is abandoned while streaming and throws. Error bodies are read up to 1 MiB.

- Custom images: `images.get`, `images.create` (from a stopped instance or a snapshot of its main disk),
  `images.update` and `images.delete`; `images.list({ visibility })` (`all`, `public` or `private`). `Image` carries
  `visibility`, `owner`, `status`, `size_bytes`, `min_disk_gb`, `description`, its source ids and `created_at`.
  `instances.create` and `instances.rebuild` take `image_id` (instead of `image_slug`) and an optional first-boot
  `user_data` script; `Instance` reports `custom_image_id` and `user_data_present` (the script is never shown back).
- One-click apps: `apps.list`, `apps.listAll` and `apps.get`; `instances.create` takes `app_slug` and `app_settings`;
  `instances.app.get`, `instances.app.openAdmin` and `instances.app.revealCredentials`. The admin password is returned
  once: the call sends no Idempotency-Key, is never retried, and `password` is non-enumerable.
- One-click apps in a VPC subnet: `instances.app.addSubnetRules(id, { acknowledge_subnet_wide: true })` adds the
  subnet rules an app still needs, after you confirm that a subnet rule admits traffic to every server in the
  subnet; Pantech never changes subnet rules by itself. `InstanceApp` carries `subnet_id`, `subnet_access`,
  `required_subnet_rules` (`InstanceAppSubnetRule`) and `added_subnet_rule_ids`. `APP_ERROR_CODES` gains
  `SUBNET_WIDE_ACKNOWLEDGEMENT_REQUIRED`, `APP_NOT_IN_VPC`, `APP_SERVER_NOT_ACTIVE`, `FIREWALL_RULES_NOT_SUPPORTED`
  and `RULE_NUMBER_TAKEN`. `instances.delete` documents the address release, then delete, of a VPC app instance.
- `tunnels.domains.verify` documents `409 TUNNEL_DOMAIN_TAKEN`, and a secret credential's `login_command` never
  carries the secret (it stays non-enumerable).
- Pantech Tunnel: `tunnels.list`, `listAll`, `create`, `get`, `update`, `delete` and `summary`;
  `tunnels.domains.list`, `listAll`, `add`, `update`, `verify` and `remove`; `tunnels.credentials.list`, `listAll`,
  `create` (never retried; `secret`, `enrollment_code` and `login_command` are non-enumerable) and `revoke`.
- Load balancer security: `loadBalancers.setSecurity` (WAF, rate limits, IP allow and deny lists, country rules,
  trusted proxies and managed source ranges), `loadBalancers.listWafEvents` and `listAllWafEvents`;
  `ipPresets.get(name)`. `LoadBalancer` carries `appliance`, `security` and `waf_status`;
  `createLoadBalancer` takes `security`; a security group rule takes `source_preset`.
- Managed Valkey: the `valkey` database engine, `eviction_policy` on create, update and the database, the
  database's `connection_uri`, and the engine catalogue's `eviction_policies` and `default_eviction_policy`. Types
  `DatabaseEvictionPolicy` and `ImageVisibility`.
- Pricing: `pricing.rateCard()`; `pricing.estimate` prices databases, Kubernetes clusters, load balancers, object
  storage, functions, DNS zones and public IPs, with `include_vat`, and answers `total_minor`, `vat` and
  `unpriced_lines`. `diskOfferings.list` and `quote` take `currency`; offerings carry `monthly_price_minor` and
  `price_per_gb_hour_micros`.
- IAM: `pol_pantech_tunnel_manager`, `pol_pantech_registry_admin` and `pol_pantech_webhook_manager` in
  `iam.MANAGED_POLICY_IDS`; `iam.actions.list()` entries carry `destructive`. New actions such as `images:Create`,
  `tunnels:ManageCredentials`, `load_balancers:UpdateSecurity`, `load_balancers:ReadWafEvents` and
  `instances:AppCredentials` can be named in statements.
- Errors: `GoneError` for `410` (`APP_CREDENTIALS_ALREADY_SHOWN`). Typed code lists, accepted by
  `isPantechError`: `IMAGE_ERROR_CODES`, `APP_ERROR_CODES`, `TUNNEL_ERROR_CODES` (`TUNNELS_NOT_ENABLED` while the
  preview is off), `LOAD_BALANCER_ERROR_CODES` (including the per-field `INVALID_NAME`, `INVALID_ALGORITHM`,
  `INVALID_PORT`, `INVALID_CIDR`, `TOO_MANY_CIDRS` and `IPV6_NOT_SUPPORTED`), `DATABASE_ENGINE_ERROR_CODES` and
  `PRICING_ERROR_CODES`.
- The API now treats `Idempotency-Key` as optional on a DELETE. The SDK keeps sending one, so a retried delete is
  still answered from the first attempt; nothing changes for callers.
- Webhooks: the `image.*` and `tunnel.*` event types are documented in the README.
- Development: the test tooling's `tinypool` and `vite` are pinned to fixed releases (`overrides`), clearing the
  critical advisories `npm audit` reported for them. Nothing ships to users from these. Those releases need
  Node.js 20.19+, so CI runs the unit tests on Node.js 20 and 22 and, on Node.js 18, type checks, builds and smoke
  tests the package (the README lists the supported runtimes).
- Generated secrets in other responses are now non-enumerable too, like the new ones: the admin `password` from
  `databases.create`, `databases.resetPassword` and `databases.createReplica`, the `token` from
  `databases.createTemporaryLogin` and the `key` from `functions.keys.create`. Reading the property works as before;
  `console.log`, `util.inspect`, `Object.keys` and `JSON.stringify` leave it out.
- `storage_tier` and `provisioned_iops` are removed from the database types, and `provisioned_iops` from the engine catalogue's storage: the provisioned-IOPS storage tier is no longer offered.

## 0.16.0 (2026-12-21)

- Every managed database operation. On `databases`: `update` (deletion protection, tags, maintenance and backup
  windows, point-in-time restore, pooling, parameter group and the other settings), `reboot`, `resize`, `metrics`,
  `logs`, `insights`, `recommendations`, `listMaintenance` / `applyMaintenance`, alert rules (`listAlerts`,
  `putAlert`, `deleteAlert`), logins and logical databases (`createUser`, `deleteUser`, `createLogicalDatabase`,
  `deleteLogicalDatabase`), `setExtensions`, read replicas and standby (`listReplicas`, `createReplica`, `promote`,
  `failover`), `setPooling`, version upgrades and blue-green deployments (`upgrade`, `listBlueGreen`,
  `createBlueGreen`, `switchoverBlueGreen`, `cancelBlueGreen`), 15-minute logins (`createTemporaryLogin`, never
  retried), exports (`export`, `listExports`) and private endpoints (`listPrivateEndpoints`,
  `createPrivateEndpoint`, `deletePrivateEndpoint`).
- `databaseParameterGroups` (`list`, `create`, `update`, `delete`) and `databaseEncryptionKeys` (`list`, `create`,
  `enable`, `disable`, `delete`).
- The `Database` and `CreateDatabaseRequest` types carry every database setting in the API.

## 0.15.0 (2026-12-16)

- Domain privacy priced on its own: TLD offers carry `privacy_minor` (privacy per year; 0 when it adds nothing),
  orders carry `privacy` and `privacy_minor` (the part of the amount for privacy), and the order kind `privacy`.
- `domains.enablePrivacy(domainId)` (`POST /domains/{domain_id}/privacy`): turns privacy on, placing a paid privacy
  order for one year where it costs money (`order` is null where it is free).
- `DOMAIN_ERROR_CODES` gains `DOMAIN_PRIVACY_PAYMENT_REQUIRED` (turning privacy on through `update` where it is charged)
  and `DOMAIN_PRIVACY_NOT_SOLD`.

## 0.14.0 (2026-12-06)

- Goals: `goals.list()`, `create`, `draft` (one sentence into a goal to confirm; it creates nothing and sends no
  Idempotency-Key), `get`, `update` (pause, resume or change `approval_mode`) and `delete`; `goals.proposals.list(goalId,
  { cursor, limit })`, `listAll`, `approve(proposalId, { version })` and `reject(proposalId)`. Types `Goal`,
  `GoalTemplate`, `GoalTemplateInput`, `GoalDraft`, `GoalProposal`, `GoalList`, `GoalProposalList` and the request bodies,
  with `GoalKind`, `GoalApprovalMode`, `GoalProposalState` and `GoalProposalChange`.
- `GOAL_ERROR_CODES` (`GoalErrorCode`), accepted by `isPantechError`: `GOAL_LIMIT_REACHED`, `GOAL_MODE_CREATOR_ONLY`,
  `PROPOSAL_STALE`, `PROPOSAL_EXPIRED`, `PROPOSAL_ALREADY_DECIDED`, `PROPOSAL_NOT_APPROVABLE`, `GOAL_PAUSED_BY_PANTECH`,
  `CONFLICT`, `IDEMPOTENCY_CONFLICT`, `VALIDATION_FAILED`, `GOAL_DRAFT_INVALID`, `GOAL_PLANNER_UNAVAILABLE` and
  `GOALS_UNAVAILABLE`. A goal Pantech paused has `paused_reason` `paused_by_pantech`; only Pantech support resumes it.
  A proposal's `monthly_effect` is null when the key's member may not read billing (`billing:Read`).
- `resourceMap.get()`: every resource with what it has cost this month, and how they connect (`ResourceMap`,
  `ResourceMapNode`, `ResourceMapEdge`, `ResourceMapNodeKind`, `ResourceMapEdgeKind`): configured links and measured
  traffic between your instances, with `partial` naming kinds that could not be read in time.
- Instance sizing carries `partner_recommendation`, true when a partner's recommendation produced or agreed with the
  advice, and `verdict` can be `idle`: the instance has done almost nothing for a week, and no plan is suggested.
- Migration estimates carry `source_list_hidden_reason`: `pantech_not_cheaper` when a list price was found but is not
  given because Pantech is not cheaper for the same servers, else null; and `source_bill_hidden_reason`:
  `pantech_not_cheaper` when the source's bill was read but is not given because Pantech is not cheaper in that bill's
  currency (then `source_monthly_minor` is null), else null.
- `APIRequest.noIdempotencyKey` sends a POST without an Idempotency-Key.
- `goals.draft` is bounded per organization (5 a minute, 100 a day): `429 RATE_LIMITED`, a `RateLimitError` with
  `retryAfterSeconds`. A 429 or 503 whose `Retry-After` is longer than a minute is no longer retried after a capped
  wait, which would only be refused again: the error is thrown at once.
- A resource id of `.` or `..` is refused before anything is sent: `encodeURIComponent` leaves dots alone, and the URL
  parser would resolve such a segment to another route.
- `examples/goals.ts` drafts a goal, creates it and lists its proposals; `examples/migrate-from-aws.ts` says when the list
  price or the source's bill is hidden. Access policies take the `goals:Read`, `goals:Create`, `goals:Update`, `goals:Delete` and
  `goals:Approve` actions.
- The vendored spec follows the current public API.

## 0.13.0 (2026-12-04)

- `instances.sizing(instanceId)`: what an instance costs a month and so far this billing period, how much of its plan it uses,
  whether the plan fits, and a better-fitting plan when there is one (`InstanceSizing`).
- `instances.activity(instanceId)`: what uses an instance now: CPU, memory, disk, network and the busiest programs by
  name (`InstanceActivity`).
- `examples/right-size.ts` prints every running instance's cost and whether its plan fits.
- Images carry `dynamic_ip_zones`, the zones where an instance from the image can have a dynamic IP, beside
  `agent_zones`, those where it can have the Pantech agent. Fewer images offer a dynamic IP: Ubuntu 24.04 and 26.04,
  Debian 12, Rocky Linux 9 and, in some zones, Windows Server.
- Types follow the current public API spec.

## 0.12.0 (2026-12-01)

- AI migration proposals: `migrate.migrations.proposals.create(migrationId)`, `list`, `get`, `apply` and
  `wait(migrationId, proposalId)`, which polls until the proposal is no longer `running` and rejects with the new
  `MigrationProposalFailedError` when it failed. Types `MigrationProposal`, `MigrationProposalPlan`,
  `MigrationProposalItem`.
- Migration review: plans carry `risk_level`, `risk_reasons` (`MigrationRiskReason`) and `review_status`; moves from a
  plan under review answer `409 MIGRATION_REVIEW_REQUIRED` or `MIGRATION_REVIEW_REJECTED`.
- Migration estimates carry `source_list_priced`, `source_list_monthly_minor`, `source_list_servers` and
  `source_list_unpriced`: the planned servers at their provider's public list price.
- Scans carry `security_findings` (`CloudSecurityFindings`) and each inventory server its `usage`
  (`CloudInstanceUsage`: CPU average and p95, network and disk bytes per day).
- `instances.access(instanceId)`: SSH and RDP sources of the last seven days (`InstanceAccess`).
- FOCUS billing export: `billing.focus.get(month)` (parsed rows, `FocusExport`) and `billing.focus.csv(month)` (the raw
  CSV).
- `MIGRATE_ERROR_CODES` (with `MIGRATE_PLANNER_UNAVAILABLE`, `MIGRATION_PROPOSAL_HELD` and the review codes) and
  `BILLING_ERROR_CODES` (`INVALID_MONTH`, `INVALID_FORMAT`, `BILLING_UNAVAILABLE`), both accepted by `isPantechError`.
- `examples/migrate-from-aws.ts` prints the list price and review status, and with `PANTECH_PROPOSE=1` an AI proposal.
- The vendored spec follows the current public API.

## 0.11.0 (2026-11-30)

- Function secrets: `functions.secrets.list()`, `set([{ name, value }])` and `delete(name)` for `/function-secrets`.
  Every function of the organization gets them as environment variables, without a deploy; values are never returned.
- `functions.deploySettings(functionId, settings)`: a new version on the serving code with new settings (`reuse_code`).
  An environment entry with `keep: true` (and `secret: true`, empty `value`) keeps a secret from the serving version.
- Functions carry `default_url`; `url` is now the readable `https://<name>-<project code>.fn.pantechdynamics.com`.

## 0.10.0 (2026-11-29)

- Serverless functions, async invoke: `functions.asyncInvocations.create(functionId, event, { max_retries,
  max_event_age_seconds })` hands a function an event to run later, retried with the same Idempotency-Key;
  `get`, `list` and `listAll` read invocations back.

## 0.9.0 (2026-11-29)

- Serverless functions: the `runtime` of a deploy is typed with every runtime: `nodejs22`,
  `nodejs24`, `python3.12`, `python3.13`, `python3.14`, `bun1.3`, `go1.25`, `ruby3.3` and
  `php8.4`. Go handlers are `main.Name`, an exported
  `func(ctx context.Context, event json.RawMessage) (any, error)`.

## 0.8.0 (2026-11-29)

- Serverless functions: `pantech.functions` covers every functions operation of the public API.
  `list`, `create`, `get`, `update` (`auth`, `max_concurrency`) and `delete`; `deploy` for one
  inline file and `deployZip` for a zip of a folder (multipart, dependencies installed at build),
  both with environment variables and secrets; `invoke` (sent once, never retried);
  `versions.list` and `versions.activate`; `keys.list`, `keys.create` and `keys.revoke`;
  `invocations.list`, `invocations.listAll` and `invocations.get` for logs; `metrics.get`; and
  `schedules.list`, `create`, `update` (pause and resume) and `delete`. Types such as `Function`,
  `FunctionVersion`, `FunctionSchedule` and `FunctionInvokeResult` are exported, with
  `FUNCTION_ZIP_MAX_BYTES`.
- A request's `rawBody` may be a `FormData`, sent as multipart with fetch's own boundary.
- `iam.MANAGED_POLICY_IDS` includes `pol_pantech_functions_admin`.
- Types follow the latest spec, including dynamic IP's `fallback_policy` and `paused`.

## 0.7.1 (2026-11-28)

- `iam.MANAGED_POLICY_IDS` and `ManagedPolicyId` include Pantech's six new managed policies:
  `pol_pantech_compute_admin`, `pol_pantech_kubernetes_admin`, `pol_pantech_object_storage_admin`,
  `pol_pantech_email_manager`, `pol_pantech_certificate_manager` and `pol_pantech_migrate_manager`.

## 0.7.0 (2026-11-28)

- Object Storage parity across settings, uploads, versioning, multipart, sharing, notifications,
  and custom domains:
  - `objectStorage.updateSettings({ block_public_access })` (`PATCH /object-storage/settings`),
    with `ObjectStorageSettings` and `UpdateObjectStorageSettingsRequest` type aliases and
    `block_public_access` on `ObjectStorageStatus`.
  - Scoped S3 access keys (`permissions`: `read_only` | `read_write` | `write_only`, `prefixes`,
    and `expires_at`) and default bucket server-side encryption (`encryption`: `none` | `sse_s3`,
    `server_side_encryption` on object metadata).
  - `buckets.objects.createUploadForm(bucketId, ...)` (`POST /buckets/{bucket_id}/objects/upload-form`)
    for direct browser POST uploads and `buckets.objects.restoreVersion(bucketId, ...)`
    (`POST /buckets/{bucket_id}/objects/restore-version`) to restore historical versions or remove
    delete markers.
  - `buckets.multipart.list(bucketId)` (`GET /buckets/{bucket_id}/objects/multipart`) and
    `buckets.multipart.signParts(bucketId, ...)` (`POST /buckets/{bucket_id}/objects/multipart/sign-parts`)
    to inspect in-progress uploads and batch-sign up to 100 part URLs at once.
  - Cross-organization bucket sharing: `buckets.listShared()` (`GET /buckets/shared`) and
    `buckets.shares` (`list`, `create`, `revoke`).
  - Bucket event notifications: `buckets.notifications` (`list`, `create`, `update`, `delete`).
  - Bucket custom domains and static websites: `buckets.domains` (`list`, `create`, `update`, `delete`).
- Vendored OpenAPI spec synced to the current public API and types regenerated.

## 0.6.1 (2026-11-25)

- The vendored spec is the one now published, and the `spec/pending` files it covers are gone; the
  types are regenerated from it. `migrate.connections.enrollAgent` and `revokeAgent` work on every
  connection: AWS, Google Cloud, Azure and Huawei Cloud connections can have an agent too, for
  server copies, database imports and Kubernetes moves (Pantech still scans those clouds itself),
  and enrollment no longer answers `409 CLOUD_CONNECTION_NOT_AGENT`. The doc comments say a
  connection has one agent, and that revoking it also ends its server copy uploads in progress.
- The published spec gives two routes the id `putBucketObjectLock`; the SDK keeps its names
  (`setBucketObjectLock` for an object's lock, `putBucketObjectLock` for the bucket's default) through
  `scripts/renamed-operations.json`, so no type changes name.
- Operations in the published spec the SDK does not wrap yet (functions, email, instance password
  reset and the database CA certificate) are listed in `scripts/not-in-sdk.json`; call them with
  `client.request`.

## 0.6.0 (2026-11-25)

- Pantech Migrate reads every cloud it supports, not only AWS: `migrate.providers.list()` lists
  them and how each is read (`federated` for AWS, Google Cloud, Azure and Huawei Cloud; `agent`
  for DigitalOcean, Hetzner, Linode, Vultr, Contabo and OpenStack). `migrate.connections.create`
  takes a `provider`, `update` takes `gcp`, `azure` or `huawei` federation details, and
  connections and scans report `external_account_id`, connections their `agent` and the provider's
  `setup`, and scans their `provider` and `runner`.
- The Pantech Migrate agent: `migrate.connections.enrollAgent` (a one-time code, sent once and
  never retried, since each call issues a new one) and `migrate.connections.revokeAgent`.
- People: a scan's `users` say where each person comes from (`source`), their `access_level` and
  their `roles`, and `migrate.migrations.sendInvites` invites a plan's `user` items with their
  roles. Plan item targets carry `image_slug` (Windows Server, on request) and `invite_id`.
- Buckets: `migrate.copyAccess` (`get`, `set`) and `migrate.bucketImports` (`list`, `listAll`,
  `start`, `get`, `cancel`, `resync` with optional `mirror_deletes`).
- Servers: `migrate.serverCopies` (`start`, `getTemplate` for the AWS copy role, `list`, `listAll`,
  `get`, `sync`, `cutOver`, `cancel`).
- Databases: `migrate.databaseImports` (`start`, `list`, `listAll`, `get`, `checkReadiness`,
  `cutOver`, `cancel`, `revokeAccess`).
- Kubernetes: `migrate.kubernetesMoves` (`start`, `list`, `listAll`, `getSourceAccess`, `get`,
  `preview`, `apply`, `syncVolumes`, `cutOver`, `cancel`, and `downloadManifests`, which returns
  the YAML as a string). Scans report `kubernetes_clusters`, plans have `kubernetes_cluster` items,
  and `migrate.migrations.updateItem` takes `allow_version_downgrade`.
- Type aliases for every new schema, such as `CloudProvider`, `CloudAgentEnrollment`, `CopyAccess`,
  `BucketImport`, `ServerCopy`, `DatabaseImport`, `KubernetesMove` and `KubernetesMoveDetail`.
- `databases.getSnapshotSchedule` and `databases.setSnapshotSchedule`: automatic snapshots of a
  database's data disk, as for instances and volumes.

## 0.5.0 (2026-11-24)

- Dynamic IP for instances: `instances.dynamicIp` (`get`, `set`, `disable`, and non-retrying
  `rotate`), optional `address_rotation` on `instances.create`, and `DynamicIp`, `DynamicIpEvent`,
  and `PutDynamicIpRequest` type aliases.
- S3-compatible Object Storage: `client.objectStorage` (`getStatus`, `getUsage`, and
  `objectStorage.keys.{list, create, revoke}` with non-enumerable `secret_access_key`) and
  `client.buckets` (`list`, `create`, `get`, `update`, `delete`, `stats`, `empty`, CORS, lifecycle,
  tags, object lock, `buckets.objects.*` with binary upload/download and per-object visibility, and
  `buckets.multipart.*`).
- Raw binary request body support (`BinaryBody`: `Uint8Array | ArrayBuffer | Blob | string`,
  defaulting to `Content-Type: application/octet-stream` unless overridden) and `Accept:
  application/octet-stream` for `arrayBuffer` binary downloads across Node.js, Bun, Deno, and edge
  runtimes.

## 0.4.0 (2026-11-10)

- `client.dns`, Pantech DNS on Pantech's own name servers (two per zone): `dns.zones` (`list`, `listAll`,
  `create`, `get`, `update`, `delete`, `verify`, `exportZoneFile` returning the BIND zone file as
  a string, `importZoneFile`) and `dns.records` (`list`, `listAll`, `create`, `get`, `update` and
  `delete` with `{ ifMatch: version }`, `batch` for up to 1000 changes at once).
- `client.domains`: `listTlds`, `search`, `checkTransfer`, `list`, `listAll`, `get`, `register`,
  `transfer`, `update` (auto-renew, transfer lock, privacy), `setNameServers`, `getContact`,
  `updateContact`, `renew`, `requestAuthCode`, `getAuthCode`, and `domains.orders` (`list`, `get`).
- `dns.zones.wait()` (until the zone has its name servers) and `dns.records.wait()` (until the
  record set answers), which reject with the new `DNSFailedError`, and `domains.orders.wait()`,
  which rejects with `OrderFailedError` carrying the order's `failure_code`.
- `PreconditionFailedError` for `412` (`VERSION_CONFLICT`); `DNSErrorCode`, `DomainErrorCode`,
  `DNS_ERROR_CODES` and `DOMAIN_ERROR_CODES` for every DNS and domain problem code.
- `examples/dns-and-domains.ts`.
- `client.registry`, the private container registry: `registry.namespace` (`get`, `set`),
  `registry.repositories` (`list`, `listAll`, `create`, `get`, `update` for visibility, tag
  immutability and retention, `delete`), `registry.tags` (`list`, `listAll`, `get`, `delete`) and
  `registry.tokens` (`list`, `listAll`, `create`, `delete`). A new token's `secret` is
  non-enumerable, so `console.log` and `JSON.stringify` leave it out; read `token.secret`.
- `RegistryErrorCode` and `REGISTRY_ERROR_CODES` for every registry problem code.
- `examples/container-registry.ts`.
- `client.iam`, teams and access policies: `iam.actions.list`, `iam.settings` (`get`, `update`),
  `iam.teams` (`list`, `listAll`, `create`, `get`, `update`, `delete`) with `iam.teams.members`
  (`list`, `listAll`, `add`, `remove`), `iam.policies` (`list`, `listAll`, `create`, `get`,
  `update` with `{ ifMatch }`, `delete`) with `iam.policies.attachments` (`list`, `attach`,
  `detach`), `iam.effectiveAccess(userId)` and `iam.simulate(...)`.
- The `iam` helper: `iam.allow(...)`, `iam.deny(...)` and `iam.statement(...)` build typed policy
  statements and check the API's limits first; `iam.MANAGED_POLICY_IDS` lists Pantech's policies.
- `IamErrorCode` and `IAM_ERROR_CODES` for every access policy problem code; `IfMatchOptions` for
  any change conditional on a version (`RecordWriteOptions` is now an alias of it).
- `examples/access-policies.ts`.
- `iam.members.list` / `listAll`: the organization's members with their teams and policy counts;
  `iam.settings.update` takes `{ ifMatch }`.
- `client.certificates`, Certificate Manager: `list`, `listAll`, `request`, `import`, `get`,
  `update`, `verify`, `reimport`, `export`, `revoke`, `delete`, and `wait(id)` until it is issued,
  which rejects with the new `CertificateFailedError`. An exported `private_key_pem` is
  non-enumerable, like a new registry token's `secret`.
- `CertificateErrorCode` and `CERTIFICATE_ERROR_CODES` for every certificate problem code.
- `examples/certificates.ts`.
- `dns.zones.quote()`: the free zone allowance and the monthly price of each further zone.
- `domains.orders.wait()` rejects with `PaymentRequiredError` (code `AWAITING_PAYMENT`, with
  `paymentUrl`, `paymentExpiresAt` and `order`) when an order is `awaiting_payment` because your
  credit does not cover it, instead of waiting silently; `{ waitForPayment: true }` keeps waiting
  while the user pays. Domain orders carry `payment_url` and `payment_expires_at`; TLD offers and
  search results carry `privacy_always_on`.
- `domains.orders.retryPayment(orderId)` (`POST /domain-orders/{order_id}/retry-payment`): an
  order waiting in `awaiting_payment` tries its payment again at once and waits another hour; it
  never charges twice. A `409` `DOMAIN_ORDER_NOT_AWAITING_PAYMENT` (in `DOMAIN_ERROR_CODES`) when
  the order is not waiting for a payment. `payment_url` is now set only when the bank asks the
  customer to confirm a saved-card payment in US dollars, so `PaymentRequiredError.paymentUrl`
  can be undefined.
- HTTPS load balancers: `loadBalancers.create` and `update` take `protocol: "https"`,
  `certificate_id`, `tls_policy` and `redirect_http`, and a load balancer reports
  `certificate_fingerprint_sha256`.
- The vendored spec is the current public API, with DNS, domains, the container registry, IAM,
  certificates and HTTPS load balancers, so `spec/pending/` is empty again. `npm run generate` and
  the coverage test accept a missing `spec/pending/`.

## 0.3.0 (2026-11-06)

- `KubernetesFixedNodeSize` and `fixed_node_sizes` on the Kubernetes versions list: the zones
  that build nodes only at fixed sizes, one entry per size. Types regenerated from the current
  public API spec.

## 0.2.0 (2026-10-28)

- `client.migrate`, for moving from another cloud: `migrate.connections`
  (`list`, `listAll`, `create`, `get`, `update` for the name, role ARN or a retry, `delete`)
  connects an AWS account through a read-only role; `migrate.scans` (`list`, `listAll`,
  `start`, `get` with `{ include: "inventory" }`) reads what runs there; `migrate.migrations`
  (`list`, `listAll`, `create`, `get`, `rename`, `delete`, `updateItem`, `exportTerraform`) plans
  the move with a price comparison and a Terraform export.
- `migrate.connections.wait()` and `migrate.scans.wait()`, which reject with the new
  `CloudFailedError` when the connection or scan fails.
- `examples/migrate-from-aws.ts`.
- Types follow the current public API, including Kubernetes clusters' `node_health`,
  `ready_nodes` and `nodes_checked_at`, and a load balancer's `protocol`.
- Fixed: request fields the API defaults (`endpoint_access`, `control_nodes`, a firewall rule's
  `direction` and `action`, `algorithm`, `purpose`, `admin_username`, `retention_count`,
  `enabled`, `autoscaling_enabled`) are optional in the types, as they are in the API.
- Agent sessions, which answer only AI apps connected through Pantech's MCP server, have no
  methods yet; `scripts/not-in-sdk.json` lists them and `npm run generate` leaves out their types.

## 0.1.0 (2026-10-24)

- First release: a client for every operation in the Pantech Dynamics public API
  (`/public/v1`), with types generated from its OpenAPI spec.
- Automatic `Idempotency-Key` on every write, reused across retries; retries with
  backoff and `Retry-After` on network errors, 429, 500, 502, 503 and 504, except for
  writes the API does not replay.
- `PantechError` and its subclasses, carrying `status`, `code`, `title`, `detail`,
  `requestId` and field `errors`.
- `listAll()` async iterators, `operations.wait()`, `operations.stream()`, and
  `instanceOrders.wait()` / `databaseOrders.wait()`.
- `me.revoke()` (`DELETE /me`), and `kind` / `client_name` on `me.get()`.
- `verifyWebhook()` and `signWebhook()` on Web Crypto.
- ESM and CommonJS builds; Node.js 18+, Bun, Deno and edge runtimes.
