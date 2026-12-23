-- LaundryOS — Seed lokal/test (Fase 1 Foundation).
-- Tidak ada akun pengguna dengan password default. Buat akun owner pertama
-- secara manual melalui Supabase Studio / Admin API lalu buat profilnya.

-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------

insert into public.roles (name, description) values
  ('OWNER', 'Pemilik bisnis dengan akses penuh termasuk pengaturan, karyawan, dan laporan keuangan.'),
  ('ADMIN', 'Mengelola operasional harian, pesanan, pelanggan, layanan, pembayaran, dan pengeluaran.'),
  ('OPERATOR', 'Menjalankan operasional laundry: pesanan, workflow, QC, dan scan QR.')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

insert into public.permissions (code, description) values
  ('dashboard.view', 'Melihat dasbor operasional'),
  ('dashboard.financial.view', 'Melihat ringkasan finansial di dasbor'),
  ('orders.view', 'Melihat pesanan'),
  ('orders.create', 'Membuat pesanan'),
  ('orders.update', 'Mengubah pesanan pada status RECEIVED'),
  ('orders.cancel', 'Membatalkan pesanan'),
  ('orders.correct', 'Koreksi pesanan setelah diproses'),
  ('orders.recalculate', 'Menghitung ulang total pesanan'),
  ('customers.view', 'Melihat data pelanggan'),
  ('customers.manage', 'Menambah dan mengubah data pelanggan'),
  ('services.view', 'Melihat layanan'),
  ('services.manage', 'Mengelola layanan dan harga'),
  ('workflow.view', 'Melihat antrean dan status operasional'),
  ('workflow.transition', 'Mengubah status workflow pesanan'),
  ('workflow.correct', 'Koreksi status workflow pesanan'),
  ('payments.view', 'Melihat pembayaran'),
  ('payments.manage', 'Mencatat pembayaran'),
  ('payments.verify', 'Memverifikasi atau menolak pembayaran digital'),
  ('payments.reverse', 'Melakukan reversal pembayaran'),
  ('expenses.view', 'Melihat pengeluaran'),
  ('expenses.create', 'Mencatat pengeluaran'),
  ('expenses.manage', 'Mengelola dan membatalkan pengeluaran'),
  ('inventory.view', 'Melihat inventaris'),
  ('inventory.manage', 'Mengelola inventaris dan transaksi stok'),
  ('employees.view', 'Melihat data karyawan'),
  ('employees.manage', 'Mengelola akun dan role karyawan'),
  ('qc.view', 'Melihat data quality control'),
  ('qc.perform', 'Melakukan inspeksi quality control'),
  ('reports.operational.view', 'Melihat laporan operasional'),
  ('reports.financial.view', 'Melihat laporan keuangan'),
  ('reports.export', 'Mengekspor laporan'),
  ('settings.view', 'Melihat pengaturan bisnis'),
  ('settings.manage', 'Mengubah pengaturan bisnis'),
  ('audit.view', 'Melihat audit log'),
  ('notifications.view', 'Melihat notifikasi'),
  ('qr.scan', 'Memindai QR pesanan'),
  ('ai.use', 'Menggunakan AI assistant (opsional pasca-MVP)')
on conflict (code) do nothing;

-- ---------------------------------------------------------------------------
-- Role permission matrix (selaras dengan src/lib/permissions/codes.ts)
-- ---------------------------------------------------------------------------

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.name = 'OWNER'
on conflict (role_id, permission_id) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'dashboard.view',
  'orders.view', 'orders.create', 'orders.update', 'orders.cancel', 'orders.recalculate',
  'customers.view', 'customers.manage',
  'services.view',
  'workflow.view', 'workflow.transition',
  'payments.view', 'payments.manage', 'payments.verify',
  'expenses.view', 'expenses.create',
  'inventory.view',
  'qc.view', 'qc.perform',
  'reports.operational.view', 'reports.export',
  'notifications.view',
  'qr.scan',
  'ai.use'
)
where r.name = 'ADMIN'
on conflict (role_id, permission_id) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'dashboard.view',
  'orders.view',
  'customers.view',
  'services.view',
  'workflow.view', 'workflow.transition',
  'inventory.view',
  'qc.view', 'qc.perform',
  'notifications.view',
  'qr.scan'
)
where r.name = 'OPERATOR'
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- Kategori pengeluaran default
-- ---------------------------------------------------------------------------

insert into public.expense_categories (name, description) values
  ('Bahan laundry', 'Detergen, pewangi, dan bahan habis pakai'),
  ('Listrik', 'Tagihan listrik operasional'),
  ('Air', 'Tagihan air operasional'),
  ('Gaji', 'Gaji dan upah karyawan'),
  ('Sewa', 'Sewa tempat dan bangunan'),
  ('Perawatan mesin', 'Servis dan perawatan mesin laundry'),
  ('Transportasi', 'Biaya transportasi operasional'),
  ('Lain-lain', 'Pengeluaran lain yang tidak masuk kategori utama')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- Kategori inventaris default
-- ---------------------------------------------------------------------------

insert into public.inventory_categories (name, description) values
  ('Detergen', 'Bahan pembersih utama'),
  ('Pewangi', 'Pewangi dan pelembut kain'),
  ('Plastik', 'Plastik kemasan dan kantong'),
  ('Lain-lain', 'Bahan pendukung lainnya')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- Template QC default + 6 item checklist
-- ---------------------------------------------------------------------------

do $$
declare
  v_template_id uuid;
begin
  select id into v_template_id
  from public.qc_templates
  where name = 'Pemeriksaan Standar'
  limit 1;

  if v_template_id is null then
    insert into public.qc_templates (name, service_id, is_active)
    values ('Pemeriksaan Standar', null, true)
    returning id into v_template_id;

    insert into public.qc_template_items (template_id, label, is_required, sort_order)
    values
      (v_template_id, 'Jumlah pakaian sesuai', true, 1),
      (v_template_id, 'Pakaian bersih', true, 2),
      (v_template_id, 'Pakaian kering', true, 3),
      (v_template_id, 'Pesanan sudah disetrika jika termasuk layanan', true, 4),
      (v_template_id, 'Tidak ada pakaian tertukar', true, 5),
      (v_template_id, 'Pengemasan selesai', true, 6);
  end if;

  insert into public.business_settings (setting_key, setting_value)
  values ('qc.default_template_id', to_jsonb(v_template_id))
  on conflict (setting_key) do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- Settings default
-- ---------------------------------------------------------------------------

insert into public.business_settings (setting_key, setting_value) values
  ('business.name', to_jsonb('LaundryOS'::text)),
  ('business.logo_path', 'null'::jsonb),
  ('business.address', to_jsonb(''::text)),
  ('business.phone', to_jsonb(''::text)),
  ('business.email', to_jsonb(''::text)),
  ('locale.timezone', to_jsonb('Asia/Jakarta'::text)),
  ('locale.currency', to_jsonb('IDR'::text)),
  ('order.number_format', to_jsonb('LDR-{YYYYMMDD}-{SEQ:4}'::text)),
  ('order.default_due_hours', to_jsonb(48)),
  ('receipt.format', jsonb_build_object(
    'paper', '80mm',
    'show_logo', true,
    'show_qr', true,
    'footer', 'Terima kasih'
  )),
  ('inventory.allow_negative_stock', to_jsonb(false)),
  ('pricing.rounding', to_jsonb('ROUND_HALF_UP'::text)),
  ('notifications.due_soon_hours', to_jsonb(24)),
  ('ai_assistant_enabled', to_jsonb(false))
on conflict (setting_key) do nothing;
