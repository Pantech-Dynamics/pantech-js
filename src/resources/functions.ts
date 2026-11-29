import type { RequestOptions } from "../client.js";
import type { DeployFunctionSettings } from "../models.gen.js";
import { APIResource } from "../resource.js";
import type { BodyOf as B, ItemOf as I, ListParams as L, ListAllParams as LA, ResponseOf as R } from "../types.js";
import { path } from "../util.js";

/** The most a zipped deploy may be (250 MiB unpacked). */
export const FUNCTION_ZIP_MAX_BYTES = 25 * 1024 * 1024;

/**
 * Serverless functions: code that runs on each request to its own URL
 * (`https://<random>.fn.pantechdynamics.com`), on a schedule, or when invoked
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

  /** Creates a key. Its secret, `key`, is in this response only. */
  create(functionId: string, body: B<"createFunctionKey">, options?: RequestOptions): Promise<R<"createFunctionKey">> {
    return this._post(path`/functions/${functionId}/keys`, body, options);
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
