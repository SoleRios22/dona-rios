import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";

const dependencyRequire = createRequire(import.meta.url);

function load(file, mocks = {}) {
  const source = fs.readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } });
  const mod = { exports: {} };
  new Function("require", "module", "exports", outputText)((id) => mocks[id] ?? dependencyRequire(id), mod, mod.exports);
  return mod.exports;
}

function setup({ role = "admin", user = true, databaseError = false, filtered = false } = {}) {
  const writes = [];
  const revalidations = [];
  const settings = { id: 1, banner_enabled: true, banner_text: "Texto guardado", updated_at: "2026-11-07T00:00:00Z" };
  const client = {
    auth: { getUser: async () => ({ data: { user: user ? { id: "user-id" } : null }, error: null }) },
    from(table) {
      const query = {
        select() { return query; },
        eq() { return query; },
        update(values) { writes.push(values); return query; },
        async maybeSingle() {
          if (table === "profiles") return { data: { role }, error: null };
          return { data: filtered ? null : settings, error: databaseError ? { code: "42P01" } : null };
        },
      };
      return query;
    },
  };
  const actions = load("src/lib/actions/site-settings.ts", {
    "@/lib/supabase/server": { createClient: async () => client },
    "next/cache": { revalidatePath: (...args) => revalidations.push(args) },
  });
  return { actions, writes, revalidations };
}

test("banner renders no element or reserved space when disabled, empty or whitespace-only", () => {
  const Banner = load("src/components/layout/AnnouncementBanner.tsx").default;
  for (const props of [{ enabled: false, text: "Conservar este texto" }, { enabled: true, text: "" }, { enabled: true, text: " \n " }]) {
    assert.equal(renderToStaticMarkup(React.createElement(Banner, props)), "");
  }
  const html = renderToStaticMarkup(React.createElement(Banner, { enabled: true, text: "<script>alert(1)</script>" }));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes("<script>"));
});

test("server action refuses anonymous and customer calls before any write", async () => {
  for (const options of [{ user: false }, { role: "customer" }]) {
    const { actions, writes } = setup(options);
    assert.ok((await actions.saveSiteSettings({ banner_enabled: true, banner_text: "Intento" })).error);
    assert.equal(writes.length, 0);
  }
});

test("server action validates runtime types and rejects more than 160 characters", async () => {
  const { actions, writes } = setup();
  for (const value of [null, {}, { banner_enabled: "true", banner_text: "Texto" }, { banner_enabled: true, banner_text: 12 }, { banner_enabled: true, banner_text: "a".repeat(161) }]) {
    assert.ok((await actions.saveSiteSettings(value)).error);
  }
  assert.equal(writes.length, 0);
});

test("administrator can disable and retain text; header layout is revalidated", async () => {
  const { actions, writes, revalidations } = setup();
  assert.equal((await actions.saveSiteSettings({ banner_enabled: false, banner_text: "  Texto guardado  " })).error, null);
  assert.deepEqual(writes, [{ banner_enabled: false, banner_text: "Texto guardado" }]);
  assert.deepEqual(revalidations, [["/", "layout"]]);
  assert.equal((await actions.saveSiteSettings({ banner_enabled: true, banner_text: "a".repeat(160) })).error, null);
});

test("database failure or an RLS-filtered row never produces a false success", async () => {
  for (const options of [{ databaseError: true }, { filtered: true }]) {
    const { actions, revalidations } = setup(options);
    assert.ok((await actions.saveSiteSettings({ banner_enabled: true, banner_text: "Texto" })).error);
    assert.equal(revalidations.length, 0);
    assert.equal((await actions.getSiteSettings()).settings, null);
  }
});
