import assert from "node:assert/strict";
import test from "node:test";
import { createPageTracker, GA4_ID, publicPage, referrerOrigin } from "../src/lib/analytics/ga4.ts";

function setup() {
  const calls = [];
  const track = createPageTracker((...args) => calls.push(args), "https://tienda.example", "https://buscador.example/search?q=correo@example.com#token");
  const views = () => calls.filter(([command, event]) => command === "event" && event === "page_view");
  return { calls, track, views };
}

test("one initial view, client navigation, back and forward; repeated effects are deduplicated", () => {
  const { calls, track, views } = setup();
  for (const path of ["/", "/", "/guias", "/guias", "/", "/guias"]) track(path);
  assert.equal(calls.filter(([command]) => command === "config").length, 1);
  assert.equal(views().length, 4);
  assert.equal(calls.find(([command]) => command === "config")[2].send_page_view, false);
  assert.equal(views()[0][2].send_to, GA4_ID);
  assert.equal(views()[0][2].page_referrer, "https://buscador.example");
  assert.equal(views()[1][2].page_referrer, "https://tienda.example/");
});

test("navigation between products counts even though slugs are redacted", () => {
  const { track, views } = setup();
  track("/producto/uno");
  track("/producto/dos");
  assert.equal(views().length, 2);
  assert.equal(views()[1][2].page_location, "https://tienda.example/producto/[slug]");
});

test("private entry pages do not initialize GA; returning from private pages counts", () => {
  const { calls, track, views } = setup();
  for (const path of ["/admin", "/admin/productos/123/editar", "/login", "/auth/callback", "/pedidos", "/checkout", "/checkout/confirmado", "/desconocido"]) {
    track(path);
    assert.equal(publicPage(path), null);
  }
  assert.equal(calls.length, 0);
  track("/");
  track("/checkout");
  track("/");
  assert.equal(views().length, 2);
  assert.equal(views()[1][2].page_referrer, "");
});

test("query strings, fragments, arbitrary paths and external referrer paths never enter payloads", () => {
  const { calls, track } = setup();
  track("/?email=persona@example.com#access_token=secret");
  track("/producto/persona@example.com");
  track("/categoria/secret");
  track("/admin/persona@example.com");
  const payload = JSON.stringify(calls);
  for (const value of ["persona@example.com", "correo@example.com", "access_token", "secret", "/search", "/admin"]) {
    assert.equal(payload.includes(value), false, value);
  }
  assert.equal(referrerOrigin("javascript:secret"), "");
  assert.equal(referrerOrigin("invalid"), "");
});

test("advertising and Google signals are disabled", () => {
  const { calls, track } = setup();
  track("/");
  const consent = calls.find(([command]) => command === "consent")[2];
  assert.equal(consent.ad_storage, "denied");
  assert.equal(consent.ad_user_data, "denied");
  assert.equal(consent.ad_personalization, "denied");
  const config = calls.find(([command]) => command === "config")[2];
  assert.equal(config.allow_google_signals, false);
  assert.equal(config.allow_ad_personalization_signals, false);
});
