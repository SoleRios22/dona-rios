"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createCategory, setCategoryActive, type Category } from "@/lib/actions/categories";

export default function CategoryManager({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return <div>
    <form className="mb-8 flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-white p-6" onSubmit={(event) => {
      event.preventDefault(); setError(null);
      startTransition(async () => { const result = await createCategory(name, slug); if (result.error) setError(result.error); else { setName(""); setSlug(""); router.refresh(); } });
    }}>
      <label className="flex-1 text-sm font-semibold">Nombre<input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 block w-full rounded-xl border border-line px-4 py-3" /></label>
      <label className="flex-1 text-sm font-semibold">Slug<input required value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="ejemplo-categoria" className="mt-1 block w-full rounded-xl border border-line px-4 py-3" /></label>
      <button disabled={pending} className="rounded-full bg-avocado px-6 py-3 font-semibold text-cream disabled:opacity-50">Crear categoría</button>
    </form>
    {error && <p role="alert" className="mb-4 text-clay">{error}</p>}
    <ul className="overflow-hidden rounded-2xl border border-line bg-white">{categories.map((category) => <li key={category.slug} className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 last:border-0"><div><strong>{category.emoji} {category.name}</strong><p className="text-sm text-forest/60">{category.slug} · {category.is_active ? "Activa" : "Inactiva"}</p></div><button type="button" disabled={pending} className="rounded-full border border-avocado px-4 py-2 text-sm font-semibold text-avocado-dark disabled:opacity-50" onClick={() => { setError(null); startTransition(async () => { const result = await setCategoryActive(category.slug, !category.is_active); if (result.error) setError(result.error); else router.refresh(); }); }}>{category.is_active ? "Desactivar" : "Reactivar"}</button></li>)}</ul>
  </div>;
}
