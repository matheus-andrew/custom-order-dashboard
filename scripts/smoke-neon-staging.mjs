import { randomBytes } from "node:crypto";
import pg from "pg";

const production = process.env.LEDGER_SMOKE_PRODUCTION_BRANCH === "br-purple-bird-aob1hdt4";
const origin = production ? "http://localhost:3101" : "http://localhost:3100";
const expected = production ? "br-purple-bird-aob1hdt4" : "br-spring-feather-ao41g4go";
if (process.env.NEON_BRANCH_ID !== expected) throw new Error("Unexpected smoke test branch");
const email = "ledger-smoke-" + randomBytes(5).toString("hex") + "@example.invalid";
const password = randomBytes(24).toString("hex");
const marker = "Ledger smoke " + randomBytes(4).toString("hex");
const cookies = new Map();
const admin = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED });
await admin.connect();
let profileId;
async function request(path, init = {}) {
  const headers = new Headers(init.headers);
  headers.set("cookie", [...cookies].map(([key, value]) => key + "=" + value).join("; "));
  if (init.method === "POST") headers.set("origin", origin);
  const response = await fetch(origin + path, { ...init, headers, redirect: "manual" });
  for (const cookie of response.headers.getSetCookie()) {
    const [name, ...value] = cookie.split(";")[0].split("=");
    if (value.join("=")) cookies.set(name, value.join("="));
    else cookies.delete(name);
  }
  return response;
}
async function auth(path, body) {
  const response = await request("/api/auth/" + path, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(path + " returned " + response.status + " " + (await response.json()).code);
  console.log("Auth " + path + ":", response.status);
  return response;
}
async function action(path, values, expected) {
  const page = await request(path);
  const html = await page.text();
  const forms = html.match(/<form\b[\s\S]*?<\/form>/g) ?? [];
  const field = Object.keys(values)[0];
  const form = forms.find((value) => value.includes('name="' + field + '"'));
  const id = form?.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
  if (!page.ok || !id) throw new Error(path + " form was unavailable (HTTP " + page.status + ")");
  const data = new FormData();
  data.set(id, "");
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  const response = await request(path, { method: "POST", body: data });
  const location = response.headers.get("location");
  if (response.status !== 303 || !(expected instanceof RegExp
    ? expected.test(location ?? "") : location?.endsWith(expected))) {
    throw new Error(path + " action returned " + response.status + " " + (location?.split("?")[0] ?? ""));
  }
  console.log(path + " form redirected to " + expected);
  return location;
}
try {
  const anonymous = await request("/dashboard");
  if (!anonymous.headers.get("location")?.includes("/signin")) throw new Error("Protected route accepts anonymous requests");
  console.log("Anonymous dashboard:", anonymous.status);
  await auth("sign-up/email", { email, password, name: marker });
  await auth("sign-out", {});
  await auth("sign-in/email", { email, password });
  const session = await request("/api/auth/get-session");
  if (!(await session.json())?.user) throw new Error("Signed-in session not propagated");
  // Link only this disposable fixture. Real accounts use email verification or the import mapping.
  const { rows } = await admin.query(`
    insert into public.profiles (id, email, neon_user_id)
    select gen_random_uuid(), email, id::text from neon_auth."user" where email = $1 returning id
  `, [email]);
  profileId = rows[0].id;
  await action("/onboarding", { businessName: marker, businessType: "atelier" }, "/calendar");
  const dashboard = await request("/dashboard");
  if (!dashboard.ok || !(await dashboard.text()).includes(marker)) throw new Error("Dashboard did not load Neon business");
  console.log("Authenticated dashboard:", dashboard.status);
  await action("/clients/new", { name: marker, phone: "", email: "", notes: "" }, "/clients");
  const clients = await request("/clients");
  if (!clients.ok || !(await clients.text()).includes(marker)) throw new Error("Client not visible after write");
  const { rows: [facts] } = await admin.query(`
    select count(*)::int as clients from public.clients c join public.businesses b on b.id = c.business_id
    where b.owner_user_id = $1 and c.name = $2
  `, [profileId, marker]);
  if (facts.clients !== 1) throw new Error("Client write did not persist in Neon");
  console.log("Client created through app and read from Neon:", facts.clients);
  if (!production) {
    const { rows: [client] } = await admin.query(
      "select c.id from public.clients c join public.businesses b on b.id = c.business_id where b.owner_user_id = $1",
      [profileId],
    );
    await action("/projects/new", {
      clientId: client.id, name: marker, projectType: "Dress", status: "quoted",
      estimationMode: "manual", estimatedCostAmount: "400000", quotedAmount: "1000000",
      deadlineDate: "", notes: "", quotationPayload: "",
    }, "/projects");
    const { rows: [project] } = await admin.query(
      "select id from public.projects where client_id = $1 and name = $2 and quoted_amount = 1000000",
      [client.id, marker],
    );
    const projectId = project.id;
    const date = new Date().toISOString().slice(0, 10);
    await action("/payments/new", {
      projectId, paymentType: "deposit", amount: "300000", paidAt: date,
      paymentMethod: "transfer", notes: "", returnTo: "",
    }, "/payments");
    await action("/expenses/new", {
      projectId, category: "materials", amount: "125000", spentAt: date,
      paidTo: "Vendor", notes: "", returnTo: "",
    }, "/expenses");
    const { rows: [totals] } = await admin.query(`
      select (select sum(amount)::text from public.payments where project_id = $1) as received,
             (select sum(amount)::text from public.expenses where project_id = $1) as spent
    `, [projectId]);
    if (totals.received !== "300000" || totals.spent !== "125000") throw new Error("Unexpected cashflow totals");
    await action("/materials?createSku=1", {
      skuCode: marker, name: marker, color: "Blue", primaryUnit: "meter", widthCm: "150", notes: "",
    }, "/materials");
    const { rows: [material] } = await admin.query(
      "select m.id from public.material_items m join public.businesses b on b.id = m.business_id where b.owner_user_id = $1 and m.sku_code = $2",
      [profileId, marker],
    );
    await action("/materials?purchaseStock=1", {
      materialItemId: material.id, purchasedQuantity: "5", totalCost: "250000",
      purchasedAt: date, supplierName: "Vendor", notes: "",
    }, "/materials");
    const { rows: [stock] } = await admin.query(
      "select available_quantity::float as quantity, average_unit_cost::float as unit_cost from public.material_stock_balances where material_item_id = $1",
      [material.id],
    );
    if (stock.quantity !== 5 || stock.unit_cost !== 50000) throw new Error("Unexpected stock balance");
    console.log("Neon stock purchase:", stock);
    for (const path of ["/projects/" + projectId, "/reports", "/materials", "/settings"]) {
      const page = await request(path);
      if (!page.ok) throw new Error(path + " returned " + page.status);
      console.log(path + ":", page.status);
    }
    console.log("Neon project cashflow:", totals);
  }
  await auth("sign-out", {});
  const after = await request("/dashboard");
  if (!after.headers.get("location")?.includes("/signin")) throw new Error("Sign-out retained access");
} finally {
  if (profileId) {
    await admin.query("delete from public.businesses where owner_user_id = $1", [profileId]);
    await admin.query("delete from public.profiles where id = $1", [profileId]);
  }
  const { rows } = await admin.query('select id from neon_auth."user" where email = $1', [email]);
  if (rows.length) console.log("Disposable staging Auth user ID for CLI cleanup:", rows[0].id);
  await admin.end();
}
