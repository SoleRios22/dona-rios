"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";

type SearchProduct = {
  id: string;
  name: string;
  slug: string;
  subcategories: string[];
};

export default function HomeSearch({ products }: { products: SearchProduct[] }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const query = value.trim().toLowerCase();
  const matches = query
    ? products.filter((product) =>
        product.name.toLowerCase().includes(query) ||
        product.subcategories.some((name) => name.toLowerCase().includes(query))
      ).slice(0, 6)
    : [];

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = value.trim();
    if (!query) return;
    router.push(`/categoria/todos?${new URLSearchParams({ q: query })}`);
  }

  return (
    <form onSubmit={handleSubmit} role="search" className="flex w-full max-w-xl items-start gap-3">
      <div className="relative min-w-0 flex-1">
      <label htmlFor="home-search" className="sr-only">Buscá un producto</label>
      <input
        id="home-search"
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Buscá un producto"
        className="w-full rounded-full border border-line bg-white px-5 py-3 text-sm focus:outline-2 focus:outline-avocado"
      />
      {query && (
        <div className="absolute top-full z-50 mt-2 max-h-[min(24rem,50dvh)] w-full overflow-y-auto rounded-2xl border border-line bg-white shadow-lg">
          {matches.length ? (
            <ul aria-label="Productos encontrados">
              {matches.map((product) => (
                <li key={product.id}>
                  <Link href={`/producto/${product.slug}`} className="block border-b border-line px-5 py-3 text-sm font-medium last:border-0 hover:bg-cream-2 focus-visible:bg-cream-2 focus-visible:outline-2 focus-visible:outline-avocado">
                    {product.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" className="px-5 py-4 text-sm text-forest/70">No encontramos productos para esa búsqueda</p>
          )}
        </div>
      )}
      </div>
      <button type="submit" className="shrink-0 rounded-full bg-avocado px-5 py-3 font-semibold text-cream transition hover:bg-avocado-dark sm:px-6">
        Buscar
      </button>
    </form>
  );
}
