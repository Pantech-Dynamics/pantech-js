// What you can buy, and what it costs.

import type { RequestOptions } from "../client.js";
import { APIResource } from "../resource.js";
import type {
  BodyOf as B,
  ItemOf as I,
  ListParams as L,
  ListAllParams as LA,
  QueryOf as Q,
  ResponseOf as R,
} from "../types.js";
import { path } from "../util.js";

export class Regions extends APIResource {
  list(params: L<"listRegions"> = {}, options?: RequestOptions): Promise<R<"listRegions">> {
    return this._get("/regions", params, options);
  }

  listAll(params: LA<"listRegions"> = {}, options?: RequestOptions): AsyncGenerator<I<"listRegions">> {
    return this._listAll("/regions", params, options);
  }
}

export class Plans extends APIResource {
  list(params: L<"listPlans"> = {}, options?: RequestOptions): Promise<R<"listPlans">> {
    return this._get("/plans", params, options);
  }

  listAll(params: LA<"listPlans"> = {}, options?: RequestOptions): AsyncGenerator<I<"listPlans">> {
    return this._listAll("/plans", params, options);
  }
}

/**
 * Operating system images, and your own custom images. Pass
 * `visibility: "private"` to list only your custom images, or `"public"`
 * for Pantech's.
 */
export class Images extends APIResource {
  list(params: L<"listImages"> = {}, options?: RequestOptions): Promise<R<"listImages">> {
    return this._get("/images", params, options);
  }

  listAll(params: LA<"listImages"> = {}, options?: RequestOptions): AsyncGenerator<I<"listImages">> {
    return this._listAll("/images", params, options);
  }

  /** One image: a public one by id, or one of your custom images with its `status` and size. */
  get(imageId: string, options?: RequestOptions): Promise<R<"getImage">> {
    return this._get(path`/images/${imageId}`, undefined, options);
  }

  /**
   * Makes a private custom image from a **stopped** instance's main disk or
   * from a snapshot of one, so new instances can start from it
   * (`instances.create({ image_id })`). Remove secrets and machine-specific
   * files from the server first: everyone who can launch the image gets a
   * copy of its disk. Returns an operation; follow it with
   * `client.operations.wait(op)`, then the image's `status` turns `available`.
   * Refused with `403 CUSTOM_IMAGES_NOT_ENABLED` until custom images are
   * enabled for your organization.
   */
  create(body: B<"createImage">, options?: RequestOptions): Promise<R<"createImage">> {
    return this._post("/images", body, options);
  }

  /** Renames a custom image or changes its description. */
  update(imageId: string, body: B<"updateImage">, options?: RequestOptions): Promise<R<"updateImage">> {
    return this._patch(path`/images/${imageId}`, body, options);
  }

  /**
   * Deletes a custom image; billing for it stops at once. Instances started
   * from it keep running. An image still being created cannot be deleted
   * (`409 IMAGE_STILL_CREATING`).
   */
  delete(imageId: string, options?: RequestOptions): Promise<R<"deleteImage">> {
    return this._delete(path`/images/${imageId}`, options);
  }
}

/**
 * One-click apps: ready-to-use software (a blog, a database admin panel and
 * the like) installed on a new instance at first boot. Pick one here, then
 * pass its `slug` as `app_slug` to `instances.create`, and follow the install
 * with `instances.app.get`.
 */
export class Apps extends APIResource {
  list(params: L<"listApps"> = {}, options?: RequestOptions): Promise<R<"listApps">> {
    return this._get("/apps", params, options);
  }

  listAll(params: LA<"listApps"> = {}, options?: RequestOptions): AsyncGenerator<I<"listApps">> {
    return this._listAll("/apps", params, options);
  }

  /** One app: its plan minimums, ports, admin mode and the settings it takes. */
  get(slug: string, options?: RequestOptions): Promise<R<"getApp">> {
    return this._get(path`/apps/${slug}`, undefined, options);
  }
}

/**
 * Managed address ranges, such as `cloudflare`, that a load balancer's
 * security settings and a security group rule's `source_preset` can name.
 * Pantech keeps them up to date, so you never copy ranges by hand.
 */
export class IpPresets extends APIResource {
  /** A preset's current CIDRs, where they come from and when they last changed. */
  get(preset: string, options?: RequestOptions): Promise<R<"getIpPreset">> {
    return this._get(path`/ip-presets/${preset}`, undefined, options);
  }
}

export class DiskOfferings extends APIResource {
  list(params: L<"listDiskOfferings"> = {}, options?: RequestOptions): Promise<R<"listDiskOfferings">> {
    return this._get("/disk-offerings", params, options);
  }

  listAll(params: LA<"listDiskOfferings"> = {}, options?: RequestOptions): AsyncGenerator<I<"listDiskOfferings">> {
    return this._listAll("/disk-offerings", params, options);
  }

  /** What a volume of this offering costs. */
  quote(slug: string, params: Q<"quoteDiskOffering"> = {}, options?: RequestOptions): Promise<R<"quoteDiskOffering">> {
    return this._get(path`/disk-offerings/${slug}/quote`, params, options);
  }
}

export class DatabaseEngines extends APIResource {
  list(params: L<"listDatabaseEngines"> = {}, options?: RequestOptions): Promise<R<"listDatabaseEngines">> {
    return this._get("/database-engines", params, options);
  }

  listAll(params: LA<"listDatabaseEngines"> = {}, options?: RequestOptions): AsyncGenerator<I<"listDatabaseEngines">> {
    return this._listAll("/database-engines", params, options);
  }
}

export class KubernetesVersions extends APIResource {
  /** The Kubernetes versions a new cluster can run, and the zones that offer high availability. */
  list(params: Q<"listKubernetesVersions"> = {}, options?: RequestOptions): Promise<R<"listKubernetesVersions">> {
    return this._get("/kubernetes-versions", params, options);
  }
}

export class Pricing extends APIResource {
  /**
   * Prices a set of instances, volumes, databases, Kubernetes clusters, load
   * balancers, object storage, functions, DNS zones and public IPs, with VAT
   * when `include_vat` is set. Changes nothing.
   */
  estimate(body: B<"estimatePricing">, options?: RequestOptions): Promise<R<"estimatePricing">> {
    return this._post("/pricing/estimate", body, options);
  }

  /** Every price Pantech charges, in naira and US dollars: the rate card the estimate and your invoices use. */
  rateCard(options?: RequestOptions): Promise<R<"getRateCard">> {
    return this._get("/pricing/rate-card", undefined, options);
  }
}
