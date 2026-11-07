import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const dependencyRequire = createRequire(import.meta.url);
function load(file, mocks = {}) {
  const code = fs.readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const output = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", output)((id) => mocks[id] ?? dependencyRequire(id), mod, mod.exports);
  return mod.exports;
}
const utils = load("src/lib/utils/shipping.ts");
const promotion = { free_shipping_enabled: true, free_shipping_threshold: 30000 };

test("promotion matrix: minimum is compared before payment discounts and shipping", () => {
  for (const subtotal of [30000,35000]) assert.equal(utils.getFreeShippingStatus(promotion, subtotal, "envio").eligible, true);
  assert.deepEqual(utils.getFreeShippingStatus(promotion, 24500, "envio"), { active: true, eligible: false, remaining: 5500 });
  assert.deepEqual(utils.getFreeShippingStatus({ ...promotion, free_shipping_enabled: false }, 35000, "envio"), { active: false, eligible: false, remaining: null });
  assert.deepEqual(utils.getFreeShippingStatus(promotion, 35000, "retiro"), { active: false, eligible: false, remaining: null });
  for (const threshold of [null,0,-1,Infinity,NaN]) assert.equal(utils.getFreeShippingStatus({ ...promotion, free_shipping_threshold: threshold },35000,"envio").eligible,false);
});

function shippingSetup({ enabled = true, role = "admin", threshold = 30000 } = {}) {
  const payloads = []; const geocodes = [];
  const settings = { id: "settings", ...promotion, free_shipping_enabled: enabled, free_shipping_threshold: threshold, origin_lat: -33.12, origin_lng: -64.35, fuel_price: 1000, fuel_consumption: 10, profit_type: "percentage", profit_value: 50, round_trip: true, route_factor: 1.3, min_shipping_cost: 1000 };
  const client = {
    auth: { getUser: async () => ({ data: { user: role ? { id: "admin" } : null } }) },
    from(table) {
      const query = {
        select() { return query; }, order() { return query; }, limit() { return query; }, eq() { return query; },
        update(payload) { payloads.push(payload); return query; }, insert(payload) { payloads.push(payload); return query; },
        maybeSingle: async () => ({ data: table === "profiles" ? { role } : settings }),
        then(resolve, reject) { return Promise.resolve({ error: null }).then(resolve, reject); },
      }; return query;
    },
  };
  const actions = load("src/lib/actions/shipping.ts", {
    "@/lib/supabase/server": { createClient: async () => client },
    "@/lib/supabase/admin": { createAdminClient: () => client },
    "@/lib/utils/shipping": utils,
    "@/lib/utils/geocoding": { geocodeAddress: async (...args) => { geocodes.push(args); return { lat: -33.13, lng: -64.36 }; } },
    "next/cache": { revalidatePath() {} },
  });
  return { actions, payloads, geocodes };
}

test("calculator: free shipping bypasses geocoding and manual quote; inactive promotion charges normally", async () => {
  const active = shippingSetup();
  for (const subtotal of [30000,35000]) for (const force of [false,true]) {
    const result = await active.actions.calculateShippingForAddress("Dirección ficticia","",subtotal,force);
    assert.equal(result.cost,0); assert.equal(result.freeShipping,true);
  }
  assert.equal(active.geocodes.length,0);
  assert.ok((await active.actions.calculateShippingForAddress("Dirección ficticia","",24500)).cost > 0);
  const off = shippingSetup({ enabled: false });
  assert.ok((await off.actions.calculateShippingForAddress("Dirección ficticia","",35000)).cost > 0);
  assert.ok((await off.actions.calculateShippingForAddress("Dirección ficticia","",35000,true)).error);
  assert.ok((await off.actions.calculateShippingForAddress("Dirección ficticia","",NaN)).error);
});

test("admin toggle preserves threshold; customer and invalid minimum are rejected", async () => {
  const admin = shippingSetup();
  for (const enabled of [false,true]) {
    assert.equal((await admin.actions.updateShippingSettings({ freeShippingEnabled: enabled, freeShippingThreshold: 30000 })).error,null);
  }
  assert.deepEqual(admin.payloads.map(p => [p.free_shipping_enabled,p.free_shipping_threshold]),[[false,30000],[true,30000]]);
  assert.ok((await admin.actions.updateShippingSettings({ freeShippingEnabled: true, freeShippingThreshold: null })).error);
  const customer = shippingSetup({ role: "customer" });
  assert.ok((await customer.actions.updateShippingSettings({ freeShippingEnabled: true, freeShippingThreshold: 30000 })).error);
  assert.equal(customer.payloads.length,0);
});

function orderSetup({ guest, calculated = { error: null, cost: 0, freeShipping: true, distanceKm: null }, storedCost = 0, storedPending = false } = {}) {
  const rpcCalls = []; const calculations = []; const updates = [];
  const client = {
    auth: { getUser: async () => ({ data: { user: guest ? null : { id: "user" } } }) },
    from(table) {
      const data = table === "carts" ? { id: "cart" } : table === "cart_items" ? [{ quantity: 1, products: { id: "product", name: "Producto", price: 35000 }, product_variants: null }] : { shipping_cost: storedCost, shipping_pending: storedPending };
      const query = { select() { return query; }, eq() { return query; }, is() { return query; }, update(payload) { updates.push(payload); return query; },
        single: async () => ({ data, error: null }), maybeSingle: async () => ({ data, error: null }),
        then(resolve,reject) { return Promise.resolve({ data, error: null }).then(resolve,reject); },
      }; return query;
    },
    rpc(name,args) { rpcCalls.push({name,args}); return { single: async () => ({ data: { order_id: "order-123456", order_subtotal: 35000, order_discount: 3500, order_total: 31500 + storedCost, order_partial_total: 31500 + storedCost }, error: null }) }; },
  };
  const actions = load("src/lib/actions/orders.ts", {
    "@/lib/supabase/server": { createClient: async () => client },
    "@/lib/supabase/admin": { createAdminClient: () => client },
    "@/lib/actions/shipping": { calculateShippingForAddress: async (...args) => { calculations.push(args); return calculated; } },
    "next/cache": { revalidatePath() {} },
    "next/headers": { cookies: async () => ({ get: () => ({ value: "00000000-0000-0000-0000-000000000001" }) }) },
  });
  return { actions, rpcCalls, calculations, updates };
}
const input = { fulfillment: "envio", paymentMethod: "efectivo", address: "Dirección ficticia", customerName: "Cliente de prueba", customerPhone: "3581234567" };

test("both checkout identities: manual free requests recalculate trusted subtotal and use stored shipping in WhatsApp", async () => {
  for (const guest of [false,true]) {
    const setup = orderSetup({ guest });
    const result = await setup.actions.confirmOrder({ ...input, forceShippingQuote: true, shippingCost: 99999 });
    assert.equal(result.error,null); assert.equal(result.total,31500);
    assert.ok(result.message.includes("Envío: gratis"));
    assert.deepEqual(setup.calculations[0],["Dirección ficticia","",35000,true]);
    assert.equal(setup.rpcCalls[0].args.p_shipping_cost,0);
    assert.ok(!setup.updates[0].whatsapp_message.includes("a confirmar"));
  }
});

test("both identities: browser cost is ignored, stale promotion cannot silently charge the client, pickup stays zero", async () => {
  for (const guest of [false,true]) {
    const setup = orderSetup({ guest, calculated: { error: null, cost: 2750, freeShipping: false, distanceKm: 5 }, storedCost: 2750 });
    assert.equal((await setup.actions.confirmOrder({ ...input, shippingCost: 0 })).error,null);
    assert.equal(setup.rpcCalls[0].args.p_shipping_cost,2750);
    const stale = orderSetup({ guest, calculated: { error: null, cost: 2750, freeShipping: false } });
    assert.equal((await stale.actions.confirmOrder({ ...input, expectedFreeShipping: true })).error,"shipping_changed");
    assert.equal(stale.rpcCalls.length,0);
    const pickup = orderSetup({ guest });
    const result = await pickup.actions.confirmOrder({ ...input, fulfillment: "retiro" });
    assert.equal(result.error,null); assert.equal(pickup.calculations.length,0);
    assert.equal(pickup.rpcCalls[0].args.p_shipping_cost,0);
    assert.ok(result.message.includes("Retiro: sin costo"));
  }
});

test("SQL can activate free delivery during a registered manual quote: response uses final stored state", async () => {
  const setup = orderSetup({ guest: false, calculated: { error: "manual" } });
  const result = await setup.actions.confirmOrder({ ...input, forceShippingQuote: true });
  assert.equal(setup.rpcCalls[0].name,"create_shipping_quote_from_cart");
  assert.equal(result.error,null); assert.ok(result.message.includes("Envío: gratis"));
  assert.ok(!result.message.includes("Total parcial"));
});

test("checkout summary renders free or missing amount, and excludes inactive promotion", () => {
  const Checkout = load("src/components/checkout/CheckoutForm.tsx", {
    "@/lib/actions/orders": { confirmOrder() {} }, "@/lib/actions/shipping": { calculateShippingForAddress() {} },
    "@/lib/utils/shipping": utils, "@/lib/utils/currency": { formatCurrency: n => "$"+n.toLocaleString("es-AR") },
    "next/navigation": { useRouter: () => ({}) }, "next/link": { default: ({children,...props}) => React.createElement("a",props,children) },
  }).default;
  const render = (subtotal,enabled) => renderToStaticMarkup(React.createElement(Checkout,{ lines: [], subtotal, pickupPoints: [], authenticated: true, promotion: {...promotion,free_shipping_enabled:enabled} }));
  assert.ok(render(24500,true).includes("Agregá $5.500 más para obtener envío gratis"));
  assert.ok(render(30000,true).includes("Envío gratis"));
  assert.ok(!render(35000,false).includes("Agregá"));
  assert.ok(!render(35000,false).includes("Envío gratis"));
});
