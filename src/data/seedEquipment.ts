import { EquipmentItem, UserProfile } from '../types/inventory';

const makeQr = (no: number) => `GC-${String(no).padStart(3, '0')}`;

export const SEED_EQUIPMENT: EquipmentItem[] = [
  { id: 'eq-01', itemNo: 1, qrCode: makeQr(1), name: 'กล้อง Sony A7 IV', category: 'cameras', expectedQty: 2, defaultDamagedQty: 0, active: true },
  { id: 'eq-02', itemNo: 2, qrCode: makeQr(2), name: 'กล้อง Nikon Z6 II', category: 'cameras', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-03', itemNo: 3, qrCode: makeQr(3), name: 'กล้อง Nikon D810', category: 'cameras', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-04', itemNo: 4, qrCode: makeQr(4), name: 'กล้อง Nikon D3000', category: 'cameras', expectedQty: 1, defaultDamagedQty: 0, active: true },

  { id: 'eq-05', itemNo: 5, qrCode: makeQr(5), name: 'เลนส์ Sony 24-70 F2.8', category: 'lenses', expectedQty: 2, defaultDamagedQty: 0, active: true },
  { id: 'eq-06', itemNo: 6, qrCode: makeQr(6), name: 'เลนส์ Sony Kit 28-70 F3.5-5.6', category: 'lenses', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-07', itemNo: 7, qrCode: makeQr(7), name: 'เลนส์ Sony 85mm F1.4', category: 'lenses', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-08', itemNo: 8, qrCode: makeQr(8), name: 'เลนส์ Nikon 70-200', category: 'lenses', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-09', itemNo: 9, qrCode: makeQr(9), name: 'เลนส์ Nikon 50', category: 'lenses', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-10', itemNo: 10, qrCode: makeQr(10), name: 'เลนส์ Nikon 85 F1.4', category: 'lenses', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-11', itemNo: 11, qrCode: makeQr(11), name: 'เลนส์ Nikon 20 F1.8', category: 'lenses', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-12', itemNo: 12, qrCode: makeQr(12), name: 'เลนส์ Nikon 14-24', category: 'lenses', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-13', itemNo: 13, qrCode: makeQr(13), name: 'เลนส์ Nikon 24-120', category: 'lenses', expectedQty: 1, defaultDamagedQty: 0, active: true },

  { id: 'eq-14', itemNo: 14, qrCode: makeQr(14), name: 'ทิกเกอร์ GD เก่า', category: 'flash_triggers', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-15', itemNo: 15, qrCode: makeQr(15), name: 'ทิกเกอร์ GD N', category: 'flash_triggers', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-16', itemNo: 16, qrCode: makeQr(16), name: 'ทิกเกอร์ GD S', category: 'flash_triggers', expectedQty: 1, defaultDamagedQty: 1, defaultNote: 'ชำรุด 1 (อ้างอิง 10 เม.ย. 69)', active: true },
  { id: 'eq-17', itemNo: 17, qrCode: makeQr(17), name: 'ทิกเกอร์ GD เก่า x1', category: 'flash_triggers', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-18', itemNo: 18, qrCode: makeQr(18), name: 'แฟลชหัวค้อน Nikon', category: 'flash_triggers', expectedQty: 2, defaultDamagedQty: 1, defaultNote: 'ชำรุด 1 (อ้างอิง 10 เม.ย. 69)', active: true },
  { id: 'eq-19', itemNo: 19, qrCode: makeQr(19), name: 'แฟลชหัวค้อน TT685II', category: 'flash_triggers', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-20', itemNo: 20, qrCode: makeQr(20), name: 'AD 200', category: 'flash_triggers', expectedQty: 1, defaultDamagedQty: 1, defaultNote: 'ชำรุด 1 (อ้างอิง 10 เม.ย. 69)', active: true },
  { id: 'eq-21', itemNo: 21, qrCode: makeQr(21), name: 'AD 600', category: 'flash_triggers', expectedQty: 2, defaultDamagedQty: 0, active: true },
  { id: 'eq-22', itemNo: 22, qrCode: makeQr(22), name: 'แฟลชหัวค้อน Godox VS60 II Kit', category: 'flash_triggers', expectedQty: 1, defaultDamagedQty: 0, active: true },

  { id: 'eq-23', itemNo: 23, qrCode: makeQr(23), name: 'Nanlite FS-300B', category: 'studio_lighting', expectedQty: 2, defaultDamagedQty: 0, active: true },
  { id: 'eq-24', itemNo: 24, qrCode: makeQr(24), name: 'ไฟนำ 400D', category: 'studio_lighting', expectedQty: 3, defaultDamagedQty: 0, active: true },
  { id: 'eq-25', itemNo: 25, qrCode: makeQr(25), name: 'My Passport 2T', category: 'storage_filters', expectedQty: 1, ownerTag: 'เฟิร์ส', defaultDamagedQty: 0, active: true },
  { id: 'eq-26', itemNo: 26, qrCode: makeQr(26), name: 'Nanlite FS-150', category: 'studio_lighting', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-27', itemNo: 27, qrCode: makeQr(27), name: 'Nanlite BM-PJ19', category: 'studio_lighting', expectedQty: 1, defaultDamagedQty: 0, active: true },

  { id: 'eq-28', itemNo: 28, qrCode: makeQr(28), name: 'แบตกล้อง Sony', category: 'power_cables', expectedQty: 3, defaultDamagedQty: 0, active: true },
  { id: 'eq-29', itemNo: 29, qrCode: makeQr(29), name: 'แบตกล้อง Nikon', category: 'power_cables', expectedQty: 3, defaultDamagedQty: 0, active: true },

  { id: 'eq-30', itemNo: 30, qrCode: makeQr(30), name: 'ขาตั้งกล้องวันจริง', category: 'stands_bags', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-31', itemNo: 31, qrCode: makeQr(31), name: 'กระเป๋ากล้อง', category: 'stands_bags', expectedQty: 3, defaultDamagedQty: 0, active: true },
  { id: 'eq-32', itemNo: 32, qrCode: makeQr(32), name: 'กระเป๋าเลนส์', category: 'stands_bags', expectedQty: 3, defaultDamagedQty: 0, active: true },

  { id: 'eq-33', itemNo: 33, qrCode: makeQr(33), name: 'สปอร์ตไลท์ YN 300III', category: 'studio_lighting', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-34', itemNo: 34, qrCode: makeQr(34), name: 'รีเฟลก', category: 'studio_lighting', expectedQty: 2, defaultDamagedQty: 0, active: true },
  { id: 'eq-35', itemNo: 35, qrCode: makeQr(35), name: 'สายไฟวันจริง', category: 'power_cables', expectedQty: 3, defaultDamagedQty: 0, active: true },
  { id: 'eq-36', itemNo: 36, qrCode: makeQr(36), name: 'ซอฟต์กลม', category: 'studio_lighting', expectedQty: 4, defaultDamagedQty: 0, active: true },
  { id: 'eq-37', itemNo: 37, qrCode: makeQr(37), name: 'ซอฟต์เหลี่ยมยาว', category: 'studio_lighting', expectedQty: 2, defaultDamagedQty: 0, active: true },
  { id: 'eq-38', itemNo: 38, qrCode: makeQr(38), name: 'ขาตั้งไฟ', category: 'stands_bags', expectedQty: 7, defaultDamagedQty: 2, defaultNote: 'ชำรุด 2 (อ้างอิง 10 เม.ย. 69)', active: true },

  { id: 'eq-39', itemNo: 39, qrCode: makeQr(39), name: 'สายชาร์จ Nikon', category: 'power_cables', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-40', itemNo: 40, qrCode: makeQr(40), name: 'สายชาร์จ Sony', category: 'power_cables', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-41', itemNo: 41, qrCode: makeQr(41), name: 'สายชาร์จถ่าน AA', category: 'power_cables', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-42', itemNo: 42, qrCode: makeQr(42), name: 'ไฟ Z8YB 300', category: 'studio_lighting', expectedQty: 1, defaultDamagedQty: 0, active: true },

  { id: 'eq-43', itemNo: 43, qrCode: makeQr(43), name: 'เมม Sony 64GB', category: 'storage_filters', expectedQty: 1, ownerTag: 'อาร์ต', defaultDamagedQty: 0, active: true },
  { id: 'eq-44', itemNo: 44, qrCode: makeQr(44), name: 'เมม SanDisk 64GB', category: 'storage_filters', expectedQty: 1, ownerTag: 'อาร์ต', defaultDamagedQty: 0, active: true },
  { id: 'eq-45', itemNo: 45, qrCode: makeQr(45), name: 'เมม Nikon', category: 'storage_filters', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-46', itemNo: 46, qrCode: makeQr(46), name: 'เมม SanDisk 64GB', category: 'storage_filters', expectedQty: 2, ownerTag: 'ต๋อง', defaultDamagedQty: 0, active: true },
  { id: 'eq-47', itemNo: 47, qrCode: makeQr(47), name: 'ฟิลเตอร์ Hakuba 77mm', category: 'storage_filters', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-48', itemNo: 48, qrCode: makeQr(48), name: 'ฟิลเตอร์ Kenko 55mm', category: 'storage_filters', expectedQty: 1, defaultDamagedQty: 0, active: true },
  { id: 'eq-49', itemNo: 49, qrCode: makeQr(49), name: 'แบต AD', category: 'power_cables', expectedQty: 3, defaultDamagedQty: 1, defaultNote: 'ชำรุด 1 (อ้างอิง 10 เม.ย. 69)', active: true },
  { id: 'eq-50', itemNo: 50, qrCode: makeQr(50), name: 'My Passport 2T', category: 'storage_filters', expectedQty: 1, ownerTag: 'พี', defaultDamagedQty: 0, active: true },
];

export const SEED_USERS: UserProfile[] = [
  {
    id: 'usr-admin',
    name: 'ธนาธิป (หัวหน้าทีม)',
    email: 'admin@studio.local',
    role: 'admin',
    active: true,
    avatarInitials: 'ธน',
  },
  {
    id: 'usr-art',
    name: 'อาร์ต (ผู้ตรวจเช็ค)',
    email: 'art@studio.local',
    role: 'inspector',
    active: true,
    avatarInitials: 'อา',
  },
  {
    id: 'usr-tong',
    name: 'ต๋อง (ผู้ตรวจเช็ค)',
    email: 'tong@studio.local',
    role: 'inspector',
    active: true,
    avatarInitials: 'ต๋',
  },
  {
    id: 'usr-first',
    name: 'เฟิร์ส (ผู้ตรวจเช็ค)',
    email: 'first@studio.local',
    role: 'inspector',
    active: true,
    avatarInitials: 'เฟ',
  },
  {
    id: 'usr-producer',
    name: 'พี (โปรดิวเซอร์ / ดูอย่างเดียว)',
    email: 'pee@studio.local',
    role: 'viewer',
    active: true,
    avatarInitials: 'พี',
  },
];
