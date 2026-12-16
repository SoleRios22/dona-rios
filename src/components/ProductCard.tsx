import Link from "next/link";
import ProductVisual from "@/components/ProductVisual";
import Stars from "@/components/Stars";
import AddToCartButton from "@/components/AddToCartButton";
import FavoriteButton from "@/components/FavoriteButton";
import { formatCurrency } from "@/lib/utils/currency";
import { type CategoryTag, type ProductWithRelations } from "@/types/database";

import { getCategories } from "@/lib/actions/categories";

export default async function ProductCard({
  product,
  isFavorite = false,
  activeTag,
}: {
  product: ProductWithRelations;
  isFavorite?: boolean;
  /** Si estás en una página de categoría (o querés destacar un tag puntual), pasalo acá
   * para que el cartel muestre esa categoría en vez de la primera que tenga el producto. */
  activeTag?: CategoryTag;
}) {
  const categories = await getCategories();
  const labels = Object.fromEntries(categories.filter(c => c.is_active).map(c => [c.slug, c]));
  const visibleTags = product.tags.filter(tag => labels[tag]);
  const primaryTag = product.is_box
    ? null
    : activeTag && visibleTags.includes(activeTag)
      ? activeTag
      : visibleTags[0];
  
      const outOfStock = product.stock <= 0;

  return (
    <div className="relative rounded-[20px] border border-line bg-white p-5 transition hover:-translate-y-1.5 hover:shadow-[0_16px_30px_rgba(43,54,32,0.10)]">
      {product.is_box ? (
        <span className="absolute left-4 top-4 z-10 rounded-full bg-honey px-2.5 py-1 text-[11px] font-semibold text-forest">
          ⭐ Box
        </span>
      ) : primaryTag ? (
        <span className="absolute left-4 top-4 z-10 rounded-full bg-forest px-2.5 py-1 text-[11px] font-semibold text-cream">
          {labels[primaryTag].emoji} {labels[primaryTag].name}
        </span>
      ) : null}

      <div className="absolute right-4 top-4 z-10">
        <FavoriteButton productId={product.id} initiallyFavorite={isFavorite} size="sm" />
      </div>

      <Link href={`/producto/${product.slug}`}>
        <div className="mb-4 h-[150px]">
         <ProductVisual
  colorway={product.colorway}
  isBox={product.is_box}
  imageUrl={product.image_url}
  size={60}
  alt={product.name}
  imageSizes="(max-width: 640px) calc(100vw - 48px), (max-width: 1024px) 50vw, 280px"
/>
        </div>
        <h3 className="mb-1 text-[16px] font-semibold">{product.name}</h3>
      </Link>

      {product.reviewCount > 0 ? (
        <div className="mb-3 flex items-center gap-1.5 text-xs text-forest/70">
          <Stars rating={product.rating} size={12} />
          {product.rating} ({product.reviewCount})
        </div>
      ) : (
        <div className="mb-3 text-xs text-forest/70">Sé el primero en valorarlo</div>
      )}

      <div className="flex items-center justify-between">
        <span className="font-display text-lg font-semibold">{formatCurrency(product.price)}</span>
      {outOfStock ? (
  <span className="rounded-full bg-clay/10 px-3 py-2 text-xs font-semibold text-clay">
    Sin stock
  </span>
) : (
  <AddToCartButton
    productId={product.id}
    productName={product.name}
    variantId={
      product.variants.find((variant) => variant.is_default)?.id ?? null
    }
  />
)}
      </div>
    </div>
  );
}
