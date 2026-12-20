// Cloudflare Pages Function: /api/waitlist
// POST  { email, products: ["nero","ghostwall","social","founders"] }  -> saves the signup to the WAITLIST KV namespace
// GET   ?format=csv|json&product=nero                         -> exports the list (requires header: Authorization: Bearer <ADMIN_TOKEN>)
//
// One list serves every product. Each signup records which products the person asked about.
// Signing up again with the same email adds the new products to the ones already saved.
//
// Bindings (set in Cloudflare dashboard > your Pages project > Settings):
//   WAITLIST     KV namespace binding
//   ADMIN_TOKEN  environment variable (secret) used to export the list
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID  optional secrets: send a Telegram alert for each new signup.
//                Alerts never include the person's email address. Leave them unset to turn alerts off.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// "founders" = people who reserved a Founding Member spot on /founders.
const PRODUCTS = ["nero", "ghostwall", "social", "founders"];
// Signups from before products existed were all for GHOSTWALL_x.
const LEGACY_PRODUCTS = ["ghostwall"];

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function cleanProducts(value) {
  const raw = Array.isArray(value) ? value : String(value || "").split(",");
  const picked = raw.map((v) => String(v).trim().toLowerCase());
  return PRODUCTS.filter((p) => picked.includes(p));
}

const productsOf = (row) => (Array.isArray(row.products) ? row.products : LEGACY_PRODUCTS);

/* ---------- Telegram alerts ---------- */
const LABELS = { nero: "Project Nero", ghostwall: "GHOSTWALL_x", social: "Social", founders: "Founding Members" };

// Count saved signups, for everyone ("all") or one product. Only used the first time a counter is needed.
async function countSaved(env, name) {
  let n = 0, cursor;
  do {
    const page = await env.WAITLIST.list({ prefix: "email:", cursor });
    for (const k of page.keys) {
      const v = await env.WAITLIST.get(k.name);
      if (!v) continue;
      if (name === "all") { n++; continue; }
      try { if (productsOf(JSON.parse(v)).includes(name)) n++; } catch {}
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return n;
}

// Call after the signup is saved. Returns the new running total.
async function bump(env, name) {
  const key = `count:${name}`;
  const saved = parseInt((await env.WAITLIST.get(key)) || "", 10);
  const n = Number.isNaN(saved) ? await countSaved(env, name) : saved + 1;
  await env.WAITLIST.put(key, String(n));
  return n;
}

async function alert(env, added, isNew) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID || !added.length) return;
  try {
    const lines = [];
    if (added.includes("founders")) lines.push(`🐾 New founder reservation: #${await bump(env, "founders")} of 250`);
    const others = added.filter((p) => p !== "founders").map((p) => LABELS[p] || p);
    if (others.length) lines.push(`${isNew ? "New waitlist signup" : "Waitlist update"}: ${others.join(", ")}`);
    if (isNew) lines.push(`Total on the list: ${await bump(env, "all")}`);
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: lines.join("\n") }),
    });
    if (!res.ok) console.log("Telegram alert failed:", res.status, await res.text());
  } catch (err) {
    console.log("Telegram alert failed:", err);
  }
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.WAITLIST) {
    return json({ error: "The waitlist isn't set up yet. Please try again later." }, 503);
  }

  let data = {};
  const type = request.headers.get("Content-Type") || "";
  try {
    if (type.includes("application/json")) {
      data = await request.json();
    } else {
      const fd = await request.formData();
      data = Object.fromEntries(fd);
      data.products = fd.getAll("products");
    }
  } catch {
    return json({ error: "That request couldn't be read. Refresh the page and try again." }, 400);
  }

  // Honeypot: real people never fill the hidden "company" field.
  if (data.company) return json({ ok: true });

  const email = String(data.email || "").trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) {
    return json({ error: "Enter a full email address, like you@example.com." }, 400);
  }

  const products = cleanProducts(data.products);
  if (!products.length) {
    return json({ error: "Pick at least one product to hear about." }, 400);
  }

  // Basic rate limit: 5 signups per IP per hour.
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const rateKey = `rate:${ip}`;
  const hits = parseInt((await env.WAITLIST.get(rateKey)) || "0", 10);
  if (hits >= 5) {
    return json({ error: "Too many signups from this connection. Try again in an hour." }, 429);
  }
  await env.WAITLIST.put(rateKey, String(hits + 1), { expirationTtl: 3600 });

  const key = `email:${email}`;
  const existing = await env.WAITLIST.get(key);
  if (existing) {
    let row;
    try { row = JSON.parse(existing); } catch { row = { email }; }
    const merged = PRODUCTS.filter((p) => productsOf(row).includes(p) || products.includes(p));
    await env.WAITLIST.put(key, JSON.stringify({ ...row, products: merged, updated: new Date().toISOString() }));
    const added = merged.filter((p) => !productsOf(row).includes(p));
    waitUntil(alert(env, added, false));
    return json({ ok: true, already: true, added, products: merged });
  }

  await env.WAITLIST.put(
    key,
    JSON.stringify({
      email,
      products,
      joined: new Date().toISOString(),
      country: request.cf?.country || null,
      source: new URL(request.url).hostname,
    })
  );

  waitUntil(alert(env, products, true));
  return json({ ok: true, added: products, products });
}

export async function onRequestGet({ request, env }) {
  const auth = request.headers.get("Authorization") || "";
  if (!env.ADMIN_TOKEN || auth !== `Bearer ${env.ADMIN_TOKEN}`) {
    return json({ error: "Not authorized." }, 401);
  }
  if (!env.WAITLIST) return json({ error: "WAITLIST binding is missing." }, 503);

  let rows = [];
  let cursor;
  do {
    const page = await env.WAITLIST.list({ prefix: "email:", cursor });
    for (const k of page.keys) {
      const v = await env.WAITLIST.get(k.name);
      if (!v) continue;
      const row = JSON.parse(v);
      rows.push({ ...row, products: productsOf(row) });
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  const params = new URL(request.url).searchParams;
  const only = params.get("product");
  if (only) rows = rows.filter((r) => r.products.includes(only));
  rows.sort((a, b) => String(a.joined).localeCompare(String(b.joined)));

  if (params.get("format") === "json") return json({ count: rows.length, signups: rows });

  const esc = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const csv = ["email,products,joined,country,source"]
    .concat(rows.map((r) => [r.email, r.products.join(" "), r.joined, r.country, r.source].map(esc).join(",")))
    .join("\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="lazarai-waitlist.csv"',
      "Cache-Control": "no-store",
    },
  });
}
