# Supabase LaundryOS

Konfigurasi lokal memakai format `config.jsonc` (Supabase CLI 3.x). File ini sudah diatur:

- `auth.enable_signup = false` — tidak ada registrasi mandiri; akun dibuat owner.
- `auth.minimum_password_length = 8`.
- `site_url = http://localhost:3000` dengan redirect lokal yang diizinkan.

## Perintah

```bash
npx supabase start          # jalankan stack lokal (butuh Docker)
npx supabase status         # lihat URL dan key lokal
npx supabase db reset       # terapkan ulang migration + seed.sql
npx supabase stop
```

Untuk menulis tipe database ke aplikasi:

```bash
npm run supabase:types
```

## Migration

- `migrations/20261223000001_foundation_schema.sql` — seluruh tabel PRD §7.3 + kolom aditif, constraint, index, trigger `updated_at`.
- `migrations/20261223000002_permission_helpers.sql` — `private.current_profile_id()`, `private.is_active_user()`, `private.has_permission(code)`.
- `migrations/20261223000003_rls_policies.sql` — RLS untuk semua tabel public.

Jangan edit migration yang sudah diterapkan; tambahkan migration baru.

## Seed

`seed.sql` mengisi role, permission + matrix, kategori pengeluaran, kategori inventaris, template QC default + 6 item, dan settings default. Seed **tidak** membuat akun pengguna.

## Membuat owner pertama

1. Buka Studio `http://127.0.0.1:54323` → Authentication → Add user (centang auto-confirm).
2. Jalankan di SQL Editor:

   ```sql
   insert into public.profiles (id, email, full_name, role_id)
   select u.id, lower(u.email), 'Nama Owner', r.id
   from auth.users u
   cross join public.roles r
   where u.email = 'owner@laundryanda.id'
     and r.name = 'OWNER';
   ```

3. Login melalui `http://localhost:3000/login`.
