import { PrismaClient, Role, Gender } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

function hmacHash(value: string): string {
  const key = process.env.HASH_HMAC_KEY || 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';
  return crypto.createHmac('sha256', key).update(value.trim().toUpperCase()).digest('hex');
}

function encryptField(value: string): string {
  const keyHex = process.env.ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  const key = Buffer.from(keyHex, 'hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

async function main() {
  console.log('Seeding Oltin Vodiy Clinic database...');

  // 1. Default Branch & Clinic Settings
  const branch = await prisma.branch.upsert({
    where: { code: 'MAIN' },
    update: {},
    create: {
      name: 'Oltin Vodiy Tibbiyot Markazi (Asosiy filial)',
      code: 'MAIN',
      address: "Farg'ona sh., Al-Farg'oniy ko'chasi, 45-uy",
      phone: '+998732440011',
    },
  });

  await prisma.clinicSetting.upsert({
    where: { branchId: branch.id },
    update: {},
    create: {
      branchId: branch.id,
      clinicName: 'Oltin Vodiy Tibbiyot Markazi',
      legalName: '"OLTIN VODIY MED" MCHJ',
      address: "Farg'ona sh., Al-Farg'oniy ko'chasi, 45-uy",
      phone: '+998732440011',
      email: 'info@oltinvodiy.uz',
      website: 'https://oltinvodiy.uz',
      receiptFooter: "Sog'ligingiz - bizning eng oliy maqsadimiz!",
      currency: 'UZS',
      taxId: '305123456',
    },
  });

  // 2. Staff Users (Admin, Reception, Cashier, 3 Doctors, Lab Tech)
  const passwordHash = await bcrypt.hash('Clinic@2026!', 10);

  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      branchId: branch.id,
      username: 'admin',
      email: 'admin@oltinvodiy.uz',
      phone: '+998901000001',
      passwordHash,
      fullName: 'Alisher Karimov (Bosh Admin)',
      role: Role.SUPER_ADMIN,
      department: 'Ma’muriyat',
    },
  });

  await prisma.user.upsert({
    where: { username: 'reception' },
    update: {},
    create: {
      branchId: branch.id,
      username: 'reception',
      phone: '+998901000002',
      passwordHash,
      fullName: 'Dilnoza Rahimova',
      role: Role.RECEPTIONIST,
      department: 'Qabulxona',
    },
  });

  await prisma.user.upsert({
    where: { username: 'cashier' },
    update: {},
    create: {
      branchId: branch.id,
      username: 'cashier',
      phone: '+998901000003',
      passwordHash,
      fullName: 'Sardor Tursunov',
      role: Role.CASHIER,
      department: 'Kassa',
    },
  });

  const docTherapist = await prisma.user.upsert({
    where: { username: 'dr.umid' },
    update: {},
    create: {
      branchId: branch.id,
      username: 'dr.umid',
      phone: '+998901000010',
      passwordHash,
      fullName: 'Dr. Umidjon Xolmatov',
      role: Role.DOCTOR,
      department: 'Terapiya',
      specialization: 'Terapevt',
      roomNumber: '101',
      commissionPercent: 30,
      schedule: { mon: '08:30-17:00', tue: '08:30-17:00', wed: '08:30-17:00', thu: '08:30-17:00', fri: '08:30-17:00', sat: '09:00-14:00' },
    },
  });

  const docCardio = await prisma.user.upsert({
    where: { username: 'dr.malika' },
    update: {},
    create: {
      branchId: branch.id,
      username: 'dr.malika',
      phone: '+998901000011',
      passwordHash,
      fullName: 'Dr. Malika Azizova',
      role: Role.DOCTOR,
      department: 'Kardiologiya',
      specialization: 'Kardiolog',
      roomNumber: '104',
      commissionPercent: 35,
      schedule: { mon: '09:00-16:00', tue: '09:00-16:00', wed: '09:00-16:00', thu: '09:00-16:00', fri: '09:00-16:00' },
    },
  });

  const docUzi = await prisma.user.upsert({
    where: { username: 'dr.jasur' },
    update: {},
    create: {
      branchId: branch.id,
      username: 'dr.jasur',
      phone: '+998901000012',
      passwordHash,
      fullName: 'Dr. Jasurbek Qodirov',
      role: Role.DOCTOR,
      department: 'UZI Diagnostika',
      specialization: 'UZI shifokori',
      roomNumber: '108',
      commissionPercent: 30,
    },
  });

  await prisma.user.upsert({
    where: { username: 'lab1' },
    update: {},
    create: {
      branchId: branch.id,
      username: 'lab1',
      phone: '+998901000020',
      passwordHash,
      fullName: 'Nodira Yusupova',
      role: Role.LAB_TECH,
      department: 'Laboratoriya',
      roomNumber: '201',
    },
  });

  // 3. Service Categories & Services
  const catConsult = await prisma.serviceCategory.upsert({
    where: { code: 'CONSULT' },
    update: {},
    create: { code: 'CONSULT', name: 'Shifokor maslahati', nameRu: 'Консультация врача', nameEn: 'Doctor Consultation', sortOrder: 1 },
  });
  const catLab = await prisma.serviceCategory.upsert({
    where: { code: 'LAB' },
    update: {},
    create: { code: 'LAB', name: 'Laboratoriya tahlillari', nameRu: 'Лабораторные анализы', nameEn: 'Laboratory Tests', sortOrder: 2 },
  });
  const catUzi = await prisma.serviceCategory.upsert({
    where: { code: 'UZI' },
    update: {},
    create: { code: 'UZI', name: 'UZI diagnostika', nameRu: 'УЗИ диагностика', nameEn: 'Ultrasound', sortOrder: 3 },
  });
  const catProc = await prisma.serviceCategory.upsert({
    where: { code: 'PROC' },
    update: {},
    create: { code: 'PROC', name: 'Muolajalar', nameRu: 'Процедуры', nameEn: 'Procedures', sortOrder: 4 },
  });

  await prisma.service.upsert({
    where: { code: 'CONS-TER' },
    update: {},
    create: {
      categoryId: catConsult.id,
      code: 'CONS-TER',
      name: 'Terapevt qabuli (birlamchi)',
      price: 120000,
      durationMinutes: 20,
      department: 'Terapiya',
      defaultDoctorId: docTherapist.id,
      isLabTest: false,
    },
  });

  await prisma.service.upsert({
    where: { code: 'CONS-CARD' },
    update: {},
    create: {
      categoryId: catConsult.id,
      code: 'CONS-CARD',
      name: 'Kardiolog qabuli + EKG tahlili',
      price: 180000,
      durationMinutes: 30,
      department: 'Kardiologiya',
      defaultDoctorId: docCardio.id,
      isLabTest: false,
    },
  });

  await prisma.service.upsert({
    where: { code: 'UZI-ABD' },
    update: {},
    create: {
      categoryId: catUzi.id,
      code: 'UZI-ABD',
      name: "Qorin bo'shlig'i UZI",
      price: 150000,
      durationMinutes: 20,
      department: 'UZI Diagnostika',
      defaultDoctorId: docUzi.id,
      isLabTest: false,
    },
  });

  await prisma.service.upsert({
    where: { code: 'PROC-IV' },
    update: {},
    create: {
      categoryId: catProc.id,
      code: 'PROC-IV',
      name: 'Tomchi dori (Kapelnitsa)',
      price: 60000,
      durationMinutes: 40,
      department: 'Muolaja',
      isLabTest: false,
    },
  });

  const cbcService = await prisma.service.upsert({
    where: { code: 'LAB-CBC' },
    update: {},
    create: {
      categoryId: catLab.id,
      code: 'LAB-CBC',
      name: 'Umumiy qon tahlili (OAK)',
      price: 55000,
      durationMinutes: 10,
      department: 'Laboratoriya',
      isLabTest: true,
    },
  });

  const existingCbcParams = await prisma.labTestParameter.count({ where: { serviceId: cbcService.id } });
  if (existingCbcParams === 0) {
    await prisma.labTestParameter.createMany({
      data: [
        { serviceId: cbcService.id, name: 'Hemoglobin (HGB)', unit: 'g/L', refMin: 120, refMax: 160, sortOrder: 1 },
        { serviceId: cbcService.id, name: 'Eritrotsitlar (RBC)', unit: '10^12/L', refMin: 3.9, refMax: 5.5, sortOrder: 2 },
        { serviceId: cbcService.id, name: 'Leykotsitlar (WBC)', unit: '10^9/L', refMin: 4.0, refMax: 9.0, sortOrder: 3 },
        { serviceId: cbcService.id, name: 'Trombotsitlar (PLT)', unit: '10^9/L', refMin: 180, refMax: 320, sortOrder: 4 },
        { serviceId: cbcService.id, name: 'SOE (ESR)', unit: 'mm/soat', refMin: 2, refMax: 15, sortOrder: 5 },
      ],
    });
  }

  // 4. ICD-10 sample codes
  const icdCodes = [
    { code: 'J06.9', title: "Yuqori nafas yo'llarining o'tkir infeksiyasi (ORVI)", group: 'Nafas tizimi' },
    { code: 'I10', title: 'Essensial (birlamchi) gipertenziya', group: 'Qon aylanish tizimi' },
    { code: 'K29.7', title: 'Gastrit, aniqlanmagan', group: 'Ovqat hazm qilish' },
    { code: 'E11.9', title: '2-tip qandli diabet, asoratsiz', group: 'Endokrinologiya' },
    { code: 'M54.5', title: 'Bel sohasidagi og‘riq (Lyumbago)', group: 'Tayanch-harakat' },
    { code: 'D50.9', title: 'Temir tanqisligi anemiyasi, aniqlanmagan', group: 'Qon kasalliklari' },
  ];
  for (const icd of icdCodes) {
    await prisma.icd10Code.upsert({ where: { code: icd.code }, update: {}, create: icd });
  }

  // 5. Sample Patients
  await prisma.patient.upsert({
    where: { cardNumber: 'OV-2026-00001' },
    update: {},
    create: {
      cardNumber: 'OV-2026-00001',
      fullName: 'Sobirov Baxtiyor Olimovich',
      dateOfBirth: new Date('1985-04-12'),
      gender: Gender.MALE,
      phone: '+998901234567',
      address: "Farg'ona sh., Mustaqillik ko'chasi, 12",
      passportEncrypted: encryptField('AA1234567'),
      passportHash: hmacHash('AA1234567'),
      bloodType: 'A+',
      allergies: 'Penitsillin',
      chronicDiseases: 'Arterial gipertenziya',
      emergencyContactName: 'Sobirova Gulnora',
      emergencyContactPhone: '+998901234568',
    },
  });

  await prisma.patient.upsert({
    where: { cardNumber: 'OV-2026-00002' },
    update: {},
    create: {
      cardNumber: 'OV-2026-00002',
      fullName: 'Karimova Madina Rustamovna',
      dateOfBirth: new Date('1994-09-23'),
      gender: Gender.FEMALE,
      phone: '+998912345678',
      address: "Marg'ilon sh., B. Marg'iloniy ko'chasi, 8",
      passportEncrypted: encryptField('AB7654321'),
      passportHash: hmacHash('AB7654321'),
      bloodType: 'O+',
      allergies: "Yo'q",
      chronicDiseases: "Yo'q",
    },
  });

  console.log(`Seed complete! Admin user: ${admin.username} (password: Clinic@2026!)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

