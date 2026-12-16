import assert from "node:assert/strict";
import test from "node:test";
import { resolveCategoryRead } from "../src/lib/category-read.ts";

const legacy = [{ slug: "keto", is_active: true }];

test("solo usa la lista anterior cuando falta la relación exacta", () => {
  assert.deepEqual(resolveCategoryRead(null, { code: "42P01", message: 'relation "public.categories" does not exist' }, legacy), { categories: legacy, missing: true });
  assert.throws(() => resolveCategoryRead(null, { code: "42P01", message: 'relation "public.other" does not exist' }, legacy));
});

test("un error de caché PGRST205 no activa compatibilidad", () => {
  assert.throws(() => resolveCategoryRead(null, { code: "PGRST205", message: "Could not find the table 'public.categories' in the schema cache" }, legacy));
});

test("respeta una lectura correcta sin categorías activas", () => {
  const inactive = [{ slug: "keto", is_active: false }];
  assert.deepEqual(resolveCategoryRead(inactive, null, legacy), { categories: inactive, missing: false });
  assert.deepEqual(resolveCategoryRead([], null, legacy), { categories: [], missing: false });
});

test("otros errores de lectura no activan compatibilidad", () => {
  assert.throws(() => resolveCategoryRead(null, { code: "42501", message: "permission denied" }, legacy));
  assert.throws(() => resolveCategoryRead(null, null, legacy));
});
