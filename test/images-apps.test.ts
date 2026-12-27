import { inspect } from "node:util";
import { describe, expect, it } from "vitest";
import {
  APP_ERROR_CODES,
  ConflictError,
  GoneError,
  IMAGE_ERROR_CODES,
  InternalServerError,
  isPantechError,
  NotFoundError,
  PermissionDeniedError,
  ValidationError,
} from "../src/index.ts";
import { json, mockClient, problem } from "./helpers.ts";

const PASSWORD = "Xr7-very-secret-Pw";
const USER_DATA = "#cloud-config\nruncmd:\n  - echo TOPSECRETTOKEN > /etc/app.env\n";

describe("images (custom images)", () => {
  it("creates, reads, updates and deletes a custom image", async () => {
    const { client, calls } = mockClient((c) =>
      c.method === "GET" || c.method === "PATCH"
        ? json(200, { id: "img_1", name: "web-golden", visibility: "private", status: "available" })
        : json(202, { operation_id: "op_1", resource_id: "img_1", status: "pending" }),
    );
    const op = await client.images.create({ name: "web-golden", source: { instance_id: "vm_1" } });
    expect(op.operation_id).toBe("op_1");
    await client.images.get("img_1");
    await client.images.update("img_1", { description: "Ubuntu with nginx" });
    await client.images.delete("img_1");
    expect(calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
      "POST /public/v1/images",
      "GET /public/v1/images/img_1",
      "PATCH /public/v1/images/img_1",
      "DELETE /public/v1/images/img_1",
    ]);
    expect(calls[0]?.body).toEqual({ name: "web-golden", source: { instance_id: "vm_1" } });
    expect(calls[2]?.body).toEqual({ description: "Ubuntu with nginx" });
  });

  it("filters the image list by visibility", async () => {
    const { client, calls } = mockClient(() => json(200, { data: [], next_cursor: null }));
    await client.images.list({ visibility: "private" });
    expect(calls[0]?.url.searchParams.get("visibility")).toBe("private");
  });

  it("types the custom image refusals", async () => {
    const { client } = mockClient((c) => {
      if (c.method === "POST") return problem(403, "CUSTOM_IMAGES_NOT_ENABLED", "Custom images are not enabled.");
      if (c.method === "DELETE") return problem(409, "IMAGE_STILL_CREATING", "Wait until it is available.");
      return problem(404, "IMAGE_NOT_FOUND", "No such image.");
    });
    const off = await client.images.create({ name: "x", source: { snapshot_id: "snap_1" } }).catch((e) => e);
    expect(off).toBeInstanceOf(PermissionDeniedError);
    expect(isPantechError(off, "CUSTOM_IMAGES_NOT_ENABLED")).toBe(true);
    const busy = await client.images.delete("img_1").catch((e) => e);
    expect(busy).toBeInstanceOf(ConflictError);
    expect(busy.code).toBe("IMAGE_STILL_CREATING");
    const missing = await client.images.get("img_other_org").catch((e) => e);
    expect(missing).toBeInstanceOf(NotFoundError);
    for (const err of [off, busy, missing]) expect(IMAGE_ERROR_CODES).toContain(err.code);
  });
});

describe("instances with a custom image and user_data", () => {
  it("sends image_id and user_data", async () => {
    const { client, calls } = mockClient(() => json(202, { order_id: "ord_1" }));
    await client.instances.create({
      name: "web-1",
      plan_slug: "s-2vcpu-4gb",
      image_id: "img_1",
      ssh_key_id: "key_1",
      user_data: USER_DATA,
    });
    expect(calls[0]?.body).toMatchObject({ image_id: "img_1", user_data: USER_DATA });
    await client.instances.rebuild("vm_1", { image_id: "img_1", user_data: USER_DATA });
    expect(calls[1]?.body).toEqual({ image_id: "img_1", user_data: USER_DATA });
  });

  it("decodes a user_data refusal without echoing the script", async () => {
    const { client } = mockClient(() =>
      problem(422, "USER_DATA_TOO_LARGE", "user_data is larger than 64 KiB; send a smaller script."),
    );
    const err = await client.instances
      .create({ name: "web-1", plan_slug: "s-2vcpu-4gb", image_slug: "ubuntu-24-04", user_data: USER_DATA })
      .catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.code).toBe("USER_DATA_TOO_LARGE");
    expect(IMAGE_ERROR_CODES).toContain(err.code);
    expect(String(err.message)).not.toContain("TOPSECRETTOKEN");
    expect(inspect(err)).not.toContain("TOPSECRETTOKEN");
  });
});

describe("apps (one-click apps)", () => {
  it("lists and reads apps", async () => {
    const { client, calls } = mockClient((c) =>
      c.url.pathname.endsWith("/apps")
        ? json(200, { data: [{ slug: "wordpress" }], next_cursor: null })
        : json(200, { slug: "wordpress" }),
    );
    expect((await client.apps.list()).data[0]?.slug).toBe("wordpress");
    expect((await client.apps.get("wordpress")).slug).toBe("wordpress");
    expect(calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
      "GET /public/v1/apps",
      "GET /public/v1/apps/wordpress",
    ]);
  });

  it("types APPS_NOT_ENABLED and APP_NOT_FOUND", async () => {
    const { client } = mockClient((c) =>
      c.url.pathname.endsWith("/apps")
        ? problem(403, "APPS_NOT_ENABLED", "One-click apps are not enabled.")
        : problem(404, "APP_NOT_FOUND", "No app with this slug."),
    );
    const off = await client.apps.list().catch((e) => e);
    expect(off).toBeInstanceOf(PermissionDeniedError);
    expect(off.code).toBe("APPS_NOT_ENABLED");
    const missing = await client.apps.get("nope").catch((e) => e);
    expect(missing).toBeInstanceOf(NotFoundError);
    expect(APP_ERROR_CODES).toContain(missing.code);
  });

  it("creates an instance with an app and decodes a field-level app error", async () => {
    const { client, calls } = mockClient(() =>
      problem(422, "VALIDATION_FAILED", "One or more fields are invalid.", {
        errors: [{ field: "plan_slug", code: "APP_PLAN_TOO_SMALL", message: "is smaller than this app needs" }],
      }),
    );
    const err = await client.instances
      .create({
        name: "blog",
        plan_slug: "s-1vcpu-1gb",
        ssh_key_id: "key_1",
        app_slug: "wordpress",
        app_settings: { admin_email: "owner@example.com", domain: "blog.example.com" },
      })
      .catch((e) => e);
    expect(calls[0]?.body).toMatchObject({ app_slug: "wordpress", app_settings: { admin_email: "owner@example.com" } });
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.errors).toEqual([
      { field: "plan_slug", code: "APP_PLAN_TOO_SMALL", message: "is smaller than this app needs" },
    ]);
    expect(APP_ERROR_CODES).toContain(err.errors[0].code);
  });
});

describe("instances.app", () => {
  it("reads an instance's app and opens its admin page", async () => {
    const { client, calls } = mockClient(() =>
      json(200, { instance_id: "vm_1", app_slug: "wordpress", admin_open: true }),
    );
    await client.instances.app.get("vm_1");
    await client.instances.app.openAdmin("vm_1");
    expect(calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
      "GET /public/v1/instances/vm_1/app",
      "POST /public/v1/instances/vm_1/app/open-admin",
    ]);
    expect(calls[1]?.headers.get("idempotency-key")).toBeTruthy();
  });

  it("reveals the password once: no Idempotency-Key, never logged", async () => {
    const { client, calls } = mockClient(() =>
      json(200, { username: "admin", password: PASSWORD, url: "https://203.0.113.10/wp-admin" }),
    );
    const creds = await client.instances.app.revealCredentials("vm_1");
    expect(creds.password).toBe(PASSWORD);
    expect(creds.username).toBe("admin");
    expect(JSON.stringify(creds)).not.toContain(PASSWORD);
    expect(inspect(creds)).not.toContain(PASSWORD);
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("POST /public/v1/instances/vm_1/app/credentials");
    expect(calls[0]?.headers.has("idempotency-key")).toBe(false);
  });

  it("never retries the reveal, whatever the failure", async () => {
    for (const status of [500, 502, 503, 504]) {
      const { client, calls } = mockClient(() => json(status, { code: "APPS_UNAVAILABLE", detail: "Try later." }), {
        maxRetries: 3,
      });
      await expect(client.instances.app.revealCredentials("vm_1")).rejects.toBeInstanceOf(InternalServerError);
      expect(calls).toHaveLength(1);
    }
    const { client, calls } = mockClient(
      () => {
        throw new TypeError("fetch failed");
      },
      { maxRetries: 3 },
    );
    await expect(client.instances.app.revealCredentials("vm_1")).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });

  it("types a second reveal as GoneError", async () => {
    const { client } = mockClient(() =>
      problem(410, "APP_CREDENTIALS_ALREADY_SHOWN", "The password was already shown."),
    );
    const err = await client.instances.app.revealCredentials("vm_1").catch((e) => e);
    expect(err).toBeInstanceOf(GoneError);
    expect(err.status).toBe(410);
    expect(isPantechError(err, "APP_CREDENTIALS_ALREADY_SHOWN")).toBe(true);
  });

  it("types the refusal for an AI app's key, and for an instance without an app", async () => {
    const { client } = mockClient((c) =>
      c.method === "POST"
        ? problem(403, "APP_CREDENTIALS_NOT_FOR_AI_APPS", "An AI app's key cannot read app passwords.")
        : problem(404, "INSTANCE_APP_NOT_FOUND", "This instance was not created with a one-click app."),
    );
    const denied = await client.instances.app.revealCredentials("vm_1").catch((e) => e);
    expect(denied).toBeInstanceOf(PermissionDeniedError);
    expect(denied.code).toBe("APP_CREDENTIALS_NOT_FOR_AI_APPS");
    const none = await client.instances.app.get("vm_1").catch((e) => e);
    expect(none).toBeInstanceOf(NotFoundError);
    expect(none.code).toBe("INSTANCE_APP_NOT_FOUND");
  });

  it("reads a VPC app's required subnet rules", async () => {
    const vpcApp = {
      instance_id: "vm_2",
      app_slug: "wordpress",
      firewall_managed: false,
      subnet_id: "sub_1",
      subnet_access: "not_configured",
      required_subnet_rules: [
        {
          number: 5000,
          direction: "ingress",
          protocol: "tcp",
          port_start: 443,
          port_end: 443,
          source: "0.0.0.0/0",
          action: "allow",
          purpose: "Web",
          present: false,
        },
      ],
      added_subnet_rule_ids: [],
    };
    const { client } = mockClient(() => json(200, vpcApp));
    const app = await client.instances.app.get("vm_2");
    expect(app.subnet_access).toBe("not_configured");
    const missing = (app.required_subnet_rules ?? []).filter((r) => !r.present);
    expect(missing.map((r) => `${r.port_start}/${r.protocol} ${r.source} #${r.number}`)).toEqual([
      "443/tcp 0.0.0.0/0 #5000",
    ]);
    expect(app.added_subnet_rule_ids).toEqual([]);
  });

  it("adds a VPC app's subnet rules only with an explicit acknowledgement", async () => {
    const { client, calls } = mockClient((c) =>
      (c.body as { acknowledge_subnet_wide?: unknown })?.acknowledge_subnet_wide === true
        ? json(200, { instance_id: "vm_2", subnet_access: "configured_by_customer", added_subnet_rule_ids: ["fwr_9"] })
        : problem(422, "VALIDATION_FAILED", "Confirm the subnet-wide effect.", {
            errors: [
              { field: "acknowledge_subnet_wide", code: "SUBNET_WIDE_ACKNOWLEDGEMENT_REQUIRED", message: "send true" },
            ],
          }),
    );
    const app = await client.instances.app.addSubnetRules("vm_2", { acknowledge_subnet_wide: true });
    expect(app.subnet_access).toBe("configured_by_customer");
    expect(app.added_subnet_rule_ids).toEqual(["fwr_9"]);
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("POST /public/v1/instances/vm_2/app/subnet-rules");
    expect(calls[0]?.body).toEqual({ acknowledge_subnet_wide: true });
    expect(calls[0]?.headers.get("idempotency-key")).toBeTruthy();

    // false is sent as written and refused by the API: nothing is assumed.
    const err = await client.instances.app.addSubnetRules("vm_2", { acknowledge_subnet_wide: false }).catch((e) => e);
    expect(calls[1]?.body).toEqual({ acknowledge_subnet_wide: false });
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.errors[0].code).toBe("SUBNET_WIDE_ACKNOWLEDGEMENT_REQUIRED");
    expect(APP_ERROR_CODES).toContain(err.errors[0].code);
  });

  it("types the subnet rule refusals", async () => {
    for (const [status, code] of [
      [409, "APP_NOT_IN_VPC"],
      [409, "APP_SERVER_NOT_ACTIVE"],
      [409, "FIREWALL_RULES_NOT_SUPPORTED"],
      [422, "RULE_NUMBER_TAKEN"],
    ] as const) {
      const { client } = mockClient(() => problem(status, code, "Refused."));
      const err = await client.instances.app.addSubnetRules("vm_2", { acknowledge_subnet_wide: true }).catch((e) => e);
      expect(err).toBeInstanceOf(status === 409 ? ConflictError : ValidationError);
      expect(isPantechError(err, code)).toBe(true);
      expect(APP_ERROR_CODES).toContain(code);
    }
  });

  it("types APP_FIREWALL_NOT_MANAGED", async () => {
    const { client } = mockClient(() => problem(409, "APP_FIREWALL_NOT_MANAGED", "Open the port in your firewall."));
    const err = await client.instances.app.openAdmin("vm_1").catch((e) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect(err.code).toBe("APP_FIREWALL_NOT_MANAGED");
  });
});
