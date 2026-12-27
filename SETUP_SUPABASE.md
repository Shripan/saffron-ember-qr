# Supabase SQL Setup Guide for Saffron & Ember

This website is wired directly to **Supabase PostgreSQL + Auth + Realtime** (zero build step, works straight on GitHub Pages!).

## 1. Create a Free Supabase Project
1. Go to [supabase.com](https://supabase.com/) → **Start your project** → **New project**.
2. Name it `saffron-ember-qr`, set a strong database password, and pick the region closest to you (e.g. **Mumbai / ap-south-1**).

## 2. Run the SQL Schema & Seed Data
1. In your Supabase Dashboard, open **SQL Editor → New query**.
2. Copy the entire contents of [supabase/schema.sql](supabase/schema.sql) and click **Run**.
   - Creates 6 tables (`restaurant_config`, `staff_profiles`, `restaurant_tables`, `menu_items`, `orders`, `service_alerts`)
   - Configures Row Level Security (RLS) with QR token verification
   - Adds `get_public_table()` RPC so secret QR tokens are never exposed to diners
   - Enables **Supabase Realtime** on all tables
   - Seeds your restaurant info, 8 tables (`T-01`–`T-08`), and 12 dishes!

## 3. Enable Auth Providers
In **Authentication → Sign In / Providers**:
- Enable **Anonymous Sign-Ins** *(so diners scanning QRs order with zero login screen)*
- Keep **Email** enabled *(for Kitchen & Admin staff login)*

## 4. Connect the Website to Supabase
1. Copy your **Project URL** and **anon public key** from **Project Settings → API**.
2. Either:
   - **Quick connect:** Open **Staff Portal (`#/tables`) → Local Demo · Connect Supabase**, paste both values, and click **Connect Supabase**; OR
   - **Permanent (for all customer phones):** Paste them into [js/supabase-config.js](js/supabase-config.js) and push to GitHub.

## 5. Grant Your Admin Account
1. Sign up once via **Staff Login → Create Account** inside the app.
2. Copy the exact SQL snippet shown in the modal (with your User UUID) and run it in Supabase **SQL Editor**:

```sql
insert into public.staff_profiles (user_id, email, display_name, role)
values ('YOUR_USER_UUID', 'you@example.com', 'Owner', 'admin')
on conflict (user_id) do update set role = 'admin';
```

3. Click **Sign Out** and **Sign In** again — you now have full live SQL + Realtime access across every customer phone and kitchen tablet!
