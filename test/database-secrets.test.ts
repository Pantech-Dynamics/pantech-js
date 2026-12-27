import { inspect } from "node:util";
import { describe, expect, it } from "vitest";
import { json, mockClient } from "./helpers.ts";

const PASSWORD = "Db-generated-Pw-7Kq2";
const TOKEN = "pdt_temporary_login_token_value";
const FN_KEY = "pfk_function_key_secret_value";

function hidden(value: object, secret: string): void {
  expect(JSON.stringify(value)).not.toContain(secret);
  expect(inspect(value, { depth: 5 })).not.toContain(secret);
  expect(Object.keys(value)).not.toContain(secret);
}

describe("generated database secrets are readable but never printed", () => {
  it("databases.create hides the generated admin password", async () => {
    const { client } = mockClient(() =>
      json(202, {
        order_id: "ord_1",
        database_id: "db_1",
        admin_username: "dbadmin",
        password_returned: true,
        password: PASSWORD,
      }),
    );
    const order = await client.databases.create({ name: "orders", engine: "postgres" } as never);
    expect(order.password).toBe(PASSWORD);
    expect(order.admin_username).toBe("dbadmin");
    expect(Object.keys(order)).not.toContain("password");
    hidden(order, PASSWORD);
  });

  it("databases.resetPassword and createReplica hide the password", async () => {
    const { client } = mockClient(() =>
      json(202, { operation_id: "op_1", password_returned: true, password: PASSWORD }),
    );
    const reset = await client.databases.resetPassword("db_1");
    expect(reset.password).toBe(PASSWORD);
    hidden(reset, PASSWORD);
    const replica = await client.databases.createReplica("db_1", { name: "r1" } as never);
    expect(replica.password).toBe(PASSWORD);
    hidden(replica, PASSWORD);
  });

  it("databases.createTemporaryLogin hides the token", async () => {
    const { client } = mockClient(() =>
      json(200, { login: "iam_app", token: TOKEN, database_user: "app", expires_at: "2026-12-27T10:15:00Z" }),
    );
    const login = await client.databases.createTemporaryLogin("db_1", { database_user: "app" } as never);
    expect(login.token).toBe(TOKEN);
    expect(login.login).toBe("iam_app");
    hidden(login, TOKEN);
  });

  it("functions.keys.create hides the key", async () => {
    const { client } = mockClient(() => json(201, { id: "fk_1", name: "ci", hint: "pfk_…alue", key: FN_KEY }));
    const created = await client.functions.keys.create("fn_1", { name: "ci" } as never);
    expect(created.key).toBe(FN_KEY);
    hidden(created, FN_KEY);
  });
});
