"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createCategory, updateCategory, setCategoryActive, type Category } from "@/lib/actions/categories";
import { CATEGORY_ICONS } from "@/lib/category-icons";

function IconSelector({ id, value, name, onChange, currentIcon }: { id: string; value: string; name: string; onChange: (value: string) => void; currentIcon?: string }) {
  const legacyIcon = currentIcon && !CATEGORY_ICONS.some((icon) => icon.value === currentIcon) ? currentIcon : null;
  return <div className="w-full sm:w-auto">
    <label htmlFor={id} className="block text-sm font-semibold">Ícono</label>
    <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className="mt-1 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm sm:w-auto">
      {legacyIcon && <option value={legacyIcon}>{legacyIcon} Ícono actual</option>}
      {CATEGORY_ICONS.map((icon) => <option key={icon.label} value={icon.value}>{icon.value ? `${icon.value} ${icon.label}` : icon.label}</option>)}
    </select>
    <p className="mt-2 text-sm text-forest/70">Vista previa: {value || "Sin ícono"} {name.trim() || "Nombre de la categoría"}</p>
  </div>;
}

export default function CategoryManager({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [emoji, setEmoji] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingEmoji, setEditingEmoji] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return <div>
    <form className="mb-8 flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-white p-6" onSubmit={(event) => {
      event.preventDefault(); setError(null);
      startTransition(async () => { const result = await createCategory(name, slug, emoji); if (result.error) setError(result.error); else { setName(""); setSlug(""); setEmoji(""); router.refresh(); } });
    }}>
      <label className="flex-1 text-sm font-semibold">Nombre<input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 block w-full rounded-xl border border-line px-4 py-3" /></label>
      <label className="flex-1 text-sm font-semibold">Slug<input required value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="ejemplo-categoria" className="mt-1 block w-full rounded-xl border border-line px-4 py-3" /></label>
      <IconSelector id="category-icon" value={emoji} name={name} onChange={setEmoji} />
      <button disabled={pending} className="rounded-full bg-avocado px-6 py-3 font-semibold text-cream disabled:opacity-50">Crear categoría</button>
    </form>
    {error && <p role="alert" className="mb-4 text-clay">{error}</p>}
    <ul className="overflow-hidden rounded-2xl border border-line bg-white">
      {categories.map((category) => (
        <li key={category.slug} className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 last:border-0">
          <div className="min-w-0 flex-1">
            {editingSlug === category.slug ? (
              <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
                event.preventDefault();
                setError(null);
                startTransition(async () => {
                  const result = await updateCategory(category.slug, editingName, editingEmoji);
                  if (result.error) setError(result.error);
                  else { setEditingSlug(null); router.refresh(); }
                });
              }}>
                <label className="min-w-[180px] flex-1 text-sm font-semibold">
                  Nombre de {category.name}
                  <input autoFocus value={editingName} onChange={(event) => setEditingName(event.target.value)} className="mt-1 block w-full rounded-xl border border-line px-4 py-2" />
                </label>
                <IconSelector id={`edit-icon-${category.slug}`} value={editingEmoji ?? category.emoji} name={editingName} currentIcon={category.emoji} onChange={(value) => setEditingEmoji(value === category.emoji ? null : value)} />
                <button type="submit" disabled={pending} className="rounded-full bg-avocado px-4 py-2 text-sm font-semibold text-cream disabled:opacity-50">Guardar</button>
                <button type="button" disabled={pending} onClick={() => { setEditingSlug(null); setError(null); }} className="rounded-full border border-line px-4 py-2 text-sm font-semibold disabled:opacity-50">Cancelar</button>
              </form>
            ) : <strong>{category.emoji} {category.name}</strong>}
            <p className="text-sm text-forest/60">{category.slug} · {category.is_active ? "Activa" : "Inactiva"}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {editingSlug !== category.slug && <button type="button" disabled={pending} onClick={() => { setEditingSlug(category.slug); setEditingName(category.name); setEditingEmoji(null); setError(null); }} className="rounded-full border border-line px-4 py-2 text-sm font-semibold disabled:opacity-50">Editar categoría</button>}
            <button type="button" disabled={pending || editingSlug !== null} className="rounded-full border border-avocado px-4 py-2 text-sm font-semibold text-avocado-dark disabled:opacity-50" onClick={() => { setError(null); startTransition(async () => { const result = await setCategoryActive(category.slug, !category.is_active); if (result.error) setError(result.error); else router.refresh(); }); }}>{category.is_active ? "Desactivar" : "Reactivar"}</button>
          </div>
        </li>
      ))}
    </ul>
  </div>;
}
