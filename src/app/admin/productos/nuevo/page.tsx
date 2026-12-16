import { getCategories } from "@/lib/actions/categories";
import ProductForm from "@/components/admin/ProductForm";
import { getSubcategories } from "@/lib/actions/subcategories";
import { getProductsForBoxPicker } from "@/lib/actions/products";

export default async function NewProductPage() {
  const [subcategories, availableProducts, categories] = await Promise.all([getSubcategories(), getProductsForBoxPicker(), getCategories()]);
  return <ProductForm categories={categories} mode="create" availableSubcategories={subcategories} availableProducts={availableProducts} />;
}
