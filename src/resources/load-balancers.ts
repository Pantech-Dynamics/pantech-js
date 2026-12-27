import type { RequestOptions } from "../client.js";
import { APIResource } from "../resource.js";
import type { BodyOf as B, ItemOf as I, ListParams as L, ListAllParams as LA, ResponseOf as R } from "../types.js";
import { path } from "../util.js";

/**
 * Spread traffic on one public port across several instances in a private
 * network. An `https` appliance load balancer can also run a web application
 * firewall and rate limits (`setSecurity`).
 */
export class LoadBalancers extends APIResource {
  list(params: L<"listLoadBalancers"> = {}, options?: RequestOptions): Promise<R<"listLoadBalancers">> {
    return this._get("/load-balancers", params, options);
  }

  listAll(params: LA<"listLoadBalancers"> = {}, options?: RequestOptions): AsyncGenerator<I<"listLoadBalancers">> {
    return this._listAll("/load-balancers", params, options);
  }

  create(body: B<"createLoadBalancer">, options?: RequestOptions): Promise<R<"createLoadBalancer">> {
    return this._post("/load-balancers", body, options);
  }

  get(loadBalancerId: string, options?: RequestOptions): Promise<R<"getLoadBalancer">> {
    return this._get(path`/load-balancers/${loadBalancerId}`, undefined, options);
  }

  update(
    loadBalancerId: string,
    body: B<"updateLoadBalancer">,
    options?: RequestOptions,
  ): Promise<R<"updateLoadBalancer">> {
    return this._patch(path`/load-balancers/${loadBalancerId}`, body, options);
  }

  delete(loadBalancerId: string, options?: RequestOptions): Promise<R<"deleteLoadBalancer">> {
    return this._delete(path`/load-balancers/${loadBalancerId}`, options);
  }

  /**
   * Replaces an `https` appliance load balancer's security settings: the web
   * application firewall (WAF), rate limits, IP allow and deny lists, country
   * rules, trusted proxies (such as Cloudflare) and managed source ranges.
   * Send the whole configuration: anything left out is switched off.
   *
   * Start the WAF in `detect` mode, read `listWafEvents` for false positives,
   * add `exclusions` for them, then switch to `block`. Returns an operation
   * (its `operation_id` is empty when nothing changed). Refused with
   * `403 LOAD_BALANCER_SECURITY_NOT_ENABLED` until load balancer security is
   * enabled for your organization.
   */
  setSecurity(
    loadBalancerId: string,
    body: B<"setLoadBalancerSecurity">,
    options?: RequestOptions,
  ): Promise<R<"setLoadBalancerSecurity">> {
    return this._put(path`/load-balancers/${loadBalancerId}/security`, body, options);
  }

  /**
   * The WAF rules matched on this load balancer's requests, newest first,
   * kept for 7 days. Events hold your visitors' addresses and request URLs,
   * so this needs a `write` key and the `load_balancers:ReadWafEvents`
   * permission.
   */
  listWafEvents(
    loadBalancerId: string,
    params: L<"listLoadBalancerWafEvents"> = {},
    options?: RequestOptions,
  ): Promise<R<"listLoadBalancerWafEvents">> {
    return this._get(path`/load-balancers/${loadBalancerId}/waf-events`, params, options);
  }

  /** Every WAF event, following `next_cursor`. */
  listAllWafEvents(
    loadBalancerId: string,
    params: LA<"listLoadBalancerWafEvents"> = {},
    options?: RequestOptions,
  ): AsyncGenerator<I<"listLoadBalancerWafEvents">> {
    return this._listAll(path`/load-balancers/${loadBalancerId}/waf-events`, params, options);
  }
}
