"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { SiteSettings } from "@/types/database";

export async function getSiteSettings(): Promise<{ settings: SiteSettings | null; error: string | null }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("site_settings")
      .select("id, banner_enabled, banner_text, updated_at")
      .eq("id", 1)
      .maybeSingle();

    if (error || !data) return { settings: null, error: "No se pudo cargar la configuración. Verificá que la migración de site_settings esté aplicada." };
    return { settings: data as SiteSettings, error: null };
  } catch {
    return { settings: null, error: "No se pudo conectar para cargar la configuración. Intentá nuevamente." };
  }
}

export async function saveSiteSettings(input: { banner_enabled: boolean; banner_text: string }): Promise<{ error: string | null }> {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { error: "No tenés permisos de administrador." };

    const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profileError || profile?.role !== "admin") return { error: "No tenés permisos de administrador." };

    // Server Actions can be called directly: never trust the client form.
    if (!input || typeof input.banner_enabled !== "boolean" || typeof input.banner_text !== "string") {
      return { error: "La configuración no es válida." };
    }
    if (input.banner_text.length > 160) return { error: "El texto admite un máximo de 160 caracteres." };

    const { data, error } = await supabase
      .from("site_settings")
      .update({ banner_enabled: input.banner_enabled, banner_text: input.banner_text.trim() })
      .eq("id", 1)
      .select("id")
      .maybeSingle();

    // RLS may filter out the row without returning a database error.
    if (error || !data) return { error: "No se pudo guardar la configuración. Revisá tus permisos y que la migración esté aplicada." };
  } catch {
    return { error: "No se pudo guardar la configuración. Intentá nuevamente." };
  }

  revalidatePath("/", "layout");
  return { error: null };
}
