# Supabase SQL Setup Guide for Saffron & Ember

This website is **already connected** to **`Shripan's Project` (`yzdkyujlvkinqeomlerq`)** using **Supabase PostgreSQL + Auth + Realtime**.

## Live Schema Summary ([supabase/schema.sql](supabase/schema.sql))
All restaurant objects are isolated with a `restaurant_` prefix so they coexist cleanly with other apps in the same Supabase project:

- **`public.restaurant_config`** — Restaurant branding, currency, tax, service charge, and QR Base URL (1 row).
- **`public.restaurant_staff`** — Staff access roles (`admin` or `kitchen`).
- **`public.restaurant_tables`** — All dine-in tables with unique rotatable QR tokens (staff-only read).
- **`public.restaurant_menu_items`** — Full menu catalog, prices, dietary flags, add-ons & stock status.
- **`public.restaurant_orders`** — Dine-in orders with auto-increment `order_no` & RLS token validation.
- **`public.restaurant_service_alerts`** — Live `waiter`, `water`, and `bill` requests per table.
- **`restaurant_private.*`** — Non-exposed `SECURITY DEFINER` helpers (`is_staff`, `is_admin`, `is_valid_table_token`).
- **`public.get_public_restaurant_table(code)`** — Public RPC returning non-secret table metadata only.

## Granting Extra Staff Accounts
After creating a user via **Authentication → Users** (or Staff Login → Create Account), run in **SQL Editor**:

```sql
insert into public.restaurant_staff (user_id, email, display_name, role)
values ('USER_UUID', 'kitchen@restaurant.com', 'Kitchen Tablet', 'kitchen')
on conflict (user_id) do update set role = excluded.role;
```

## Real Customer Phones Checklist
In **Supabase Dashboard → Authentication → Sign In / Providers**, make sure **Anonymous Sign-Ins** is switched **ON** so new diners scanning table QRs can order without logging in.
