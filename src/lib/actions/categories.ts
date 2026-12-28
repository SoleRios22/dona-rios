"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { CATEGORY_LABELS } from "@/types/database";
import { resolveCategoryRead } from "@/lib/category-read";
import { CATEGORY_ICONS } from "@/lib/category-icons";

export type Category = { slug: string; name: string; emoji: string; description: string; sort_order: number; is_active: boolean };

export async function getCategoryState(): Promise<{ categories: Category[]; missing: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("categories").select("slug,name,emoji,description,sort_order,is_active").order("sort_order").order("name");
  const legacy = Object.entries(CATEGORY_LABELS).map(([slug, item], sort_order) => ({ slug, name: item.label, emoji: item.emoji, description: "", sort_order, is_active: true }));
  return resolveCategoryRead(data as Category[] | null, error, legacy);
}

export async function getCategories(): Promise<Category[]> { return (await getCategoryState()).categories; }

async function adminClient() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  return data?.role === "admin" ? supabase : null;
}

export async function createCategory(name: string, slug: string, emoji: string) {
  const supabase = await adminClient();
  if (!supabase) return { error: "No tenés permisos de administrador." };
  try { if ((await getCategoryState()).missing) return { error: "Las categorías todavía no están disponibles." }; }
  catch { return { error: "No se pudieron cargar las categorías." }; }
  name = name.trim();
  if (!name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug === "todos") return { error: "Ingresá un nombre y un slug válido; 'todos' está reservado." };
  if (typeof emoji !== "string" || !CATEGORY_ICONS.some((icon) => icon.value === emoji)) return { error: "Seleccioná un ícono de la lista." };
  const { error } = await supabase.from("categories").insert({ name, slug, emoji });
  if (error) return { error: error.code === "23505" ? "Ese slug ya está en uso." : "No se pudo crear la categoría." };
  revalidatePath("/", "layout");
  return { error: null };
}

export async function setCategoryActive(slug: string, active: boolean) {
  const supabase = await adminClient();
  if (!supabase) return { error: "No tenés permisos de administrador." };
  try { if ((await getCategoryState()).missing) return { error: "Las categorías todavía no están disponibles." }; }
  catch { return { error: "No se pudieron cargar las categorías." }; }
  if (typeof active !== "boolean") return { error: "Estado inválido." };
  const { data, error } = await supabase.from("categories").update({ is_active: active }).eq("slug", slug).select("slug").maybeSingle();
  if (error || !data) return { error: "No se pudo actualizar la categoría." };
  revalidatePath("/", "layout");
  return { error: null };
}

export async function updateCategory(slug: string, name: string, emoji: string | null) {
  const supabase = await adminClient();
  if (!supabase) return { error: "No tenés permisos de administrador." };
  if (typeof name !== "string" || !name.trim()) return { error: "El nombre no puede estar vacío." };
  if (emoji !== null && (typeof emoji !== "string" || !CATEGORY_ICONS.some((icon) => icon.value === emoji))) return { error: "Seleccioná un ícono de la lista." };
  const values = emoji === null ? { name: name.trim() } : { name: name.trim(), emoji };
  const { data, error } = await supabase.from("categories").update(values).eq("slug", slug).select("slug").maybeSingle();
  if (error || !data) return { error: "No se pudo actualizar la categoría." };
  revalidatePath("/", "layout");
  return { error: null };
}
