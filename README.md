# GearCheck PWA

Mobile-native minimal Progressive Web App (PWA) สำหรับตรวจเช็คอุปกรณ์ถ่ายภาพและสตูดิโอ (อ้างอิงรายการอุปกรณ์ 50 รายการจากเอกสาร Google Docs)

## ฟีเจอร์หลัก
- **Offline-First & Mobile-Native PWA**: ติดตั้งลงหน้าจอโฮม iOS/Android ได้ทันที ใช้งานมือเดียวสะดวกด้วย Bottom Tab Bar 4 แท็บ และทำงานได้แม้ไม่มีเน็ตหน้างาน
- **วิธีการตรวจเช็คที่ทันสมัย**:
  - จัดหมวดหมู่อัตโนมัติ 7 หมวด พร้อมยอดชำรุดเดิม 5 รายการ
  - แตะ 1 ครั้งเพื่อติ๊กครบ (One-Tap Check) หรือเปิด Bottom Sheet เพื่อปรับจำนวน/แจ้งชำรุด/ถ่ายรูปหลักฐาน
  - สแกน QR Code ผ่านกล้องมือถือ + สร้างและสั่งปริ้นท์สติกเกอร์ QR (`GC-001` ถึง `GC-050`)
  - เทียบยอด **Check-Out (ก่อนออกกอง)** vs **Check-In (เก็บของกลับ)** อัตโนมัติ
  - รองรับผู้ตรวจเช็คหลายคนลงชื่อพร้อมเวลา และบันทึกรายการสั่งเพิ่ม + ส่งออก CSV/พิมพ์รายงาน
- **ระบบกำหนดสิทธิ์ (RBAC)**: แยก 3 ระดับ (`Admin`, `Inspector`, `Viewer`) พร้อม Supabase Postgres Row Level Security (RLS) และโหมดสลับสิทธิ์ทดสอบทันทีในเครื่อง

## การรันในเครื่อง
```bash
npm install
npm run dev
```

## การเปิดใช้ Supabase + Google Login ฟรี (Production)
1. สร้างโปรเจกต์ฟรีที่ [Supabase](https://supabase.com)
2. นำไฟล์ `supabase/schema.sql` ไปรันใน **SQL Editor** เพื่อสร้างตารางและ RLS Policies
3. ไปที่ **Authentication → Providers → Google** แล้วเปิดใช้งาน (ฟรี ไม่มีค่าใช้จ่าย)
4. คัดลอก `.env.example` เป็น `.env` แล้วใส่ `VITE_SUPABASE_URL` และ `VITE_SUPABASE_ANON_KEY`
