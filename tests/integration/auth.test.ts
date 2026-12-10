import { ensureAdminRole } from "@/server/modules/accounts/admin-role";
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";

import { auth } from "@/lib/auth";
import { db } from "./helpers";

const email = `it-auth-${crypto.randomUUID()}@example.test`;
const password = "integration-pass-123";

after(async () => {
  await db.user.deleteMany({ where: { email } });
  await db.$disconnect();
});

describe("email/password accounts", () => {
  it("signs up, then signs in with the same credentials", async () => {
    const created = await auth.api.signUpEmail({
      body: { email, password, name: "Integration" },
    });
    assert.equal(created.user.email, email);

    const signedIn = await auth.api.signInEmail({ body: { email, password } });
    assert.equal(signedIn.user.id, created.user.id);
  });

  it("limits the name at sign-up and exposes no raw update-user endpoint (SEC-02)", async () => {
    await assert.rejects(auth.api.signUpEmail({ body: { email: `long-${email}`, password, name: "A".repeat(51) } }));
    const signedIn = await auth.api.signInEmail({ body: { email, password }, returnHeaders: true });
    const cookie = signedIn.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const res = await auth.handler(
      new Request("http://localhost:3000/api/auth/update-user", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000", cookie },
        body: JSON.stringify({ image: "https://evil.example/x.gif" }),
      }),
    );
    assert.equal(res.status, 404);
    assert.equal((await db.user.findUniqueOrThrow({ where: { email } })).image, null);
  });

  it("limits sign-in attempts per email in the database (SEC-05)", async () => {
    const target = `it-auth-rl-${crypto.randomUUID()}@example.test`;
    await db.rateLimitBucket.deleteMany({ where: { key: { startsWith: "auth:" } } });
    let blocked = 0;
    for (let i = 0; i < 12; i++) {
      try { await auth.api.signInEmail({ body: { email: target, password: "wrong-password-123" } }); } catch (error) { if ((error as { statusCode?: number }).statusCode === 429) blocked++; }
    }
    assert.equal(blocked, 2, "attempts 11 and 12 are refused");
    // Another email is unaffected (its own bucket), and the correct password still works.
    const ok = await auth.api.signInEmail({ body: { email, password } });
    assert.ok(ok.user.id);
    await db.rateLimitBucket.deleteMany({ where: { key: { startsWith: "auth:" } } });
  });

  it("rejects a wrong password", async () => {
    await assert.rejects(
      auth.api.signInEmail({ body: { email, password: "wrong-password-123" } }),
    );
  });

  it("does not create a second user for an existing email", async () => {
    await assert.rejects(
      auth.api.signUpEmail({ body: { email, password, name: "Again" } }),
    );
    assert.equal(await db.user.count({ where: { email } }), 1);
  });

  it("stores the credential as a linked account of that single user", async () => {
    const user = await db.user.findUniqueOrThrow({
      where: { email },
      include: { accounts: true },
    });
    assert.deepEqual(user.accounts.map((a) => a.providerId), ["credential"]);
  });
});

describe("usernames (IA-1) and roles (2.2)", () => {
  const made: string[] = [];
  after(async () => {
    await db.user.deleteMany({ where: { id: { in: made } } });
  });
  const signUp = async (name: string, mail = `it-name-${crypto.randomUUID()}@example.test`) => {
    const { user } = await auth.api.signUpEmail({ body: { email: mail, password, name } });
    made.push(user.id);
    return db.user.findUniqueOrThrow({ where: { id: user.id } });
  };

  it("gives every new account a valid lowercase permalink handle", async () => {
    const user = await signUp("Ana María Çelik");
    assert.equal(user.username, "ana_maria_celik");
    assert.equal(user.role, "USER");
    assert.equal(user.plan, "FREE");
  });

  it("makes handles unique by appending a counter", async () => {
    const base = `Sam Collision ${crypto.randomUUID().slice(0, 4)}`;
    const first = await signUp(base);
    const second = await signUp(base);
    assert.notEqual(first.username, second.username);
    assert.match(second.username, new RegExp(`^${first.username}_?-?2$`));
  });

  it("never hands out a reserved word", async () => {
    for (const name of ["Admin", "Settings", "Upload"]) {
      const user = await signUp(name);
      assert.ok(!["admin", "settings", "upload"].includes(user.username), user.username);
      assert.match(user.username, /^[a-z0-9][a-z0-9_-]{2,24}$/);
    }
  });

  it("does not let a client choose its own role or username at sign-up", async () => {
    for (const extra of [{ role: "ADMIN" }, { username: "admin" }, { plan: "PRO" }]) {
      const mail = `it-hostile-${crypto.randomUUID()}@example.test`;
      // Better Auth refuses fields declared `input: false` and silently drops unknown ones.
      await auth.api
        .signUpEmail({ body: { email: mail, password, name: "Hostile", ...extra } })
        .catch(() => undefined);
      // either way, no privileged account may exist
      const stored = await db.user.findUnique({ where: { email: mail } });
      if (stored) made.push(stored.id);
      assert.ok(!stored || (stored.role === "USER" && stored.plan === "FREE" && stored.username !== "admin"));
    }
  });

  it("grants ADMIN to emails listed in ADMIN_EMAILS", async () => {
    const existing = await db.user.findUnique({ where: { email: "it-admin@example.test" } });
    if (existing) await db.user.delete({ where: { id: existing.id } });
    const admin = await signUp("The Admin", "it-admin@example.test");
    // An unverified address cannot claim an admin email just by registering it...
    assert.equal(admin.role, "USER");
    // ...the role arrives once the address is verified (Google accounts are verified at creation).
    await db.user.update({ where: { id: admin.id }, data: { emailVerified: true } });
    assert.equal(await ensureAdminRole(db, admin.id), "ADMIN");
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: admin.id } })).role, "ADMIN");
  });
});
