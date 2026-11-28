# Cara Memperbaiki Admin Registration

## Masalah
Tidak bisa create admin karena database migration belum dijalankan.

## Solusi - Ikuti Langkah-Langkah Ini:

### Langkah 1: Buka Supabase Dashboard
1. Buka browser dan pergi ke: **https://app.supabase.com**
2. Login ke akun Supabase Anda
3. Pilih project: **crsxttkzonqakgouckdg**

### Langkah 2: Buka SQL Editor
1. Di sidebar kiri, cari dan klik **"SQL Editor"**
2. Klik tombol **"New Query"** (atau tombol + biru)

### Langkah 3: Copy Paste SQL Code
Copy semua code SQL di bawah ini dan paste ke SQL Editor:

```sql
-- Add new columns to admin_users if they don't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'email'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN email text UNIQUE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'full_name'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN full_name text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'is_active'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN is_active boolean DEFAULT true;
  END IF;
END $$;

-- Function: Check if username is available
CREATE OR REPLACE FUNCTION check_username_available(p_username text)
RETURNS boolean
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN NOT EXISTS (
    SELECT 1 FROM admin_users WHERE LOWER(username) = LOWER(p_username)
  );
END;
$$;

-- Function: Register new admin
CREATE OR REPLACE FUNCTION register_new_admin(
  p_username text,
  p_password text,
  p_email text DEFAULT NULL,
  p_full_name text DEFAULT NULL
)
RETURNS TABLE(admin_id uuid, username text, email text, success boolean, message text)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_admin_id uuid;
  v_username_clean text;
  v_email_clean text;
BEGIN
  v_username_clean := TRIM(p_username);
  v_email_clean := TRIM(LOWER(p_email));

  IF v_username_clean = '' OR v_username_clean IS NULL THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username is required';
    RETURN;
  END IF;

  IF LENGTH(v_username_clean) < 3 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username must be at least 3 characters';
    RETURN;
  END IF;

  IF NOT check_username_available(v_username_clean) THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username is already taken';
    RETURN;
  END IF;

  IF p_password IS NULL OR LENGTH(p_password) < 6 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Password must be at least 6 characters';
    RETURN;
  END IF;

  IF v_email_clean IS NOT NULL AND v_email_clean != '' THEN
    IF v_email_clean !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
      RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Invalid email format';
      RETURN;
    END IF;

    IF EXISTS (SELECT 1 FROM admin_users WHERE LOWER(email) = v_email_clean) THEN
      RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Email is already registered';
      RETURN;
    END IF;
  END IF;

  INSERT INTO admin_users (username, password_hash, email, full_name, is_active)
  VALUES (
    v_username_clean,
    crypt(p_password, gen_salt('bf')),
    NULLIF(v_email_clean, ''),
    NULLIF(TRIM(p_full_name), ''),
    true
  )
  RETURNING id INTO v_admin_id;

  RETURN QUERY
  SELECT
    v_admin_id,
    v_username_clean,
    v_email_clean,
    true,
    'Admin account created successfully'::text;
END;
$$;

UPDATE admin_users
SET is_active = true
WHERE is_active IS NULL;
```

### Langkah 4: Jalankan SQL
1. Setelah paste code di atas, klik tombol **"Run"** (atau tekan Ctrl+Enter / Cmd+Enter)
2. Tunggu beberapa detik
3. Anda akan melihat pesan "Success" di bagian bawah

### Langkah 5: Test Admin Registration
1. Kembali ke aplikasi Anda
2. Buka halaman `/admin/register`
3. Coba masukkan username baru
4. Sekarang seharusnya sudah bisa create admin!

## Verifikasi Berhasil

Jika berhasil, Anda akan melihat:
- ✅ **Centang hijau** ketika username available
- ❌ **X merah** ketika username sudah dipakai
- Bisa registrasi admin baru tanpa error

## Troubleshooting

### Jika Masih Error:
1. **Check di SQL Editor apakah ada error message** - baca error nya dan share ke saya
2. **Refresh halaman** admin registration
3. **Check browser console** (tekan F12, buka tab Console)

### Jika Tidak Punya Akses Supabase Dashboard:
Minta orang yang punya akses untuk:
1. Buka Supabase Dashboard
2. Pergi ke SQL Editor
3. Copy paste code SQL di atas
4. Klik Run

## Butuh Bantuan Lebih Lanjut?
Jika masih ada masalah:
1. Screenshot error yang muncul
2. Copy paste error message dari browser console
3. Share ke saya untuk bantuan lebih lanjut

---

**PENTING:** Setelah migration berhasil, admin registration akan bekerja dengan sempurna!
