import type { RequestOptions } from "../client.js";
import type { DeployFunctionSettings } from "../models.gen.js";
import { APIResource, hideSecrets } from "../resource.js";
import type { BodyOf as B, ItemOf as I, ListParams as L, ListAllParams as LA, ResponseOf as R } from "../types.js";
import { path } from "../util.js";

/** The most a zipped deploy may be (250 MiB unpacked). */
export const FUNCTION_ZIP_MAX_BYTES = 25 * 1024 * 1024;

/**
 * Serverless functions: code that runs on each request to its own URL
 * (`https://<name>-<project code>.fn.pantechdynamics.com`, with `default_url`
 * as a second address), on a schedule, or when invoked
 * here. Create a function, then deploy a version of its code; each deploy is
 * a new numbered version, and an earlier one can be served again with
 * `versions.activate`.
 */
export class Functions extends APIResource {
  /** A function's versions, and rolling back to one. */
  readonly versions: FunctionVersions = new FunctionVersions(this._client);
  /** Keys callers send to a function that requires one. */
  readonly keys: FunctionKeys = new FunctionKeys(this._client);
  /** A function's calls of the last 7 days, with what each printed. */
  readonly invocations: FunctionInvocations = new FunctionInvocations(this._client);
  /** Calls, errors, durations and cold starts over a period. */
  readonly metrics: FunctionMetricsResource = new FunctionMetricsResource(this._client);
  /** Cron and rate schedules that call a function. */
  readonly schedules: FunctionSchedules = new FunctionSchedules(this._client);
  /** Events handed to a function to run later, with retries. */
  readonly asyncInvocations: FunctionAsyncInvocations = new FunctionAsyncInvocations(this._client);
  /** Secrets every function of the organization gets as environment variables, without a deploy. */
  readonly secrets: FunctionSecrets = new FunctionSecrets(this._client);

  list(options?: RequestOptions): Promise<R<"listFunctions">> {
    return this._get("/functions", undefined, options);
  }

  /** Creates a function and gives it its URL. It serves nothing until its first deploy succeeds. `auth` defaults to `key`. */
  create(body: B<"createFunction">, options?: RequestOptions): Promise<R<"createFunction">> {
    return this._post("/functions", body, options);
  }

  get(functionId: string, options?: RequestOptions): Promise<R<"getFunction">> {
    return this._get(path`/functions/${functionId}`, undefined, options);
  }

  /** Changes who may call the function (`auth`) or how many calls run at once (`max_concurrency`, 1 to 50). */
  update(functionId: string, body: B<"updateFunction">, options?: RequestOptions): Promise<R<"updateFunction">> {
    return this._patch(path`/functions/${functionId}`, body, options);
  }

  /** Deletes the function and every version of it; its URL stops answering. */
  delete(functionId: string, options?: RequestOptions): Promise<R<"deleteFunction">> {
    return this._delete(path`/functions/${functionId}`, options);
  }

  /**
   * Builds a new version from one inline file (at most 256 KiB). It starts
   * `building` and serves once its build succeeds; the version serving keeps
   * serving until then. Variables marked `secret` are stored encrypted and
   * never returned.
   */
  deploy(functionId: string, body: B<"deployFunction">, options?: RequestOptions): Promise<R<"deployFunction">> {
    return this._post(path`/functions/${functionId}/deploy`, body, options);
  }

  /**
   * Builds a new version that runs the serving version's code with new
   * settings, such as environment variables or memory (`reuse_code`). Keep a
   * secret without sending it again with `{ name, value: "", secret: true, keep: true }`.
   */
  deploySettings(
    functionId: string,
    settings: DeployFunctionSettings,
    options?: RequestOptions,
  ): Promise<R<"deployFunction">> {
    return this._post(path`/functions/${functionId}/deploy`, { ...settings, reuse_code: true }, options);
  }

  /**
   * Builds a new version from a zip of a folder (at most 25 MiB, 250 MiB
   * unpacked), sent as multipart. With a `package.json` or
   * `requirements.txt` the dependencies are installed at build.
   */
  deployZip(
    functionId: string,
    settings: DeployFunctionSettings,
    zip: Blob | Uint8Array | ArrayBuffer,
    options?: RequestOptions,
  ): Promise<R<"deployFunction">> {
    const blob = zip instanceof Blob ? zip : new Blob([zip as BlobPart], { type: "application/zip" });
    if (blob.size === 0 || blob.size > FUNCTION_ZIP_MAX_BYTES) {
      return Promise.reject(new RangeError(`A function zip must be 1 byte to 25 MiB, not ${blob.size} bytes.`));
    }
    const form = new FormData();
    // The API reads the spec part first, then the code.
    form.append("spec", JSON.stringify(settings));
    form.append("code", blob, "code.zip");
    return this._request("POST", path`/functions/${functionId}/deploy`, { rawBody: form }, options);
  }

  /**
   * Runs the function once with `event` (any JSON value) and waits for its
   * handler, up to 60 s. Billed and logged like a call to its URL. Not
   * retried: each call runs the function.
   */
  invoke(functionId: string, event: unknown, options?: RequestOptions): Promise<R<"invokeFunction">> {
    return this._post(path`/functions/${functionId}/invocations`, event ?? null, options, { noRetry: true });
  }
}

/** An async invoke's options: retries (0 to 2, default 2) and maximum age (60 to 21600 seconds, default 6 hours). */
export interface InvokeAsyncParams {
  max_retries?: number;
  max_event_age_seconds?: number;
}

export class FunctionAsyncInvocations extends APIResource {
  /**
   * Hands the function `event` (any JSON value, at most 256 KiB) and returns at
   * once with the queued invocation; the function runs it shortly. A failed
   * handler is retried after 1 and 2 minutes; a failure for good, or an expiry,
   * is the `function.async_invocation_failed` webhook event. Retried with the
   * same Idempotency-Key, so a retry returns the same invocation.
   */
  create(
    functionId: string,
    event: unknown,
    params: InvokeAsyncParams = {},
    options?: RequestOptions,
  ): Promise<R<"invokeFunctionAsync">> {
    return this._request(
      "POST",
      path`/functions/${functionId}/async-invocations`,
      { query: params, body: event ?? null },
      options,
    );
  }

  /** One async invocation: status, attempts and the last attempt's outcome. */
  get(functionId: string, invocationId: string, options?: RequestOptions): Promise<R<"getFunctionAsyncInvocation">> {
    return this._get(path`/functions/${functionId}/async-invocations/${invocationId}`, undefined, options);
  }

  /** Async invocations, newest first, filtered by `status`. Finished ones are kept 7 days. */
  list(
    functionId: string,
    params: L<"listFunctionAsyncInvocations"> = {},
    options?: RequestOptions,
  ): Promise<R<"listFunctionAsyncInvocations">> {
    return this._get(path`/functions/${functionId}/async-invocations`, params, options);
  }

  listAll(
    functionId: string,
    params: LA<"listFunctionAsyncInvocations"> = {},
    options?: RequestOptions,
  ): AsyncGenerator<I<"listFunctionAsyncInvocations">> {
    return this._listAll(path`/functions/${functionId}/async-invocations`, params, options);
  }
}

export class FunctionVersions extends APIResource {
  /** Every version, newest first. */
  list(functionId: string, options?: RequestOptions): Promise<R<"listFunctionVersions">> {
    return this._get(path`/functions/${functionId}/versions`, undefined, options);
  }

  /** Serves an earlier ready version at once, rebuilding nothing. */
  activate(functionId: string, number: number, options?: RequestOptions): Promise<R<"activateFunctionVersion">> {
    return this._post(path`/functions/${functionId}/versions/${String(number)}/activate`, undefined, options);
  }
}

export class FunctionKeys extends APIResource {
  list(functionId: string, options?: RequestOptions): Promise<R<"listFunctionKeys">> {
    return this._get(path`/functions/${functionId}/keys`, undefined, options);
  }

  /**
   * Creates a key. Its secret, `key`, is in this response only. `key` is
   * non-enumerable: `created.key` reads it, but console.log and
   * JSON.stringify leave it out.
   */
  async create(
    functionId: string,
    body: B<"createFunctionKey">,
    options?: RequestOptions,
  ): Promise<R<"createFunctionKey">> {
    return hideSecrets(await this._post<R<"createFunctionKey">>(path`/functions/${functionId}/keys`, body, options));
  }

  /** Revokes a key; callers using it are refused at once. */
  revoke(functionId: string, keyId: string, options?: RequestOptions): Promise<R<"revokeFunctionKey">> {
    return this._delete(path`/functions/${functionId}/keys/${keyId}`, options);
  }
}

export class FunctionInvocations extends APIResource {
  /** Calls, newest first, filtered by `outcome`, text (`q`), `request_id` or time. Needs the write scope: logs hold whatever the code printed. */
  list(
    functionId: string,
    params: L<"listFunctionInvocations"> = {},
    options?: RequestOptions,
  ): Promise<R<"listFunctionInvocations">> {
    return this._get(path`/functions/${functionId}/invocations`, params, options);
  }

  listAll(
    functionId: string,
    params: LA<"listFunctionInvocations"> = {},
    options?: RequestOptions,
  ): AsyncGenerator<I<"listFunctionInvocations">> {
    return this._listAll(path`/functions/${functionId}/invocations`, params, options);
  }

  /** One call with every line it printed. */
  get(functionId: string, requestId: string, options?: RequestOptions): Promise<R<"getFunctionInvocation">> {
    return this._get(path`/functions/${functionId}/invocations/${requestId}`, undefined, options);
  }
}

export class FunctionMetricsResource extends APIResource {
  /** `period`: `1h`, `6h`, `24h` (the default), `7d` or `14d`. */
  get(
    functionId: string,
    params: L<"getFunctionMetrics"> = {},
    options?: RequestOptions,
  ): Promise<R<"getFunctionMetrics">> {
    return this._get(path`/functions/${functionId}/metrics`, params, options);
  }
}

export class FunctionSchedules extends APIResource {
  list(functionId: string, options?: RequestOptions): Promise<R<"listFunctionSchedules">> {
    return this._get(path`/functions/${functionId}/schedules`, undefined, options);
  }

  /** Adds a schedule (at most 10): five-field cron, `@daily`-style, or `rate(5 minutes)`, read in `time_zone` (UTC by default). */
  create(
    functionId: string,
    body: B<"createFunctionSchedule">,
    options?: RequestOptions,
  ): Promise<R<"createFunctionSchedule">> {
    return this._post(path`/functions/${functionId}/schedules`, body, options);
  }

  /** Changes a schedule; `state: "paused"` stops it firing, `"active"` resumes it. */
  update(
    functionId: string,
    scheduleId: string,
    body: B<"updateFunctionSchedule">,
    options?: RequestOptions,
  ): Promise<R<"updateFunctionSchedule">> {
    return this._patch(path`/functions/${functionId}/schedules/${scheduleId}`, body, options);
  }

  /** Deletes a schedule; it stops calling the function. */
  delete(functionId: string, scheduleId: string, options?: RequestOptions): Promise<R<"deleteFunctionSchedule">> {
    return this._delete(path`/functions/${functionId}/schedules/${scheduleId}`, options);
  }
}

/**
 * Function secrets: environment variables every function of the organization
 * gets, changed without a deploy (running copies restart within about a
 * minute). A function's own variable of the same name wins. Values are never
 * returned: a secret is listed by name with a digest of its value.
 */
export class FunctionSecrets extends APIResource {
  list(options?: RequestOptions): Promise<R<"listFunctionSecrets">> {
    return this._get("/function-secrets", undefined, options);
  }

  /** Adds or replaces the secrets sent, all or none (at most 100, 4 KiB each, 32 KiB in all). Returns every secret. */
  set(secrets: B<"setFunctionSecrets">["secrets"], options?: RequestOptions): Promise<R<"setFunctionSecrets">> {
    return this._put("/function-secrets", { secrets }, options);
  }

  /** Removes one secret; functions stop getting it within about a minute. */
  delete(name: string, options?: RequestOptions): Promise<R<"deleteFunctionSecret">> {
    return this._delete(path`/function-secrets/${name}`, options);
  }
}
