-- EMPTY DISPOSABLE LOCAL DATABASE ONLY. Never run this fixture in Supabase.
\set ON_ERROR_STOP on
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
end; $$;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
create table profiles (id uuid primary key, role text);
create function public.is_admin() returns boolean language sql security definer stable as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
insert into profiles values ('00000000-0000-0000-0000-000000000001','admin'), ('00000000-0000-0000-0000-000000000002','customer');
create type order_fulfillment as enum ('envio','retiro');
create type order_payment as enum ('efectivo','transferencia','mercadopago','tarjeta');
create type order_status as enum ('pendiente','confirmado','en_preparacion','en_camino','entregado','cancelado');
create table products (id uuid primary key default gen_random_uuid(), name text, price numeric(10,2), stock integer, is_active boolean default true);
create table product_variants (id uuid primary key, product_id uuid, label text, price_delta numeric);
create table carts (id uuid primary key default gen_random_uuid(), user_id uuid, guest_token uuid);
create table cart_items (id uuid primary key default gen_random_uuid(), cart_id uuid, product_id uuid, variant_id uuid, quantity integer);
create table orders (id uuid primary key default gen_random_uuid(), user_id uuid, fulfillment order_fulfillment, payment_method order_payment,
  address text, neighborhood text, pickup_point text, shipping_cost numeric(10,2), shipping_distance_km numeric,
  total numeric(10,2), status order_status, customer_name text, customer_phone text, whatsapp_message text);
create table order_items (id uuid primary key default gen_random_uuid(), order_id uuid, product_id uuid, variant_id uuid, product_name_snapshot text, unit_price numeric(10,2), quantity integer);
-- Existing installations already have this table, maintained outside schema.sql.
create table shipping_settings (id uuid primary key default gen_random_uuid(), free_shipping_threshold numeric(10,2));
insert into shipping_settings (free_shipping_threshold) values (30000);

\ir ../supabase/migrations/20260919_atomic_order_checkout.sql
\ir ../supabase/migrations/20260919_manual_shipping_quotes.sql
\ir ../supabase/migrations/20261008_03_guest_order_checkout.sql
\ir ../supabase/migrations/20261107_free_shipping_promotion.sql

do $$
begin
  if (select free_shipping_enabled from shipping_settings) then raise exception 'Promotion enabled by migration'; end if;
  if (select free_shipping_threshold from shipping_settings) <> 30000 then raise exception 'Threshold lost'; end if;
  if has_function_privilege('anon', 'public.shipping_promotion_applies(order_fulfillment,numeric)', 'execute')
    or has_function_privilege('authenticated', 'public.create_order_from_cart(uuid,order_fulfillment,order_payment,text,text,text,numeric,numeric,numeric)', 'execute')
    or has_function_privilege('anon', 'public.create_guest_order_from_cart(uuid,text,text,order_fulfillment,order_payment,text,text,text,numeric,numeric,numeric,boolean)', 'execute')
    or has_function_privilege('authenticated', 'public.create_shipping_quote_from_cart(uuid,order_payment,text,text,numeric)', 'execute')
    or has_function_privilege('authenticated', 'public.confirm_shipping_quote_order(uuid,numeric)', 'execute') then
    raise exception 'Public order RPC access';
  end if;
end;
$$;

-- 96 combinations: enabled, subtotal, fulfillment, identity, payment, manual.
do $$
declare
  active boolean; subtotal numeric; delivery order_fulfillment; guest boolean;
  payment order_payment; manual boolean; eligible boolean; pending boolean;
  cost numeric; expected_total numeric; product uuid; cart uuid; token uuid; customer uuid;
  result record; saved orders%rowtype; cases integer := 0;
begin
  insert into products (name,price,stock) values ('Fixture',1,1000) returning id into product;
  foreach active in array array[false,true] loop
  foreach subtotal in array array[24500,30000,35000] loop
  foreach delivery in array array['envio','retiro']::order_fulfillment[] loop
  foreach guest in array array[false,true] loop
  foreach payment in array array['efectivo','transferencia']::order_payment[] loop
  foreach manual in array array[false,true] loop
    update shipping_settings set free_shipping_enabled = active;
    update products set price = subtotal, stock = 1000 where id = product;
    token := gen_random_uuid(); customer := gen_random_uuid();
    insert into carts (user_id,guest_token) values (case when guest then null else customer end,case when guest then token else null end) returning id into cart;
    insert into cart_items (cart_id,product_id,quantity) values (cart,product,1);
    eligible := active and delivery = 'envio' and subtotal >= 30000;
    pending := manual and delivery = 'envio' and not eligible;
    cost := case when delivery = 'retiro' or eligible or pending then 0 else 2750 end;
    if guest then
      select * into result from create_guest_order_from_cart(token,'Cliente de prueba','3581234567',delivery,payment,'Dirección ficticia','',null,2750,5,subtotal,manual and delivery = 'envio');
    elsif manual and delivery = 'envio' then
      select * into result from create_shipping_quote_from_cart(customer,payment,'Dirección ficticia','',subtotal);
    else
      select * into result from create_order_from_cart(customer,delivery,payment,'Dirección ficticia','',null,2750,5,subtotal);
    end if;
    select * into saved from orders where id = result.order_id;
    expected_total := subtotal - case when payment = 'efectivo' then round(subtotal*0.1) else 0 end + cost;
    if saved.shipping_cost <> cost or saved.total <> expected_total or saved.shipping_pending <> pending then
      raise exception 'Mismatch active=%, subtotal=%, delivery=%, guest=%, payment=%, manual=%: %', active,subtotal,delivery,guest,payment,manual,row_to_json(saved);
    end if;
    if (select sum(unit_price*quantity) from order_items where order_id = saved.id) <> subtotal then raise exception 'Wrong stored subtotal'; end if;
    if exists(select 1 from cart_items where cart_id = cart) then raise exception 'Cart not cleared'; end if;
    if (select stock from products where id = product) <> (case when pending then 1000 else 999 end) then raise exception 'Wrong stock reservation'; end if;
    cases := cases + 1;
  end loop; end loop; end loop; end loop; end loop; end loop;
  raise notice 'PASS: % checkout combinations',cases;
end;
$$;

-- Pending manual orders use current settings at confirmation, for both identities.
do $$
declare guest boolean; active boolean; product uuid; cart uuid; customer uuid; token uuid; result record; confirmed record; expected numeric;
begin
  foreach guest in array array[false,true] loop
  foreach active in array array[false,true] loop
    update shipping_settings set free_shipping_enabled=false;
    insert into products (name,price,stock) values ('Manual',35000,10) returning id into product;
    token:=gen_random_uuid(); customer:=gen_random_uuid();
    insert into carts(user_id,guest_token) values(case when guest then null else customer end,case when guest then token else null end) returning id into cart;
    insert into cart_items(cart_id,product_id,quantity) values(cart,product,1);
    if guest then
      select * into result from create_guest_order_from_cart(token,'Cliente de prueba','3581234567','envio','efectivo','Dirección ficticia','',null,0,null,35000,true);
    else
      select * into result from create_shipping_quote_from_cart(customer,'efectivo','Dirección ficticia','',35000);
    end if;
    update shipping_settings set free_shipping_enabled=active;
    select * into confirmed from confirm_shipping_quote_order(result.order_id,5000);
    expected:=31500 + case when active then 0 else 5000 end;
    if confirmed.confirmed_total <> expected or (select total from orders where id=result.order_id) <> expected
      or (select shipping_cost from orders where id=result.order_id) <> (case when active then 0 else 5000 end)
      or (select shipping_pending from orders where id=result.order_id)
      or (select stock from products where id=product) <> 9 then raise exception 'Manual confirmation mismatch'; end if;
  end loop; end loop;
end;
$$;

-- Stale automatic free quotes fail instead of silently remaining free.
do $$
declare product uuid; cart uuid; customer uuid:=gen_random_uuid(); token uuid:=gen_random_uuid(); guest boolean;
begin
  update shipping_settings set free_shipping_enabled=false;
  foreach guest in array array[false,true] loop
    insert into products(name,price,stock) values('Stale',35000,10) returning id into product;
    insert into carts(user_id,guest_token) values(case when guest then null else customer end,case when guest then token else null end) returning id into cart;
    insert into cart_items(cart_id,product_id,quantity) values(cart,product,1);
    begin
      if guest then
        perform * from create_guest_order_from_cart(token,'Cliente de prueba','3581234567','envio','transferencia','Dirección ficticia','',null,0,null,35000,false);
      else
        perform * from create_order_from_cart(customer,'envio','transferencia','Dirección ficticia','',null,0,null,35000);
      end if;
      raise exception 'Stale free quote accepted';
    exception when raise_exception then
      if sqlerrm <> 'shipping_changed' then raise; end if;
    end;
  end loop;
  update shipping_settings set free_shipping_enabled=true;
  update shipping_settings set free_shipping_enabled=false;
  if (select free_shipping_threshold from shipping_settings) <> 30000 then raise exception 'Toggle erased threshold'; end if;
  begin
    update shipping_settings set free_shipping_enabled=true,free_shipping_threshold=null;
    raise exception 'Enabled without threshold';
  exception when check_violation then null; end;
end;
$$;

set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
set role authenticated;
do $$ declare changed integer; begin
  update public.shipping_settings set free_shipping_enabled=true;
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'Customer changed promotion'; end if;
end; $$;
reset role;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
set role authenticated;
update public.shipping_settings set free_shipping_enabled=true;
reset role;
select 'PASS: checkout matrix, manual confirmations, totals, stock, ACLs, RLS and defaults' as result;
