// Named model types. Most are generated (models.gen.ts); the ones below
// widen a schema with fields the API sends that the vendored spec may not
// describe yet.
import type { components } from "./types.gen.js";

export type * from "./models.gen.js";

type SpecMe = components["schemas"]["Me"];

/** The kind of API key: a standard key, or one handed to an AI app when it was connected. */
export type APIKeyKind = "standard" | "ai_app";

/** A scope an API key can hold. `delete` is only ever held by AI app keys, together with `write`. */
export type APIKeyScope = "read" | "write" | "delete";

/** `GET /me`: the API key making the call. */
export type Me = Omit<SpecMe, "api_key"> & {
  api_key: Omit<SpecMe["api_key"], "scopes"> & {
    scopes: APIKeyScope[];
    /** `standard`, or `ai_app` for a key handed to an AI app. */
    kind?: APIKeyKind;
    /** The AI app's name, e.g. "Research assistant"; null for a standard key. */
    client_name?: string | null;
  };
};

/** An instance's dynamic IP configuration, current address and recent changes. */
export type DynamicIp = components["schemas"]["AddressRotation"];

/** One recorded change of an instance's dynamic IP. */
export type DynamicIpEvent = components["schemas"]["AddressRotationEvent"];

/** Body of `instances.dynamicIp.set`: turns on or changes an instance's dynamic IP. */
export type PutDynamicIpRequest = components["schemas"]["PutAddressRotationRequest"];

/** What a goal asks for. */
export type GoalKind = components["schemas"]["Goal"]["kind"];

/** Whether a goal's changes need a person: `ask_every_change`, `allow_low_risk` or `allow_all`. */
export type GoalApprovalMode = components["schemas"]["Goal"]["approval_mode"];

/** A goal proposal's state, from `open` to `done`, `failed`, `rejected`, `expired` or `stale`. */
export type GoalProposalState = components["schemas"]["GoalProposal"]["state"];

/** The change a goal proposal makes; `new_instance` is advice and cannot be approved. */
export type GoalProposalChange = components["schemas"]["GoalProposal"]["change"];

/** The kind of resource a resource map node is. */
export type ResourceMapNodeKind = components["schemas"]["ResourceMapNode"]["kind"];

/** How two resource map nodes are linked. */
export type ResourceMapEdgeKind = components["schemas"]["ResourceMapEdge"]["kind"];

/** How a Valkey database makes room when its data reaches the memory limit; `noeviction` (the default) keeps every key. */
export type DatabaseEvictionPolicy = NonNullable<components["schemas"]["Database"]["eviction_policy"]>;

/** Whether an image is Pantech's (`public`) or your organization's own custom image (`private`). */
export type ImageVisibility = NonNullable<components["schemas"]["Image"]["visibility"]>;
