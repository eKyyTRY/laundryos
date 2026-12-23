// Membuat akun login OWNER pertama (atau memperbaiki profil owner) di Supabase.
// Pemakaian:
//   node --env-file=.env.local scripts/create-owner.mjs <email> <password> [nama]
// Tidak menyimpan kredensial di repository; gunakan hanya untuk lokal/staging.

import { createClient } from "@supabase/supabase-js";

const [emailArg, passwordArg, nameArg] = process.argv.slice(2);
const email = (emailArg ?? "").trim().toLowerCase();
const password = passwordArg ?? "";
const fullName = (nameArg ?? "Owner").trim() || "Owner";

if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("Email tidak valid. Contoh: node --env-file=.env.local scripts/create-owner.mjs admin@gmail.com password123 Admin");
  process.exit(1);
}
if (password.length < 8) {
  console.error("Password minimal 8 karakter.");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceRoleKey) {
  console.error("Isi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di .env.local terlebih dahulu.");
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: role, error: roleError } = await supabase
  .from("roles")
  .select("id")
  .eq("name", "OWNER")
  .maybeSingle();
if (roleError || !role) {
  console.error("Role OWNER tidak ditemukan. Jalankan migration dan seed terlebih dahulu (npm run supabase:reset).");
  process.exit(1);
}

let userId = null;
const { data: created, error: createError } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName },
});

if (!createError && created?.user) {
  userId = created.user.id;
} else {
  const message = (createError?.message ?? "").toLowerCase();
  if (!message.includes("already") && !message.includes("registered") && !message.includes("exists")) {
    console.error("Gagal membuat akun Auth:", createError?.message ?? "kesalahan tidak diketahui");
    process.exit(1);
  }
  const { data: listed, error: listError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listError) {
    console.error("Gagal membaca daftar user Auth:", listError.message);
    process.exit(1);
  }
  const existing = (listed?.users ?? []).find((user) => (user.email ?? "").toLowerCase() === email);
  if (!existing) {
    console.error("Email sudah terdaftar tetapi user Auth tidak ditemukan.");
    process.exit(1);
  }
  userId = existing.id;
  const { error: updateError } = await supabase.auth.admin.updateUserById(userId, {
    password,
    email_confirm: true,
    ban_duration: "none",
    user_metadata: { full_name: fullName },
  });
  if (updateError) {
    console.error("Gagal memperbarui akun Auth:", updateError.message);
    process.exit(1);
  }
}

const { error: profileError } = await supabase.from("profiles").upsert(
  {
    id: userId,
    email,
    full_name: fullName,
    role_id: role.id,
    is_active: true,
    employment_status: "ACTIVE",
  },
  { onConflict: "id" },
);
if (profileError) {
  console.error("Akun Auth dibuat, tetapi profil gagal disimpan:", profileError.message);
  process.exit(1);
}

console.log(`Akun OWNER siap dipakai login: ${email}`);
console.log("Buka /login lalu masuk dengan email dan password tersebut.");
