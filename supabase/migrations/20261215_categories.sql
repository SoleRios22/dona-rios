-- Review and test on an isolated database; do not apply directly to production.
begin;
lock table public.product_tags, public.subcategories in share row exclusive mode;
create table public.categories (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug <> 'todos'),
  name text not null check (length(trim(name)) > 0),
  emoji text not null default '', description text not null default '',
  sort_order integer not null default 0, is_active boolean not null default true
);
insert into public.categories (slug, name, emoji, description, sort_order) values
('keto', 'Keto', '🥑', 'Productos compatibles con alimentación cetogénica — elegidos uno por uno.', 1),
('low-carb', 'Low carb', '🌱', 'Menor contenido de carbohidratos, sin resignar sabor.', 2),
('sin-gluten', 'Sin gluten', '🌾', 'Elaborados específicamente sin gluten, con la aptitud aclarada en cada producto.', 3),
('sin-azucar', 'Sin azúcar', '💚', 'Sin azúcares agregadas más allá de las propias del ingrediente.', 4),
('seleccion', 'Selección DR', '⭐', 'Los productos que representan mejor lo que buscamos: calidad real, no cantidad.', 5),
('frutos-secos', 'Frutos secos', '🥜', 'Almendras, nueces y mixes seleccionados para disfrutar solos o sumar a tus preparaciones.', 6);
do $preflight$
declare v_unknown text; v_expected text[] := array['frutos-secos','keto','low-carb','seleccion','sin-azucar','sin-gluten']; v_check text; v_literals text[]; v_name text; v_table regclass;
begin
  select string_agg(distinct x.slug, ', ' order by x.slug) into v_unknown
  from (select tag as slug from public.product_tags union all select parent_tag from public.subcategories) x
  left join public.categories c on c.slug = x.slug where c.slug is null;
  if v_unknown is not null then raise exception 'Unexpected category values; migration aborted: %', v_unknown; end if;
  foreach v_name in array array['product_tags_tag_check', 'subcategories_parent_tag_check'] loop
    v_table := case when v_name = 'product_tags_tag_check' then 'public.product_tags'::regclass else 'public.subcategories'::regclass end;
    select pg_get_expr(conbin, conrelid) into v_check from pg_constraint
      where conrelid = v_table and conname = v_name and contype = 'c';
    if v_check is null then raise exception 'Expected CHECK constraint % is missing', v_name; end if;
    select array_agg(m[1] order by m[1]) into v_literals from regexp_matches(v_check, $re$'([^']+)'$re$, 'g') m;
    if v_literals is distinct from v_expected then raise exception 'Unexpected values in constraint %: %', v_name, v_check; end if;
  end loop;
end;
$preflight$;
alter table public.product_tags drop constraint product_tags_tag_check;
alter table public.subcategories drop constraint subcategories_parent_tag_check;
alter table public.product_tags add constraint product_tags_category_fkey foreign key (tag) references public.categories(slug) on update restrict on delete restrict;
alter table public.subcategories add constraint subcategories_category_fkey foreign key (parent_tag) references public.categories(slug) on update restrict on delete restrict;
alter table public.categories enable row level security;
revoke all on public.categories from public, anon, authenticated;
grant select on public.categories to anon, authenticated;
grant insert on public.categories to authenticated;
grant update (is_active) on public.categories to authenticated;
create policy categories_public_read on public.categories for select to anon, authenticated using (true);
create policy categories_admin_insert on public.categories for insert to authenticated with check ((select public.is_admin()));
create policy categories_admin_update on public.categories for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Abort rather than replace an unreviewed implementation. Whitespace differences are ignored.
do $guard$
declare v_actual text; v_expected text := $original$

declare
  v_product_id uuid;
begin
  if trim(coalesce(p_name, '')) = ''
     or trim(coalesce(p_slug, '')) = '' then
    raise exception 'invalid_product';
  end if;

  if p_price is null
     or p_price < 0
     or p_stock is null
     or p_stock < 0
     or (p_old_price is not null and p_old_price < 0) then
    raise exception 'invalid_product_values';
  end if;

  if p_product_id is null then
    insert into public.products (
      name,
      slug,
      short_description,
      description,
      price,
      old_price,
      unit,
      origin,
      suitable_for,
      colorway,
      image_url,
      is_box,
      is_active,
      stock
    )
    values (
      trim(p_name),
      trim(p_slug),
      nullif(trim(p_short_description), ''),
      nullif(trim(p_description), ''),
      p_price,
      p_old_price,
      nullif(trim(p_unit), ''),
      nullif(trim(p_origin), ''),
      nullif(trim(p_suitable_for), ''),
      p_colorway,
      nullif(trim(p_image_url), ''),
      coalesce(p_is_box, false),
      coalesce(p_is_active, true),
      p_stock
    )
    returning id into v_product_id;
  else
    update public.products
    set
      name = trim(p_name),
      slug = trim(p_slug),
      short_description =
        nullif(trim(p_short_description), ''),
      description =
        nullif(trim(p_description), ''),
      price = p_price,
      old_price = p_old_price,
      unit = nullif(trim(p_unit), ''),
      origin = nullif(trim(p_origin), ''),
      suitable_for =
        nullif(trim(p_suitable_for), ''),
      colorway = p_colorway,
      image_url = nullif(trim(p_image_url), ''),
      is_box = coalesce(p_is_box, false),
      is_active = coalesce(p_is_active, true),
      stock = p_stock
    where id = p_product_id
    returning id into v_product_id;

    if v_product_id is null then
      raise exception 'product_not_found';
    end if;
  end if;

  delete from public.product_tags
  where product_id = v_product_id;

  insert into public.product_tags (
    product_id,
    tag
  )
  select
    v_product_id,
    selected.tag
  from unnest(
    coalesce(p_tags, array[]::text[])
  ) as selected(tag);

  delete from public.product_subcategories
  where product_id = v_product_id;

  insert into public.product_subcategories (
    product_id,
    subcategory_id
  )
  select
    v_product_id,
    selected.subcategory_id
  from unnest(
    coalesce(
      p_subcategory_ids,
      array[]::uuid[]
    )
  ) as selected(subcategory_id);

  -- Comprueba que las variantes existentes pertenezcan al producto.
  if exists (
    select 1
    from jsonb_array_elements(
      coalesce(p_variants, '[]'::jsonb)
    ) item
    where nullif(item->>'id', '') is not null
      and not exists (
        select 1
        from public.product_variants pv
        where pv.id = (item->>'id')::uuid
          and pv.product_id = v_product_id
      )
  ) then
    raise exception 'invalid_variant';
  end if;

  -- Actualiza las variantes existentes sin cambiar sus IDs.
  update public.product_variants pv
  set
    label = variant.label,
    price_delta = variant.price_delta,
    is_default = variant.is_default
  from (
    select
      (item->>'id')::uuid as id,
      trim(item->>'label') as label,
      coalesce(
        (item->>'price_delta')::numeric,
        0
      ) as price_delta,
      coalesce(
        (item->>'is_default')::boolean,
        false
      ) as is_default
    from jsonb_array_elements(
      coalesce(p_variants, '[]'::jsonb)
    ) item
    where nullif(item->>'id', '') is not null
  ) variant
  where pv.id = variant.id
    and pv.product_id = v_product_id;

  -- Elimina solamente las variantes quitadas desde el formulario.
  delete from public.product_variants pv
  where pv.product_id = v_product_id
    and not exists (
      select 1
      from jsonb_array_elements(
        coalesce(p_variants, '[]'::jsonb)
      ) item
      where nullif(item->>'id', '') is not null
        and (item->>'id')::uuid = pv.id
    );

  -- Agrega únicamente las variantes nuevas.
  insert into public.product_variants (
    product_id,
    label,
    price_delta,
    is_default
  )
  select
    v_product_id,
    trim(item->>'label'),
    coalesce(
      (item->>'price_delta')::numeric,
      0
    ),
    coalesce(
      (item->>'is_default')::boolean,
      false
    )
  from jsonb_array_elements(
    coalesce(p_variants, '[]'::jsonb)
  ) item
  where nullif(item->>'id', '') is null
    and trim(coalesce(item->>'label', '')) <> '';

  delete from public.product_nutrition
  where product_id = v_product_id;

  insert into public.product_nutrition (
    product_id,
    label,
    value,
    sort_order
  )
  select
    v_product_id,
    trim(nutrition.label),
    trim(nutrition.value),
    nutrition.sort_order
  from jsonb_to_recordset(
    coalesce(p_nutrition, '[]'::jsonb)
  ) as nutrition(
    label text,
    value text,
    sort_order integer
  )
  where trim(
    coalesce(nutrition.label, '')
  ) <> '';

  delete from public.box_items
  where box_product_id = v_product_id;

  if coalesce(p_is_box, false) then
    if exists (
      select 1
      from jsonb_to_recordset(
        coalesce(p_box_items, '[]'::jsonb)
      ) as box_item(
        product_id uuid,
        quantity integer
      )
      where box_item.product_id = v_product_id
         or box_item.quantity <= 0
    ) then
      raise exception 'invalid_box_item';
    end if;

    insert into public.box_items (
      box_product_id,
      included_product_id,
      quantity
    )
    select
      v_product_id,
      box_item.product_id,
      box_item.quantity
    from jsonb_to_recordset(
      coalesce(p_box_items, '[]'::jsonb)
    ) as box_item(
      product_id uuid,
      quantity integer
    );
  end if;

  return v_product_id;
end;
$original$;
begin
  select p.prosrc into v_actual from pg_proc p where p.oid = to_regprocedure('public.save_product_atomic(uuid,text,text,text,text,numeric,numeric,text,text,text,text,text,boolean,boolean,integer,text[],uuid[],jsonb,jsonb,jsonb)');
  if v_actual is null or regexp_replace(v_actual, '\s+', '', 'g') <> regexp_replace(v_expected, '\s+', '', 'g') then
    raise exception 'save_product_atomic differs from reviewed repository definition; migration aborted';
  end if;
end;
$guard$;
-- CREATE OR REPLACE preserves owner and existing ACL.
create or replace function public.save_product_atomic(
  p_product_id uuid,
  p_name text,
  p_slug text,
  p_short_description text,
  p_description text,
  p_price numeric,
  p_old_price numeric,
  p_unit text,
  p_origin text,
  p_suitable_for text,
  p_colorway text,
  p_image_url text,
  p_is_box boolean,
  p_is_active boolean,
  p_stock integer,
  p_tags text[],
  p_subcategory_ids uuid[],
  p_variants jsonb,
  p_nutrition jsonb,
  p_box_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product_id uuid;
  v_snapshot_text text;
  v_expected_categories jsonb;
  v_current_categories jsonb;
  v_marker_count integer;
begin
  if trim(coalesce(p_name, '')) = ''
     or trim(coalesce(p_slug, '')) = '' then
    raise exception 'invalid_product';
  end if;

  if p_price is null
     or p_price < 0
     or p_stock is null
     or p_stock < 0
     or (p_old_price is not null and p_old_price < 0) then
    raise exception 'invalid_product_values';
  end if;

  -- Lock configuration until commit; a stale form cannot create inactive links.
  perform 1 from public.categories order by slug for share;
  -- New editors send their snapshot as a reserved marker in the existing
  -- text[] signature; old callers without a marker retain their behavior.
  select count(*), min(t.tag) into v_marker_count, v_snapshot_text
  from unnest(coalesce(p_tags, array[]::text[])) t(tag)
  where left(t.tag, length('__category_snapshot__:')) = '__category_snapshot__:';
  if v_marker_count > 1 then raise exception 'category_state_changed'; end if;
  if v_marker_count = 1 then
    begin
      v_expected_categories := substring(v_snapshot_text from length('__category_snapshot__:') + 1)::jsonb;
    exception when invalid_text_representation then
      raise exception 'category_state_changed';
    end;
    select coalesce(jsonb_object_agg(c.slug, c.is_active), '{}'::jsonb)
      into v_current_categories from public.categories c;
    if v_expected_categories is distinct from v_current_categories then
      raise exception 'category_state_changed';
    end if;
    select coalesce(array_agg(t.tag), array[]::text[]) into p_tags
      from unnest(p_tags) t(tag)
      where left(t.tag, length('__category_snapshot__:')) <> '__category_snapshot__:';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_tags, array[]::text[])) t(tag)
    left join public.categories c on c.slug = t.tag
    where c.slug is null or (not c.is_active and not exists (
      select 1 from public.product_tags pt where pt.product_id = p_product_id and pt.tag = t.tag
    ))
  ) then raise exception 'invalid_or_inactive_category'; end if;
  if exists (
    select 1 from unnest(coalesce(p_subcategory_ids, array[]::uuid[])) x(id)
    left join public.subcategories s on s.id = x.id
    left join public.categories c on c.slug = s.parent_tag
    where s.id is null or c.slug is null or (not c.is_active and not exists (
      select 1 from public.product_subcategories ps where ps.product_id = p_product_id and ps.subcategory_id = x.id
    ))
  ) then raise exception 'invalid_or_inactive_subcategory'; end if;

  if p_product_id is null then
    insert into public.products (
      name,
      slug,
      short_description,
      description,
      price,
      old_price,
      unit,
      origin,
      suitable_for,
      colorway,
      image_url,
      is_box,
      is_active,
      stock
    )
    values (
      trim(p_name),
      trim(p_slug),
      nullif(trim(p_short_description), ''),
      nullif(trim(p_description), ''),
      p_price,
      p_old_price,
      nullif(trim(p_unit), ''),
      nullif(trim(p_origin), ''),
      nullif(trim(p_suitable_for), ''),
      p_colorway,
      nullif(trim(p_image_url), ''),
      coalesce(p_is_box, false),
      coalesce(p_is_active, true),
      p_stock
    )
    returning id into v_product_id;
  else
    update public.products
    set
      name = trim(p_name),
      slug = trim(p_slug),
      short_description =
        nullif(trim(p_short_description), ''),
      description =
        nullif(trim(p_description), ''),
      price = p_price,
      old_price = p_old_price,
      unit = nullif(trim(p_unit), ''),
      origin = nullif(trim(p_origin), ''),
      suitable_for =
        nullif(trim(p_suitable_for), ''),
      colorway = p_colorway,
      image_url = nullif(trim(p_image_url), ''),
      is_box = coalesce(p_is_box, false),
      is_active = coalesce(p_is_active, true),
      stock = p_stock
    where id = p_product_id
    returning id into v_product_id;

    if v_product_id is null then
      raise exception 'product_not_found';
    end if;
  end if;

  delete from public.product_tags pt using public.categories c
  where pt.product_id = v_product_id and c.slug = pt.tag and c.is_active;

  insert into public.product_tags (
    product_id,
    tag
  )
  select
    v_product_id,
    selected.tag
  from unnest(
    coalesce(p_tags, array[]::text[])
  ) as selected(tag)
  join public.categories c on c.slug = selected.tag and c.is_active;

  delete from public.product_subcategories ps using public.subcategories s, public.categories c
  where ps.product_id = v_product_id and s.id = ps.subcategory_id
    and c.slug = s.parent_tag and c.is_active;

  insert into public.product_subcategories (
    product_id,
    subcategory_id
  )
  select
    v_product_id,
    selected.subcategory_id
  from unnest(
    coalesce(
      p_subcategory_ids,
      array[]::uuid[]
    )
  ) as selected(subcategory_id)
  join public.subcategories s on s.id = selected.subcategory_id
  join public.categories c on c.slug = s.parent_tag and c.is_active;

  -- Comprueba que las variantes existentes pertenezcan al producto.
  if exists (
    select 1
    from jsonb_array_elements(
      coalesce(p_variants, '[]'::jsonb)
    ) item
    where nullif(item->>'id', '') is not null
      and not exists (
        select 1
        from public.product_variants pv
        where pv.id = (item->>'id')::uuid
          and pv.product_id = v_product_id
      )
  ) then
    raise exception 'invalid_variant';
  end if;

  -- Actualiza las variantes existentes sin cambiar sus IDs.
  update public.product_variants pv
  set
    label = variant.label,
    price_delta = variant.price_delta,
    is_default = variant.is_default
  from (
    select
      (item->>'id')::uuid as id,
      trim(item->>'label') as label,
      coalesce(
        (item->>'price_delta')::numeric,
        0
      ) as price_delta,
      coalesce(
        (item->>'is_default')::boolean,
        false
      ) as is_default
    from jsonb_array_elements(
      coalesce(p_variants, '[]'::jsonb)
    ) item
    where nullif(item->>'id', '') is not null
  ) variant
  where pv.id = variant.id
    and pv.product_id = v_product_id;

  -- Elimina solamente las variantes quitadas desde el formulario.
  delete from public.product_variants pv
  where pv.product_id = v_product_id
    and not exists (
      select 1
      from jsonb_array_elements(
        coalesce(p_variants, '[]'::jsonb)
      ) item
      where nullif(item->>'id', '') is not null
        and (item->>'id')::uuid = pv.id
    );

  -- Agrega únicamente las variantes nuevas.
  insert into public.product_variants (
    product_id,
    label,
    price_delta,
    is_default
  )
  select
    v_product_id,
    trim(item->>'label'),
    coalesce(
      (item->>'price_delta')::numeric,
      0
    ),
    coalesce(
      (item->>'is_default')::boolean,
      false
    )
  from jsonb_array_elements(
    coalesce(p_variants, '[]'::jsonb)
  ) item
  where nullif(item->>'id', '') is null
    and trim(coalesce(item->>'label', '')) <> '';

  delete from public.product_nutrition
  where product_id = v_product_id;

  insert into public.product_nutrition (
    product_id,
    label,
    value,
    sort_order
  )
  select
    v_product_id,
    trim(nutrition.label),
    trim(nutrition.value),
    nutrition.sort_order
  from jsonb_to_recordset(
    coalesce(p_nutrition, '[]'::jsonb)
  ) as nutrition(
    label text,
    value text,
    sort_order integer
  )
  where trim(
    coalesce(nutrition.label, '')
  ) <> '';

  delete from public.box_items
  where box_product_id = v_product_id;

  if coalesce(p_is_box, false) then
    if exists (
      select 1
      from jsonb_to_recordset(
        coalesce(p_box_items, '[]'::jsonb)
      ) as box_item(
        product_id uuid,
        quantity integer
      )
      where box_item.product_id = v_product_id
         or box_item.quantity <= 0
    ) then
      raise exception 'invalid_box_item';
    end if;

    insert into public.box_items (
      box_product_id,
      included_product_id,
      quantity
    )
    select
      v_product_id,
      box_item.product_id,
      box_item.quantity
    from jsonb_to_recordset(
      coalesce(p_box_items, '[]'::jsonb)
    ) as box_item(
      product_id uuid,
      quantity integer
    );
  end if;

  return v_product_id;
end;
$$;


commit;
