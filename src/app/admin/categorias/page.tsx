import CategoryManager from "@/components/admin/CategoryManager";
import { getCategoryState } from "@/lib/actions/categories";

export default async function CategoriesPage() {
  const { categories, missing } = await getCategoryState();
  return <div><h1 className="mb-6 text-3xl">Categorías</h1>{missing ? <p>La tabla de categorías todavía no existe. Aplicá la migración antes de administrar categorías.</p> : <CategoryManager categories={categories} />}</div>;
}
