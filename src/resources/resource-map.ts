import type { RequestOptions } from "../client.js";
import { APIResource } from "../resource.js";
import type { ResponseOf as R } from "../types.js";

/** Everything your organization runs on one map: what each resource costs this month and how they connect. */
export class ResourceMapResource extends APIResource {
  /**
   * Every resource (`nodes`), what each has cost this calendar month so far
   * (`monthly_cost`, null without `billing:Read` or when billing could not
   * answer in time), and how they connect (`edges`): `configured` links from
   * the resources' own settings, and `measured` `traffic` between two of your
   * instances over the last 24 hours, with the bytes sent each way. Kinds the
   * key's member may not read are left out; kinds that could not be read in
   * time are named in `partial`: call again for the rest.
   */
  get(options?: RequestOptions): Promise<R<"getResourceMap">> {
    return this._get("/resource-map", undefined, options);
  }
}
