// Launches an instance with a one-click app, waits for it, and stores the
// app's admin password the one time the API shows it.
//
//   PANTECH_API_KEY=PAN_… node examples/one-click-app.ts wordpress blog-1 key_… owner@example.com [password-file]
//
// The password is returned once and deleted as it is returned: it is written
// to password-file (default app-password.txt, readable by you alone), never
// printed. Change it inside the app afterwards. An AI app's key cannot read
// it.
import { writeFileSync } from "node:fs";
import { isPantechError, Pantech } from "@pantechdynamic/sdk";

const [appSlug, name, sshKeyId, adminEmail, passwordFile = "app-password.txt"] = process.argv.slice(2);
if (!appSlug || !name || !sshKeyId || !adminEmail) {
  console.error("Usage: node examples/one-click-app.ts <app-slug> <name> <ssh-key-id> <admin-email> [password-file]");
  process.exit(2);
}

const client = new Pantech();

try {
  const app = await client.apps.get(appSlug);
  console.log(`${app.name}: needs at least the ${app.min_plan_slug} plan`);

  const order = await client.instances.create({
    name,
    plan_slug: app.min_plan_slug,
    ssh_key_id: sshKeyId,
    app_slug: app.slug,
    app_settings: app.admin_email_required ? { admin_email: adminEmail } : {},
  });
  const done = await client.instanceOrders.wait(order);
  const instanceId = done.instance_id;
  if (!instanceId) throw new Error("The order finished without an instance.");

  const installed = await client.instances.app.get(instanceId);
  console.log(`Installing (about ${installed.install_minutes} minutes); it will answer at ${installed.url}`);

  if (installed.password_available) {
    const creds = await client.instances.app.revealCredentials(instanceId);
    writeFileSync(passwordFile, `${creds.username}\n${creds.password}\n`, { mode: 0o600 });
    console.log(`Admin login written to ${passwordFile}. Change the password in the app.`);
  } else if (installed.admin_mode === "first_visitor") {
    console.log("Open the admin page now and create your account; it answers only your address.");
    console.log(`Then open it to everyone: client.instances.app.openAdmin("${instanceId}")`);
  }
} catch (err) {
  if (!isPantechError(err)) throw err;
  const field = err.errors[0];
  if (field) console.error(`${field.field} ${field.code}: ${field.message}`);
  else console.error(`${err.status ?? ""} ${err.code ?? ""}: ${err.detail ?? err.message}`);
  process.exitCode = 1;
}
