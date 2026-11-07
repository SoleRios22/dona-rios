"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { geocodeAddress } from "@/lib/utils/geocoding";
import { calculateShippingCost, getFreeShippingStatus, haversineDistanceKm, type FreeShippingPromotion } from "@/lib/utils/shipping";
import type { ShippingSettings } from "@/types/database";

const DEFAULT_SETTINGS: Omit<ShippingSettings, "id" | "updated_at"> = {
  origin_address: "Río Cuarto, Córdoba, Argentina",
  origin_lat: -33.1232,
  origin_lng: -64.3492,
  fuel_price: 1000,
  fuel_consumption: 10,
  profit_type: "percentage",
  profit_value: 50,
  round_trip: true,
  route_factor: 1.3,
  min_shipping_cost: 1000,
  free_shipping_threshold: null,
  free_shipping_enabled: false,
};

async function getShippingSettingsInternal(): Promise<ShippingSettings> {
  const supabaseAdmin = createAdminClient();
  const { data } = await supabaseAdmin.from("shipping_settings").select("*").order("id").limit(1).maybeSingle();
  if (data) return { ...data, free_shipping_enabled: data.free_shipping_enabled === true } as ShippingSettings;
  return { id: "default", updated_at: new Date().toISOString(), ...DEFAULT_SETTINGS };
}

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, ok: false as const };
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  return { supabase, ok: profile?.role === "admin" };
}
export async function getShippingSettings(): Promise<ShippingSettings> {
  const { ok } = await requireAdmin();

  if (!ok) {
    throw new Error("No tenés permisos de administrador.");
  }

  return getShippingSettingsInternal();
}
export async function updateShippingSettings(input: {
  originAddress: string;
  originLat: number;
  originLng: number;
  fuelPrice: number;
  fuelConsumption: number;
  profitType: "percentage" | "fixed";
  profitValue: number;
  roundTrip: boolean;
  routeFactor: number;
  minShippingCost: number;
  freeShippingThreshold: number | null;
  freeShippingEnabled: boolean;
}) {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return { error: "No tenés permisos de administrador." };

  if (typeof input.freeShippingEnabled !== "boolean" ||
    (input.freeShippingThreshold !== null &&
      (!Number.isFinite(input.freeShippingThreshold) || input.freeShippingThreshold <= 0 || input.freeShippingThreshold > 99999999.99)) ||
    (input.freeShippingEnabled && input.freeShippingThreshold === null)) {
    return { error: "Ingresá una compra mínima válida, mayor a cero, para activar la promoción." };
  }

  const { data: existing } = await supabase.from("shipping_settings").select("id").order("id").limit(1).maybeSingle();

  const payload = {
    origin_address: input.originAddress,
    origin_lat: input.originLat,
    origin_lng: input.originLng,
    fuel_price: input.fuelPrice,
    fuel_consumption: input.fuelConsumption,
    profit_type: input.profitType,
    profit_value: input.profitValue,
    round_trip: input.roundTrip,
    route_factor: input.routeFactor,
    min_shipping_cost: input.minShippingCost,
    free_shipping_threshold: input.freeShippingThreshold,
    free_shipping_enabled: input.freeShippingEnabled,
    updated_at: new Date().toISOString(),
  };

  const { error } = existing
    ? await supabase.from("shipping_settings").update(payload).eq("id", existing.id)
    : await supabase.from("shipping_settings").insert(payload);

  if (error) return { error: "No se pudo guardar la configuración." };

  revalidatePath("/admin/envios");
  revalidatePath("/checkout");
  return { error: null };
}

export async function geocodeOriginAddress(address: string) {
  const { ok } = await requireAdmin();

  if (!ok) {
    return {
      error: "No tenés permisos de administrador.",
    };
  }

  const result = await geocodeAddress(address);

  if (!result) {
    return {
      error:
        "No pudimos encontrar esa dirección. Probá ser más específico.",
    };
  }

  return {
    error: null,
    lat: result.lat,
    lng: result.lng,
    displayName: result.displayName,
  };
}
// Usada desde el checkout público
export async function getPublicShippingPromotion(): Promise<FreeShippingPromotion> {
  const settings = await getShippingSettingsInternal();
  return {
    free_shipping_enabled: settings.free_shipping_enabled,
    free_shipping_threshold: settings.free_shipping_threshold,
  };
}

export async function calculateShippingForAddress(address: string, neighborhood: string, subtotal: number, forceQuote = false) {
  const settings = await getShippingSettingsInternal();
  const promotion = { free_shipping_enabled: settings.free_shipping_enabled, free_shipping_threshold: settings.free_shipping_threshold };
  if (typeof address !== "string" || !address.trim()) return { error: "Ingresá una dirección.", promotion };
  if (!Number.isFinite(subtotal) || subtotal < 0) return { error: "El subtotal no es válido.", promotion };

  if (getFreeShippingStatus(promotion, subtotal, "envio").eligible) {
    return { error: null, cost: 0, distanceKm: null, freeShipping: true, promotion };
  }
  if (forceQuote) return { error: "Envío a cotizar manualmente.", promotion };

  const fullAddress = neighborhood ? `${address}, ${neighborhood}` : address;
  const geocoded = await geocodeAddress(fullAddress);

  if (!geocoded) {
    return { error: "No pudimos encontrar esa dirección. Revisá que tenga calle y número.", promotion };
  }

  const straightLineDistanceKm = haversineDistanceKm(
    settings.origin_lat,
    settings.origin_lng,
    geocoded.lat,
    geocoded.lng
  );

  const result = calculateShippingCost(straightLineDistanceKm, {
    fuelPrice: settings.fuel_price,
    fuelConsumptionKmPerLiter: settings.fuel_consumption,
    roundTrip: settings.round_trip,
    routeFactor: settings.route_factor,
    profitType: settings.profit_type,
    profitValue: settings.profit_value,
    minShippingCost: settings.min_shipping_cost,
  });

  return {
    error: null,
    cost: result.shippingCost,
    distanceKm: Number(result.estimatedRouteDistanceKm.toFixed(1)), // distancia de ida, para mostrarle al cliente
    freeShipping: false,
    promotion,
  };
}
