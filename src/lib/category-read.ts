type ReadError = { code?: string; message?: string };

export function resolveCategoryRead<T>(
  data: T[] | null,
  error: ReadError | null,
  legacy: T[],
): { categories: T[]; missing: boolean } {
  if (error) {
    // PostgreSQL must identify this exact missing relation; a PostgREST cache
    // miss alone does not prove whether the relation exists.
    if (error.code === "42P01" && /^relation "public\.categories" does not exist$/i.test(error.message ?? "")) {
      return { categories: legacy, missing: true };
    }
    throw new Error("No se pudieron cargar las categorías.");
  }
  if (!data) throw new Error("No se pudieron cargar las categorías.");
  return { categories: data, missing: false };
}
