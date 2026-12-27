// The client: auth, an Idempotency-Key on every write, timeouts, and retries
// the way the API's conventions ask. Every resource method goes through
// Pantech.request.

import { APIConnectionError, APITimeoutError, errorFromResponse, PantechError } from "./errors.js";
import { Billing } from "./resources/billing.js";
import {
  Apps,
  DatabaseEngines,
  DiskOfferings,
  Images,
  IpPresets,
  KubernetesVersions,
  Plans,
  Pricing,
  Regions,
} from "./resources/catalog.js";
import { Certificates } from "./resources/certificates.js";
import { DatabaseEncryptionKeys, DatabaseOrders, DatabaseParameterGroups, Databases } from "./resources/databases.js";
import { DNS } from "./resources/dns.js";
import { Domains } from "./resources/domains.js";
import { Functions } from "./resources/functions.js";
import { Goals } from "./resources/goals.js";
import { IAM } from "./resources/iam.js";
import { InstanceOrders, Instances } from "./resources/instances.js";
import { Kubernetes } from "./resources/kubernetes.js";
import { LoadBalancers } from "./resources/load-balancers.js";
import { MeResource } from "./resources/me.js";
import { Migrate } from "./resources/migrate.js";
import { Networks } from "./resources/networks.js";
import { Buckets, ObjectStorage } from "./resources/object-storage.js";
import { Operations } from "./resources/operations.js";
import { PublicIps } from "./resources/public-ips.js";
import { Registry } from "./resources/registry.js";
import { ResourceMapResource } from "./resources/resource-map.js";
import { SecurityGroups } from "./resources/security-groups.js";
import { Snapshots } from "./resources/snapshots.js";
import { SshKeys } from "./resources/ssh-keys.js";
import { Tunnels } from "./resources/tunnels.js";
import { Usage } from "./resources/usage.js";
import { Volumes } from "./resources/volumes.js";
import { Webhooks } from "./resources/webhooks.js";
import { readEnv, sleep, uuid } from "./util.js";
import { VERSION } from "./version.js";

export const DEFAULT_BASE_URL = "https://api.pantechdynamics.com/public/v1";
const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_RETRIES = 3;
const MAX_RETRY_AFTER_MS = 60_000;

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

export interface ClientOptions {
  /** A Pantech API key (`PAN_…`). Defaults to the `PANTECH_API_KEY` environment variable. */
  apiKey?: string;
  /**
   * The API's base URL, including `/public/v1`. Defaults to the
   * `PANTECH_API_URL` environment variable, else production.
   */
  baseURL?: string;
  /** How many times a failed request is retried. Default 3. */
  maxRetries?: number;
  /** Milliseconds to wait for each attempt before giving up on it. Default 60000. */
  timeout?: number;
  /** A fetch implementation. Defaults to the global `fetch`. */
  fetch?: Fetch;
  /** Headers sent with every request. */
  defaultHeaders?: Record<string, string>;
  /** Replaces the `User-Agent` header (`pantech-js/<version>`). Ignored by browsers. */
  userAgent?: string;
}

/** Per-call options, accepted as the last argument of every method. */
export interface RequestOptions {
  /** Cancels the call, including any retries and waits. */
  signal?: AbortSignal;
  /** Overrides the client's per-attempt timeout, in milliseconds. */
  timeout?: number;
  /** Overrides the client's retry count. */
  maxRetries?: number;
  /**
   * The `Idempotency-Key` for a write. One is generated when left out. Reuse
   * a key only to retry the very same change. The API requires one on POST,
   * PUT and PATCH and treats it as optional on DELETE; the SDK still sends
   * one on every DELETE, so a retry after a lost answer is answered from the
   * first attempt instead of from the resource's new state.
   */
  idempotencyKey?: string;
  /** Extra headers for this call. */
  headers?: Record<string, string>;
}

export type HTTPMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * A raw request payload, sent without JSON serialization: bytes, text, or a
 * FormData for a multipart upload (fetch sets its boundary).
 */
export type BinaryBody = Uint8Array | ArrayBuffer | Blob | string | FormData;

/** A low-level request, for endpoints you want to call directly. */
export interface APIRequest {
  method: HTTPMethod;
  /** Relative to the base URL, e.g. `/instances`. */
  path: string;
  /** Query parameters; undefined and null values are left out, arrays repeat. */
  query?: object;
  /** Sent as JSON. */
  body?: unknown;
  /**
   * Sent as raw bytes without JSON serialization. Defaults to
   * `Content-Type: application/octet-stream` unless the caller supplies a
   * custom `Content-Type` header.
   */
  rawBody?: BinaryBody;
  /**
   * Sends a write once. For endpoints the API does not replay by
   * Idempotency-Key, where a retry after a lost answer would act twice. A
   * `429` is still retried: it is refused before anything runs.
   */
  noRetry?: boolean;
  /**
   * Sends no `Idempotency-Key`, for a POST that changes nothing and takes
   * none (`goals.draft`). Retries are still made.
   */
  noIdempotencyKey?: boolean;
  /** How to read a successful response. Default `json`; `text` for a zone file; `arrayBuffer` for binary downloads. */
  responseType?: "json" | "arrayBuffer" | "text" | "response";
}

const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);

const ACCEPT: Record<NonNullable<APIRequest["responseType"]>, string> = {
  json: "application/json",
  arrayBuffer: "application/octet-stream",
  text: "text/dns, text/plain;q=0.9",
  response: "application/json",
};

/** The Pantech Dynamics public API client. */
export class Pantech {
  readonly baseURL: string;
  readonly maxRetries: number;
  readonly timeout: number;
  // Private fields are invisible to console.log and JSON.stringify, so the
  // key cannot leak through a logged client.
  readonly #apiKey: string;
  readonly #fetch: Fetch;
  readonly #headers: Record<string, string>;

  /** `GET` and `DELETE /me`: the API key making the call. */
  readonly me: MeResource;
  /** Credit, credit purchases and receipts. */
  readonly billing: Billing;
  readonly regions: Regions;
  readonly plans: Plans;
  /** Operating system images, and your own custom images made from a server or snapshot. */
  readonly images: Images;
  /** One-click apps to install on a new instance (`app_slug` in `instances.create`). */
  readonly apps: Apps;
  /** Managed address ranges, such as `cloudflare`, for load balancer security and security group rules. */
  readonly ipPresets: IpPresets;
  readonly diskOfferings: DiskOfferings;
  readonly databaseEngines: DatabaseEngines;
  readonly kubernetesVersions: KubernetesVersions;
  readonly pricing: Pricing;
  readonly usage: Usage;
  /** Every resource on one map: what each costs this month and how they connect. */
  readonly resourceMap: ResourceMapResource;
  /** Goals: say what you want, and approve the changes Pantech proposes. */
  readonly goals: Goals;
  readonly instances: Instances;
  readonly instanceOrders: InstanceOrders;
  /** VPC networks, with their subnets and firewall rules. */
  readonly networks: Networks;
  /** Public IPs, with their port forwarding rules. */
  readonly publicIps: PublicIps;
  readonly loadBalancers: LoadBalancers;
  /** Managed Kubernetes clusters, with node pools and add-ons. */
  readonly kubernetes: Kubernetes;
  readonly securityGroups: SecurityGroups;
  readonly volumes: Volumes;
  readonly snapshots: Snapshots;
  readonly databases: Databases;
  readonly databaseOrders: DatabaseOrders;
  /** Parameter groups: named sets of engine settings for databases. */
  readonly databaseParameterGroups: DatabaseParameterGroups;
  /** Your own disk encryption keys for encrypted databases. */
  readonly databaseEncryptionKeys: DatabaseEncryptionKeys;
  readonly sshKeys: SshKeys;
  readonly webhooks: Webhooks;
  /** Move from another cloud: connections, scans and migration plans. */
  readonly migrate: Migrate;
  /** Pantech DNS: hosted zones and their records, on Pantech's own name servers. */
  readonly dns: DNS;
  /** Domains: search, register, transfer in, renew and configure. */
  readonly domains: Domains;
  /** The private container registry: namespace, repositories, tags and registry tokens. */
  readonly registry: Registry;
  /** Serverless functions: code on its own URL, deploys, versions, keys, invoke, logs, metrics and schedules. */
  readonly functions: Functions;
  /** Teams and access policies: who may do what, on which resources. */
  readonly iam: IAM;
  /** TLS certificates Pantech issues and renews, or ones you import. */
  readonly certificates: Certificates;
  /** S3-compatible object storage: status, usage and access keys. */
  readonly objectStorage: ObjectStorage;
  /** Object storage buckets, objects, multipart uploads and bucket rules. */
  readonly buckets: Buckets;
  /** Pantech Tunnel: a public HTTPS address for a service on your own machine. */
  readonly tunnels: Tunnels;
  readonly operations: Operations;

  constructor(options: ClientOptions = {}) {
    const apiKey = options.apiKey ?? readEnv("PANTECH_API_KEY");
    if (!apiKey) {
      throw new PantechError(
        "No Pantech API key. Pass `apiKey` or set PANTECH_API_KEY. Create a key in the console under Organization › API keys.",
      );
    }
    this.#apiKey = apiKey;
    this.baseURL = (options.baseURL ?? readEnv("PANTECH_API_URL") ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;
    // Looked up per call, so a fetch replaced after construction is used.
    this.#fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
    this.#headers = {
      ...options.defaultHeaders,
      "User-Agent": options.userAgent ?? `pantech-js/${VERSION}`,
    };

    this.me = new MeResource(this);
    this.billing = new Billing(this);
    this.regions = new Regions(this);
    this.plans = new Plans(this);
    this.images = new Images(this);
    this.apps = new Apps(this);
    this.ipPresets = new IpPresets(this);
    this.diskOfferings = new DiskOfferings(this);
    this.databaseEngines = new DatabaseEngines(this);
    this.kubernetesVersions = new KubernetesVersions(this);
    this.pricing = new Pricing(this);
    this.usage = new Usage(this);
    this.resourceMap = new ResourceMapResource(this);
    this.goals = new Goals(this);
    this.operations = new Operations(this);
    this.instances = new Instances(this);
    this.instanceOrders = new InstanceOrders(this);
    this.networks = new Networks(this);
    this.publicIps = new PublicIps(this);
    this.loadBalancers = new LoadBalancers(this);
    this.kubernetes = new Kubernetes(this);
    this.securityGroups = new SecurityGroups(this);
    this.volumes = new Volumes(this);
    this.snapshots = new Snapshots(this);
    this.databases = new Databases(this);
    this.databaseOrders = new DatabaseOrders(this);
    this.databaseParameterGroups = new DatabaseParameterGroups(this);
    this.databaseEncryptionKeys = new DatabaseEncryptionKeys(this);
    this.sshKeys = new SshKeys(this);
    this.webhooks = new Webhooks(this);
    this.migrate = new Migrate(this);
    this.dns = new DNS(this);
    this.domains = new Domains(this);
    this.registry = new Registry(this);
    this.functions = new Functions(this);
    this.iam = new IAM(this);
    this.certificates = new Certificates(this);
    this.objectStorage = new ObjectStorage(this);
    this.buckets = new Buckets(this);
    this.tunnels = new Tunnels(this);
  }

  /**
   * Sends one request and returns its decoded body (undefined for an empty
   * one). A write carries an Idempotency-Key, reused by every retry, so a
   * change cannot happen twice.
   */
  async request<T = unknown>(req: APIRequest, options: RequestOptions = {}): Promise<T> {
    const url = this.baseURL + req.path + queryString(req.query);
    const isWrite = req.method !== "GET";
    const headers: Record<string, string> = {
      ...this.#headers,
      Accept: ACCEPT[req.responseType ?? "json"],
      ...options.headers,
      Authorization: `Bearer ${this.#apiKey}`,
    };
    let payload: BodyInit | undefined;
    if (req.rawBody !== undefined) {
      payload = req.rawBody as BodyInit;
      if (!(req.rawBody instanceof FormData) && !hasHeader(headers, "content-type")) {
        headers["Content-Type"] = "application/octet-stream";
      }
    } else if (req.body !== undefined) {
      payload = JSON.stringify(req.body);
      headers["Content-Type"] = "application/json";
    }
    if (isWrite && !req.noIdempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey ?? uuid();

    const maxRetries = options.maxRetries ?? this.maxRetries;
    const timeout = options.timeout ?? this.timeout;
    const signal = options.signal;

    for (let attempt = 0; ; attempt++) {
      const canRetry = attempt < maxRetries;
      const attemptSignal = linkSignal(signal, timeout);
      let res: Response;
      try {
        res = await this.#fetch(url, { method: req.method, headers, body: payload, signal: attemptSignal.signal });
      } catch (err) {
        attemptSignal.done();
        if (signal?.aborted) throw signal.reason;
        const error = connectionError(err, attemptSignal.timedOut(), isWrite);
        if (canRetry && !req.noRetry) {
          await sleep(backoff(attempt), signal);
          continue;
        }
        throw error;
      }

      if (res.ok) {
        try {
          return (await readBody(res, req.responseType)) as T;
        } catch (err) {
          if (signal?.aborted) throw signal.reason;
          if (err instanceof PantechError) throw err;
          throw connectionError(err, attemptSignal.timedOut(), isWrite);
        } finally {
          if (req.responseType !== "response") attemptSignal.done();
          else attemptSignal.stopTimer();
        }
      }

      let text = "";
      try {
        text = await res.text();
      } catch {
        text = "";
      } finally {
        attemptSignal.done();
      }
      const retryAfter = parseRetryAfter(res.headers.get("retry-after"));
      // A Retry-After longer than MAX_RETRY_AFTER_MS (a daily bound, such as
      // goal drafts) is not slept through: a sooner retry would only be
      // refused again, so the error, with its retryAfter, is thrown at once.
      const tooLong = retryAfter !== undefined && retryAfter > MAX_RETRY_AFTER_MS;
      if (canRetry && !tooLong && RETRY_STATUSES.has(res.status) && (!req.noRetry || res.status === 429)) {
        await sleep(retryAfter ?? backoff(attempt), signal);
        continue;
      }
      throw errorFromResponse(
        res.status,
        res.headers,
        text,
        retryAfter === undefined ? undefined : Math.ceil(retryAfter / 1000),
      );
    }
  }
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
  return Object.keys(headers).some((key) => key.toLowerCase() === name);
}

function queryString(query: object | undefined): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    for (const v of Array.isArray(value) ? value : [value]) params.append(key, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

async function readBody(res: Response, type: APIRequest["responseType"]): Promise<unknown> {
  if (type === "response") return res;
  if (type === "arrayBuffer") return res.arrayBuffer();
  if (type === "text") return res.text();
  const text = await res.text();
  if (res.status === 204 || text === "") return undefined;
  try {
    return JSON.parse(text);
  } catch (cause) {
    throw new PantechError("The Pantech API sent a response that is not valid JSON.", {
      status: res.status,
      requestId: res.headers.get("x-request-id") ?? undefined,
      headers: res.headers,
      cause,
    });
  }
}

/** 0.5 s, 1 s, 2 s, 4 s… up to 8 s, less up to a quarter at random so clients spread out. */
function backoff(attempt: number): number {
  const base = Math.min(500 * 2 ** attempt, 8_000);
  return base * (1 - Math.random() * 0.25);
}

/** `Retry-After` in milliseconds: seconds, or an HTTP date. */
function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(value);
  if (!Number.isNaN(date)) return Math.max(0, date - Date.now());
  return undefined;
}

function connectionError(cause: unknown, timedOut: boolean, isWrite: boolean): APIConnectionError {
  const maybeApplied = isWrite
    ? " The change may still have gone through: check before trying again, and retry with the same idempotencyKey."
    : " Try again in a moment.";
  if (timedOut) return new APITimeoutError(`The Pantech API did not answer in time.${maybeApplied}`, { cause });
  return new APIConnectionError(
    isWrite
      ? `The connection to the Pantech API failed.${maybeApplied}`
      : "Could not reach the Pantech API. Check the network connection and try again.",
    { cause },
  );
}

/** An AbortSignal that fires on the caller's signal or after `timeout` ms. */
function linkSignal(parent: AbortSignal | undefined, timeout: number) {
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort(parent?.reason);
  if (parent?.aborted) controller.abort(parent.reason);
  else parent?.addEventListener("abort", onAbort, { once: true });
  const timer =
    timeout > 0 && Number.isFinite(timeout)
      ? setTimeout(() => {
          timedOut = true;
          controller.abort(new APITimeoutError("The Pantech API did not answer in time."));
        }, timeout)
      : undefined;
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    /** For a streamed body: the timeout covers the headers only. */
    stopTimer: () => clearTimeout(timer),
    done: () => {
      clearTimeout(timer);
      parent?.removeEventListener("abort", onAbort);
    },
  };
}
