// Errors thrown by the SDK. Every one is a PantechError, so one `instanceof`
// check catches them all; branch on `code`, never on the message.

/** One invalid field of a `422 VALIDATION_FAILED`. */
export interface FieldError {
  /** The request field, e.g. `plan_slug`. */
  field: string;
  /** A stable code for the field's problem, e.g. `REQUIRED`. */
  code: string;
  /** What the field must be. */
  message: string;
}

export interface PantechErrorInit {
  status?: number;
  code?: string;
  title?: string;
  detail?: string;
  requestId?: string;
  errors?: FieldError[];
  type?: string;
  headers?: Headers;
  cause?: unknown;
}

/** The base class of every error the SDK throws. */
export class PantechError extends Error {
  override name = "PantechError";
  /** The HTTP status, when the API answered. */
  readonly status: number | undefined;
  /** The problem's stable code, e.g. `INSUFFICIENT_CREDIT`. */
  readonly code: string | undefined;
  /** A short summary of the problem class. */
  readonly title: string | undefined;
  /** What went wrong and what to do next, in plain language. Safe to show to your users. */
  readonly detail: string | undefined;
  /** The request's id. Quote it to support. */
  readonly requestId: string | undefined;
  /** The invalid fields of a `422 VALIDATION_FAILED`; empty otherwise. */
  readonly errors: FieldError[];
  /** A URI naming the problem class. */
  readonly type: string | undefined;
  /** The response headers, when the API answered. */
  readonly headers: Headers | undefined;

  constructor(message: string, init: PantechErrorInit = {}) {
    super(message, init.cause === undefined ? undefined : { cause: init.cause });
    this.status = init.status;
    this.code = init.code;
    this.title = init.title;
    this.detail = init.detail;
    this.requestId = init.requestId;
    this.errors = init.errors ?? [];
    this.type = init.type;
    this.headers = init.headers;
  }
}

/** `400`: the request was malformed, e.g. a missing header or a bad filter. */
export class BadRequestError extends PantechError {
  override name = "BadRequestError";
}
/** `401`: the API key is missing, wrong, expired or revoked. */
export class AuthenticationError extends PantechError {
  override name = "AuthenticationError";
}
/** The billing fields a `402` problem may carry, e.g. `PRO_RENEWAL_REQUIRED`. */
export interface PaymentProblemFields {
  /** When a renewal's grace days end (RFC 3339): pay by then to keep access. */
  graceUntil?: string;
  /** What is still needed, in minor units of `currency`. */
  amountNeededMinor?: number;
  /** The full amount due, VAT included, in minor units of `currency`. */
  totalMinor?: number;
  /** The organization's credit balance, in minor units of `currency`. */
  creditBalanceMinor?: number;
  /** The currency of the amounts, e.g. `NGN`. */
  currency?: string;
}

/**
 * `402`: the change costs more than the organization can pay, e.g.
 * `INSUFFICIENT_CREDIT`, or needs Pantech Pro (`PRO_REQUIRED`), or waits for
 * Pro's unpaid renewal (`PRO_RENEWAL_REQUIRED`, with `graceUntil` and the
 * amounts). Also thrown by `domains.orders.wait()` for an order
 * `awaiting_payment` (code `AWAITING_PAYMENT`), with its `paymentUrl`.
 */
export class PaymentRequiredError extends PantechError implements PaymentProblemFields {
  override name = "PaymentRequiredError";
  /**
   * For a domain order waiting in `awaiting_payment`: the page where the bank
   * asks the user to confirm the saved-card payment (US dollars only), when it
   * does. Undefined when no confirmation is needed, for a naira order waiting
   * for credit, and for a `402` answer.
   */
  readonly paymentUrl: string | undefined;
  /** When an unpaid order fails `insufficient_credit` (nothing is charged). */
  readonly paymentExpiresAt: string | undefined;
  /** The order waiting for payment, as the API returned it. */
  readonly order: unknown;
  /** For `PRO_RENEWAL_REQUIRED`: when the renewal's grace days end (RFC 3339). Undefined when the API did not say. */
  readonly graceUntil: string | undefined;
  /** What is still needed, in minor units of `currency`, when the API said. */
  readonly amountNeededMinor: number | undefined;
  /** The full amount due, VAT included, in minor units of `currency`, when the API said. */
  readonly totalMinor: number | undefined;
  /** The organization's credit balance, in minor units of `currency`, when the API said. */
  readonly creditBalanceMinor: number | undefined;
  /** The currency of the amounts, when the API said. */
  readonly currency: string | undefined;
  constructor(
    message: string,
    init: PantechErrorInit &
      PaymentProblemFields & { paymentUrl?: string; paymentExpiresAt?: string; order?: unknown } = {},
  ) {
    super(message, init);
    this.paymentUrl = init.paymentUrl;
    this.paymentExpiresAt = init.paymentExpiresAt;
    this.order = init.order;
    this.graceUntil = init.graceUntil;
    this.amountNeededMinor = init.amountNeededMinor;
    this.totalMinor = init.totalMinor;
    this.creditBalanceMinor = init.creditBalanceMinor;
    this.currency = init.currency;
  }
}
/** `403`: the key may not do this, e.g. `INSUFFICIENT_SCOPE` or `AI_APPS_DISABLED`. */
export class PermissionDeniedError extends PantechError {
  override name = "PermissionDeniedError";
}
/** `404`: no such resource in your organization. */
export class NotFoundError extends PantechError {
  override name = "NotFoundError";
}
/** `409`: the resource is in a state that does not allow this, or a name is taken. */
export class ConflictError extends PantechError {
  override name = "ConflictError";
}
/** `412 VERSION_CONFLICT`: the resource changed since you read it. Read it again and retry. */
export class PreconditionFailedError extends PantechError {
  override name = "PreconditionFailedError";
}
/** `422 VALIDATION_FAILED`: see `errors` for each invalid field. */
export class ValidationError extends PantechError {
  override name = "ValidationError";
}
/** `429`: a rate limit was hit and the retries ran out. */
export class RateLimitError extends PantechError {
  override name = "RateLimitError";
  /** Seconds the API asked to wait (`Retry-After`), when it said. */
  readonly retryAfterSeconds: number | undefined;
  constructor(message: string, init: PantechErrorInit & { retryAfterSeconds?: number } = {}) {
    super(message, init);
    this.retryAfterSeconds = init.retryAfterSeconds;
  }
}
/**
 * `410`: what you asked for existed but is gone for good, e.g.
 * `APP_CREDENTIALS_ALREADY_SHOWN`: a one-click app's password is returned once
 * and deleted as it is returned. Retrying cannot bring it back.
 */
export class GoneError extends PantechError {
  override name = "GoneError";
}
/** `5xx`: something failed on the API's side and the retries ran out. */
export class InternalServerError extends PantechError {
  override name = "InternalServerError";
}

/** The API could not be reached, or the connection dropped. */
export class APIConnectionError extends PantechError {
  override name = "APIConnectionError";
}
/** The API did not answer within the timeout. */
export class APITimeoutError extends APIConnectionError {
  override name = "APITimeoutError";
}

/** An operation the SDK waited for finished with `status: failed`. */
export class OperationFailedError extends PantechError {
  override name = "OperationFailedError";
  /** The failed operation, as `GET /operations/{id}` returned it. */
  readonly operation: unknown;
  constructor(message: string, operation: unknown, init: PantechErrorInit = {}) {
    super(message, init);
    this.operation = operation;
  }
}
/**
 * An instance, database or domain order the SDK waited for ended `failed`
 * or `payment_failed`. `code` is the order's `failure_code`.
 */
export class OrderFailedError extends PantechError {
  override name = "OrderFailedError";
  /** The failed order. */
  readonly order: unknown;
  constructor(message: string, order: unknown, init: PantechErrorInit = {}) {
    super(message, init);
    this.order = order;
  }
}
/** A cloud connection's check or a scan ended `failed`. `code` is stable; `detail` says what to do. */
export class CloudFailedError extends PantechError {
  override name = "CloudFailedError";
  /** `connection` or `scan`. */
  readonly kind: "connection" | "scan";
  /** The failed connection or scan, as the API returned it. */
  readonly resource: unknown;
  constructor(message: string, kind: "connection" | "scan", resource: unknown, init: PantechErrorInit = {}) {
    super(message, init);
    this.kind = kind;
    this.resource = resource;
  }
}
/**
 * A DNS zone or record set the SDK waited for ended `failed` (or the zone is
 * being deleted). `code` is its `failure_code`, e.g. `invalid_change` or
 * `delegation_timeout`. A failed record change leaves its last good values
 * answering.
 */
export class DNSFailedError extends PantechError {
  override name = "DNSFailedError";
  /** `zone` or `record`. */
  readonly kind: "zone" | "record";
  /** The zone or record set, as the API returned it. */
  readonly resource: unknown;
  constructor(message: string, kind: "zone" | "record", resource: unknown, init: PantechErrorInit = {}) {
    super(message, init);
    this.kind = kind;
    this.resource = resource;
  }
}
/**
 * A certificate the SDK waited for ended `failed`, `revoked` or `expired`.
 * `code` is its `failure_code` (e.g. `validation_timeout`, `caa_forbidden`),
 * or the status when it has none.
 */
export class CertificateFailedError extends PantechError {
  override name = "CertificateFailedError";
  /** The certificate, as the API returned it. */
  readonly certificate: unknown;
  constructor(message: string, certificate: unknown, init: PantechErrorInit = {}) {
    super(message, init);
    this.certificate = certificate;
  }
}
/**
 * An AI migration proposal the SDK waited for ended `failed`. `code` is its
 * `failure_code`: `round_limit`, `time_limit`, `model_unavailable`,
 * `invalid_proposal` or `interrupted`. Ask for a new proposal, or plan by hand.
 */
export class MigrationProposalFailedError extends PantechError {
  override name = "MigrationProposalFailedError";
  /** The failed proposal, as the API returned it. */
  readonly proposal: unknown;
  constructor(message: string, proposal: unknown, init: PantechErrorInit = {}) {
    super(message, init);
    this.proposal = proposal;
  }
}
/** Waiting for an operation, order or change took longer than `timeoutMs`. */
export class WaitTimeoutError extends PantechError {
  override name = "WaitTimeoutError";
}
/** A webhook delivery's `Pantech-Signature` did not verify. */
export class WebhookVerificationError extends PantechError {
  override name = "WebhookVerificationError";
}

/**
 * The problem `code`s Pantech DNS answers with, besides the platform's usual
 * ones (`VALIDATION_FAILED`, `FORBIDDEN`, `NOT_FOUND`, `IDEMPOTENCY_CONFLICT`,
 * `INSUFFICIENT_SCOPE`, `RATE_LIMITED`…).
 */
export const DNS_ERROR_CODES = [
  "DNS_UNAVAILABLE",
  "DNS_ZONE_NOT_FOUND",
  "DNS_RECORD_NOT_FOUND",
  "DNS_ZONE_LIMIT_REACHED",
  "DNS_ZONE_CREATE_LIMIT_REACHED",
  "DNS_RECORD_LIMIT_REACHED",
  "DNS_ZONE_NAME_TAKEN",
  "DNS_ZONE_ACTIVE_ELSEWHERE",
  "DNS_RECORD_EXISTS",
  "DNS_CNAME_CONFLICT",
  "DNS_RECORD_READ_ONLY",
  "DNS_ZONE_SUSPENDED",
  "DNS_ZONE_NOT_WRITABLE",
  "DNS_ZONE_IN_USE_BY_DOMAIN",
  "VERSION_CONFLICT",
  "TOO_MANY_CHANGES",
  "INVALID_ZONE_FILE",
] as const;
export type DNSErrorCode = (typeof DNS_ERROR_CODES)[number];

/** The problem `code`s of domain registration. */
export const DOMAIN_ERROR_CODES = [
  "DOMAINS_UNAVAILABLE",
  "DOMAIN_NOT_FOUND",
  "DOMAIN_ORDER_NOT_FOUND",
  "DOMAIN_LOOKUP_UNAVAILABLE",
  "TLD_NOT_SOLD",
  "DOMAIN_NOT_AVAILABLE",
  "DOMAIN_NOT_TRANSFERABLE",
  "DOMAIN_ALREADY_HELD",
  "DOMAIN_ORDER_IN_FLIGHT",
  "DOMAIN_ORDER_NOT_AWAITING_PAYMENT",
  "DOMAIN_ORDER_LIMIT_REACHED",
  "DOMAIN_NOT_CONFIGURABLE",
  "DOMAIN_LOCKED",
  "DOMAIN_ZONE_MISMATCH",
  "DOMAIN_PRIVACY_PAYMENT_REQUIRED",
  "DOMAIN_PRIVACY_NOT_SOLD",
] as const;
export type DomainErrorCode = (typeof DOMAIN_ERROR_CODES)[number];

/** The problem `code`s of the container registry. */
export const REGISTRY_ERROR_CODES = [
  "REGISTRY_UNAVAILABLE",
  "REGISTRY_NAMESPACE_NOT_SET",
  "REGISTRY_NAMESPACE_TAKEN",
  "REGISTRY_NAMESPACE_LOCKED",
  "INVALID_REGISTRY_NAMESPACE",
  "INVALID_REPOSITORY_NAME",
  "REPOSITORY_NOT_FOUND",
  "TAG_NOT_FOUND",
  "REGISTRY_TOKEN_NOT_FOUND",
  "REPOSITORY_EXISTS",
  "REPOSITORY_LIMIT_REACHED",
  "REGISTRY_STORAGE_LIMIT_REACHED",
  "REGISTRY_TOKEN_LIMIT_REACHED",
  "TAG_IMMUTABLE",
  "REPOSITORY_SUSPENDED",
] as const;
export type RegistryErrorCode = (typeof REGISTRY_ERROR_CODES)[number];

/** The problem `code`s of teams and access policies. */
export const IAM_ERROR_CODES = [
  "ACCESS_DENIED",
  "IAM_TEAM_NOT_FOUND",
  "IAM_POLICY_NOT_FOUND",
  "IAM_ATTACHMENT_NOT_FOUND",
  "IAM_TEAM_NAME_TAKEN",
  "IAM_POLICY_NAME_TAKEN",
  "IAM_TEAM_LIMIT_REACHED",
  "IAM_POLICY_LIMIT_REACHED",
  "IAM_ATTACHMENT_LIMIT_REACHED",
  "IAM_MANAGED_POLICY",
  "IAM_ADMIN_TARGET",
  "INVALID_POLICY",
  "VERSION_CONFLICT",
] as const;
export type IamErrorCode = (typeof IAM_ERROR_CODES)[number];

/** The problem `code`s of Certificate Manager. */
export const CERTIFICATE_ERROR_CODES = [
  "CERTIFICATES_UNAVAILABLE",
  "CERTIFICATE_NOT_FOUND",
  "CERTIFICATE_LIMIT_REACHED",
  "CERTIFICATE_REQUEST_LIMIT_REACHED",
  "CERTIFICATE_RATE_LIMITED",
  "CERTIFICATE_IN_USE",
  "CERTIFICATE_NOT_EXPORTABLE",
  "CERTIFICATE_NOT_ISSUED",
  "CERTIFICATE_NOT_REVOCABLE",
  "CERTIFICATE_NOT_IMPORTED",
  "CERTIFICATE_NOT_PENDING",
  "CERTIFICATE_NAMES_MISMATCH",
  "CONFLICT",
] as const;
export type CertificateErrorCode = (typeof CERTIFICATE_ERROR_CODES)[number];

/**
 * The problem `code`s of Migrate's review gate and AI migration proposals.
 * `MIGRATION_REVIEW_REQUIRED` (Pantech is reviewing the plan; its creator is
 * emailed when it is approved) and `MIGRATION_REVIEW_REJECTED` answer every
 * move from a plan held for review.
 */
export const MIGRATE_ERROR_CODES = [
  "MIGRATE_UNAVAILABLE",
  "MIGRATE_PLANNER_UNAVAILABLE",
  "MIGRATION_NOT_FOUND",
  "MIGRATION_REVIEW_REQUIRED",
  "MIGRATION_REVIEW_REJECTED",
  "MIGRATION_PROPOSAL_NOT_FOUND",
  "MIGRATION_PROPOSAL_RUNNING",
  "MIGRATION_PROPOSAL_HELD",
  "MIGRATION_PROPOSAL_NOT_APPLICABLE",
  "MIGRATION_PROPOSAL_STALE",
] as const;
export type MigrateErrorCode = (typeof MIGRATE_ERROR_CODES)[number];

/** The problem `code`s of the FOCUS billing export. */
export const BILLING_ERROR_CODES = ["INVALID_MONTH", "INVALID_FORMAT", "BILLING_UNAVAILABLE"] as const;
export type BillingErrorCode = (typeof BILLING_ERROR_CODES)[number];

/**
 * The problem `code`s of goals and their proposals, besides the platform's
 * usual ones. A proposal that cannot be approved answers `409` with
 * `PROPOSAL_STALE` (read the goal's proposals again), `PROPOSAL_EXPIRED`
 * (past its 24 hours), `PROPOSAL_ALREADY_DECIDED` or `PROPOSAL_NOT_APPROVABLE`
 * (a `new_instance` proposal is advice), `GOAL_PAUSED_BY_PANTECH` (Pantech
 * paused its goal: only Pantech support resumes it, though its proposals can
 * still be rejected) or `CONFLICT` (the proposal changed while its operation
 * was asked for: read it again). `GOAL_PLANNER_UNAVAILABLE` is only
 * `goals.draft`: everything else about goals still works.
 */
export const GOAL_ERROR_CODES = [
  "GOALS_UNAVAILABLE",
  "GOAL_LIMIT_REACHED",
  "GOAL_MODE_CREATOR_ONLY",
  "GOAL_DRAFT_INVALID",
  "GOAL_PLANNER_UNAVAILABLE",
  "GOAL_PAUSED_BY_PANTECH",
  "PROPOSAL_STALE",
  "PROPOSAL_EXPIRED",
  "PROPOSAL_ALREADY_DECIDED",
  "PROPOSAL_NOT_APPROVABLE",
  "CONFLICT",
  "IDEMPOTENCY_CONFLICT",
  "VALIDATION_FAILED",
] as const;
export type GoalErrorCode = (typeof GOAL_ERROR_CODES)[number];

/**
 * The problem `code`s of custom images and first-boot `user_data`, besides
 * the platform's usual ones. A `user_data` refusal says why it was refused,
 * never what the script held.
 */
export const IMAGE_ERROR_CODES = [
  "CUSTOM_IMAGES_NOT_ENABLED",
  "IMAGE_LIMIT_REACHED",
  "IMAGE_NOT_FOUND",
  "IMAGE_STILL_CREATING",
  "IMAGE_SOURCE_REQUIRED",
  "IMAGE_SOURCE_NOT_READY",
  "IMAGE_SOURCE_NOT_STOPPED",
  "IMAGE_SOURCE_NOT_BOOTABLE",
  "IMAGE_SOURCE_ENCRYPTED",
  "IMAGE_SOURCE_NOT_SUPPORTED",
  "IMAGE_REFERENCE_CONFLICT",
  "IMAGE_NOT_IN_REGION",
  "PLAN_TOO_SMALL_FOR_IMAGE",
  "INVALID_VISIBILITY",
  "INVALID_NAME",
  "INVALID_DESCRIPTION",
  "USER_DATA_TOO_LARGE",
  "USER_DATA_UNRECOGNISED",
  "USER_DATA_INVALID",
  "USER_DATA_NOT_SUPPORTED_FOR_IMAGE",
  "USER_DATA_UNAVAILABLE",
] as const;
export type ImageErrorCode = (typeof IMAGE_ERROR_CODES)[number];

/**
 * The problem `code`s of one-click apps. The `APP_*` codes of
 * `instances.create` that are about one field (`APP_PLAN_TOO_SMALL`,
 * `INVALID_APP_ADMIN_EMAIL` and the like) come as a `422 VALIDATION_FAILED`
 * whose `errors` entry carries the code and names the field.
 * `APP_CREDENTIALS_ALREADY_SHOWN` is a `410` ({@link GoneError}): the password
 * was shown once and deleted. `instances.app.addSubnetRules` adds
 * `SUBNET_WIDE_ACKNOWLEDGEMENT_REQUIRED` (422, field `acknowledge_subnet_wide`),
 * `APP_NOT_IN_VPC` and `APP_SERVER_NOT_ACTIVE` (409), and the subnet rule codes
 * `FIREWALL_RULES_NOT_SUPPORTED` (409) and `RULE_NUMBER_TAKEN` (422: call again).
 */
export const APP_ERROR_CODES = [
  "APPS_NOT_ENABLED",
  "APPS_UNAVAILABLE",
  "APP_NOT_FOUND",
  "INSTANCE_APP_NOT_FOUND",
  "APP_CREDENTIALS_NOT_FOR_AI_APPS",
  "APP_CREDENTIALS_ALREADY_SHOWN",
  "APP_ADMIN_ALREADY_OPEN",
  "APP_FIREWALL_NOT_MANAGED",
  "APP_USER_DATA_CONFLICT",
  "APP_IMAGE_MISMATCH",
  "APP_PLAN_TOO_SMALL",
  "APP_PUBLIC_IP_NOT_IN_VPC",
  "APP_ADMIN_EMAIL_REQUIRED",
  "INVALID_APP_ADMIN_EMAIL",
  "INVALID_APP_DOMAIN",
  "APP_DOMAIN_NOT_SUPPORTED",
  "INVALID_APP_ADMIN_ACCESS_CIDR",
  "APP_ADMIN_ACCESS_REQUIRED",
  "SUBNET_WIDE_ACKNOWLEDGEMENT_REQUIRED",
  "APP_NOT_IN_VPC",
  "APP_SERVER_NOT_ACTIVE",
  "FIREWALL_RULES_NOT_SUPPORTED",
  "RULE_NUMBER_TAKEN",
] as const;
export type AppErrorCode = (typeof APP_ERROR_CODES)[number];

/**
 * The problem `code`s of Pantech Tunnel. `TUNNELS_NOT_ENABLED` means the
 * preview is not on for your organization yet; ask support to enable it.
 * `TUNNEL_CREDENTIAL_REPLAYED` answers a retried credential creation: the
 * secret is never sent twice, so list your credentials and revoke the one
 * that was never received.
 */
export const TUNNEL_ERROR_CODES = [
  "TUNNELS_NOT_ENABLED",
  "TUNNEL_LIMIT_REACHED",
  "TUNNEL_NOT_FOUND",
  "TUNNEL_NAME_TAKEN",
  "TUNNEL_NAME_INVALID",
  "TUNNEL_NAME_BLOCKED",
  "TUNNEL_TAKEN_DOWN",
  "TUNNEL_DOMAIN_LIMIT_REACHED",
  "TUNNEL_DOMAIN_NOT_FOUND",
  "TUNNEL_DOMAIN_TAKEN",
  "TUNNEL_DOMAIN_INVALID",
  "TUNNEL_DOMAIN_CERTIFICATE_INVALID",
  "TUNNEL_DOMAIN_NOT_VERIFIED",
  "TUNNEL_CREDENTIAL_LIMIT_REACHED",
  "TUNNEL_CREDENTIAL_NOT_FOUND",
  "TUNNEL_CREDENTIAL_REPLAYED",
] as const;
export type TunnelErrorCode = (typeof TUNNEL_ERROR_CODES)[number];

/**
 * The problem `code`s of load balancers and their security settings (WAF,
 * rate limits, IP lists, country rules, trusted proxies), besides the
 * platform's usual ones.
 */
export const LOAD_BALANCER_ERROR_CODES = [
  "INVALID_NAME",
  "INVALID_ALGORITHM",
  "INVALID_PORT",
  "INVALID_CIDR",
  "TOO_MANY_CIDRS",
  "IPV6_NOT_SUPPORTED",
  "LOAD_BALANCER_NOT_CHANGEABLE",
  "LOAD_BALANCER_NOT_READY",
  "LOAD_BALANCER_SECURITY_NOT_ENABLED",
  "LOAD_BALANCER_SECURITY_NOT_SUPPORTED",
  "LOAD_BALANCER_WAF_APPLIANCE_TOO_SMALL",
  "LOAD_BALANCER_GEO_TOO_LARGE",
  "INVALID_WAF_MODE",
  "INVALID_PARANOIA_LEVEL",
  "INVALID_BODY_INSPECT_LIMIT",
  "INVALID_RULE_ID",
  "INVALID_RULE_IDS",
  "TOO_MANY_RULE_IDS",
  "TOO_MANY_EXCLUSIONS",
  "INVALID_PATH_PREFIX",
  "INVALID_RATE_LIMIT",
  "INVALID_RATE_LIMIT_WINDOW",
  "INVALID_RATE_LIMIT_KEY",
  "INVALID_RATE_LIMIT_ACTION",
  "TOO_MANY_RATE_LIMITS",
  "INVALID_COUNTRY",
  "TOO_MANY_COUNTRIES",
  "GEO_BOTH_LISTS",
  "GEO_NEEDS_WAF",
  "INVALID_TRUSTED_PROXY_PRESET",
  "INVALID_TRUSTED_PROXY_HEADER",
  "INVALID_CIDR_PRESET",
  "IP_PRESET_NOT_FOUND",
  "INVALID_ACTION",
  "INVALID_IP",
  "INVALID_TIME",
  "SECURITY_DATA_UNAVAILABLE",
] as const;
export type LoadBalancerErrorCode = (typeof LOAD_BALANCER_ERROR_CODES)[number];

/**
 * Database `code`s added with Managed Valkey: `ENGINE_FEATURE_UNSUPPORTED`
 * (the engine has no such feature, e.g. logical databases or extensions on
 * Valkey) and `INVALID_DATABASE_EVICTION_POLICY` (not one of the engine's
 * `eviction_policies`).
 */
export const DATABASE_ENGINE_ERROR_CODES = ["ENGINE_FEATURE_UNSUPPORTED", "INVALID_DATABASE_EVICTION_POLICY"] as const;
export type DatabaseEngineErrorCode = (typeof DATABASE_ENGINE_ERROR_CODES)[number];

/** The problem `code`s of price estimates, the rate card and disk offering prices. */
export const PRICING_ERROR_CODES = [
  "UNSUPPORTED_CURRENCY",
  "NOTHING_TO_PRICE",
  "TOO_MANY_LINES",
  "TOO_MANY_MACHINES",
  "INVALID_MACHINE",
  "INVALID_DATABASE",
  "INVALID_LOAD_BALANCER",
  "INVALID_CLUSTER",
  "INVALID_QUANTITY",
] as const;
export type PricingErrorCode = (typeof PRICING_ERROR_CODES)[number];

/**
 * The problem `code`s of monitoring and alerts, besides the platform's usual
 * ones. After the permission check, a call answers `402 PRO_REQUIRED`
 * (PaymentRequiredError) when the organization has never had Pantech Pro, a
 * suspension pauses it, or (for a change) Pro has lapsed (turn it on in the
 * console's Billing page), and `402 PRO_RENEWAL_REQUIRED` while Pro's renewal
 * is unpaid and in its grace days (with `graceUntil`, `amountNeededMinor`,
 * `totalMinor`, `creditBalanceMinor` and `currency`). `ALERT_RULE_EXISTS`
 * (409) is a second rule of a type; `CONFLICT` (409) a
 * rule changed at the same time (read it again); `ALERT_TEST_TOO_SOON` (429,
 * `Retry-After: 60`) a second test of a rule within a minute. A rule's invalid
 * fields come as `422 VALIDATION_FAILED` with the codes in
 * {@link ALERT_RULE_FIELD_ERROR_CODES}.
 */
export const ALERT_ERROR_CODES = [
  "PRO_REQUIRED",
  "PRO_RENEWAL_REQUIRED",
  "ALERTS_UNAVAILABLE",
  "ALERT_RULE_EXISTS",
  "ALERT_RULE_NOT_FOUND",
  "ALERT_NOT_FOUND",
  "ALERT_TEST_TOO_SOON",
  "CONFLICT",
  "VALIDATION_FAILED",
] as const;
export type AlertErrorCode = (typeof ALERT_ERROR_CODES)[number];

/**
 * The `code`s of a `422 VALIDATION_FAILED` alert rule's `errors` entries
 * (each names its `field`): `type` `REQUIRED` or `UNKNOWN_ALERT_TYPE`;
 * `parameters.<name>` `UNKNOWN_PARAMETER` or `OUT_OF_RANGE`; `parameters`
 * `NOTHING_TO_WATCH`; `channels` `NO_CHANNEL`; `channels.email_recipients`
 * `TOO_MANY_RECIPIENTS`, `INVALID_RECIPIENT` or `NOT_A_MEMBER`;
 * `cooldown_minutes` `OUT_OF_RANGE`.
 */
export const ALERT_RULE_FIELD_ERROR_CODES = [
  "REQUIRED",
  "UNKNOWN_ALERT_TYPE",
  "UNKNOWN_PARAMETER",
  "OUT_OF_RANGE",
  "NOTHING_TO_WATCH",
  "NO_CHANNEL",
  "TOO_MANY_RECIPIENTS",
  "INVALID_RECIPIENT",
  "NOT_A_MEMBER",
] as const;
export type AlertRuleFieldErrorCode = (typeof ALERT_RULE_FIELD_ERROR_CODES)[number];

/**
 * The problem `code`s of the audit log: `PRO_REQUIRED` and
 * `PRO_RENEWAL_REQUIRED` (402, see {@link ALERT_ERROR_CODES}),
 * `AUDIT_LOG_UNAVAILABLE` (503), `INVALID_QUERY` (400: a bad filter or
 * cursor), `INVALID_FILTER` (400: a bad time) and `FILTER_BY_MEMBER` (422:
 * over 1,000 members; filter by `member_id` or `kind: "action"`). A key whose
 * own policy does not name `audit_logs:Read` is refused with a `403`.
 */
export const AUDIT_LOG_ERROR_CODES = [
  "PRO_REQUIRED",
  "PRO_RENEWAL_REQUIRED",
  "AUDIT_LOG_UNAVAILABLE",
  "INVALID_QUERY",
  "INVALID_FILTER",
  "FILTER_BY_MEMBER",
] as const;
export type AuditLogErrorCode = (typeof AUDIT_LOG_ERROR_CODES)[number];

/**
 * The problem `code`s of Kubernetes cost insights: `INVALID_COST_WINDOW` and
 * `INVALID_COST_GROUP_BY` (400), `KUBERNETES_CLUSTER_NOT_FOUND` (404),
 * `KUBERNETES_COST_WINDOW_TOO_LARGE` (422: ask for a shorter window) and
 * `KUBERNETES_COSTS_UNAVAILABLE` (503: try again in a minute).
 */
export const KUBERNETES_COST_ERROR_CODES = [
  "INVALID_COST_WINDOW",
  "INVALID_COST_GROUP_BY",
  "KUBERNETES_CLUSTER_NOT_FOUND",
  "KUBERNETES_COST_WINDOW_TOO_LARGE",
  "KUBERNETES_COSTS_UNAVAILABLE",
] as const;
export type KubernetesCostErrorCode = (typeof KUBERNETES_COST_ERROR_CODES)[number];

/** True when `err` is a PantechError, and, if `code` is given, carries that code. */
export function isPantechError(
  err: unknown,
  code?:
    | DNSErrorCode
    | DomainErrorCode
    | RegistryErrorCode
    | IamErrorCode
    | CertificateErrorCode
    | MigrateErrorCode
    | BillingErrorCode
    | GoalErrorCode
    | ImageErrorCode
    | AppErrorCode
    | TunnelErrorCode
    | LoadBalancerErrorCode
    | DatabaseEngineErrorCode
    | PricingErrorCode
    | AlertErrorCode
    | AuditLogErrorCode
    | KubernetesCostErrorCode
    | (string & {}),
): err is PantechError {
  return err instanceof PantechError && (code === undefined || err.code === code);
}

const STATUS_TEXT: Record<number, string> = {
  400: "Bad request",
  401: "Unauthorized",
  402: "Payment required",
  403: "Forbidden",
  404: "Not found",
  405: "Method not allowed",
  409: "Conflict",
  410: "Gone",
  412: "Precondition failed",
  413: "Request too large",
  415: "Unsupported media type",
  422: "Validation failed",
  429: "Too many requests",
  500: "Internal server error",
  502: "Bad gateway",
  503: "Service unavailable",
  504: "Gateway timeout",
};

interface ProblemBody {
  type?: unknown;
  title?: unknown;
  code?: unknown;
  detail?: unknown;
  request_id?: unknown;
  errors?: unknown;
  grace_until?: unknown;
  amount_needed_minor?: unknown;
  total_minor?: unknown;
  credit_balance_minor?: unknown;
  currency?: unknown;
}

const str = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : undefined);
const int = (v: unknown): number | undefined => (Number.isSafeInteger(v) ? (v as number) : undefined);

function paymentFields(problem: ProblemBody | undefined): PaymentProblemFields {
  return {
    graceUntil: str(problem?.grace_until),
    amountNeededMinor: int(problem?.amount_needed_minor),
    totalMinor: int(problem?.total_minor),
    creditBalanceMinor: int(problem?.credit_balance_minor),
    currency: str(problem?.currency),
  };
}

function fieldErrors(v: unknown): FieldError[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((e): e is Record<string, unknown> => typeof e === "object" && e !== null)
    .map((e) => ({ field: String(e.field ?? ""), code: String(e.code ?? ""), message: String(e.message ?? "") }));
}

/**
 * Builds the error for a non-2xx response from its problem document. A body
 * that is not one (a proxy's HTML error page, say) is never shown: the status
 * says what happened.
 */
export function errorFromResponse(
  status: number,
  headers: Headers,
  bodyText: string,
  retryAfterSeconds?: number,
): PantechError {
  let problem: ProblemBody | undefined;
  try {
    const parsed: unknown = JSON.parse(bodyText);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) problem = parsed as ProblemBody;
  } catch {
    problem = undefined;
  }
  const code = str(problem?.code);
  const title = str(problem?.title);
  let detail = str(problem?.detail);
  const errors = fieldErrors(problem?.errors);
  const requestId = str(problem?.request_id) ?? headers.get("x-request-id") ?? undefined;
  const isProblem = code !== undefined || detail !== undefined || title !== undefined || errors.length > 0;

  if (!isProblem) {
    const text = STATUS_TEXT[status] ?? `HTTP ${status}`;
    detail =
      status >= 500
        ? `The Pantech API is temporarily unavailable (${status} ${text}). Try again in a moment.`
        : `The Pantech API refused the request (${status} ${text}).`;
  }

  let message = detail ?? title ?? STATUS_TEXT[status] ?? `HTTP ${status}`;
  const tags = [code, requestId ? `request ${requestId}` : undefined].filter(Boolean);
  if (tags.length > 0) message += ` (${tags.join(", ")})`;

  const init: PantechErrorInit = {
    status,
    code,
    title,
    detail,
    requestId,
    errors,
    type: str(problem?.type),
    headers,
  };
  switch (true) {
    case status === 400:
      return new BadRequestError(message, init);
    case status === 401:
      return new AuthenticationError(message, init);
    case status === 402:
      return new PaymentRequiredError(message, { ...init, ...paymentFields(problem) });
    case status === 403:
      return new PermissionDeniedError(message, init);
    case status === 404:
      return new NotFoundError(message, init);
    case status === 409:
      return new ConflictError(message, init);
    case status === 410:
      return new GoneError(message, init);
    case status === 412:
      return new PreconditionFailedError(message, init);
    case status === 422:
      return new ValidationError(message, init);
    case status === 429:
      return new RateLimitError(message, { ...init, retryAfterSeconds });
    case status >= 500:
      return new InternalServerError(message, init);
    default:
      return new PantechError(message, init);
  }
}
