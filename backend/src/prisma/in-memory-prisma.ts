import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const DATA_FILE = path.resolve(process.cwd(), '.local-clinic-data.json');

function matchWhere(row: any, where: any): boolean {
  if (!where) return true;
  for (const [k, v] of Object.entries(where)) {
    if (v === undefined) continue;
    if (k === 'OR' && Array.isArray(v)) {
      if (!v.some((sub) => matchWhere(row, sub))) return false;
      continue;
    }
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if ('equals' in v) {
        if (String(row[k] ?? '').toLowerCase() !== String((v as any).equals).toLowerCase()) return false;
      } else if ('contains' in v) {
        if (!String(row[k] ?? '').toLowerCase().includes(String((v as any).contains).toLowerCase())) return false;
      } else if ('in' in v && Array.isArray((v as any).in)) {
        if (!(v as any).in.includes(row[k])) return false;
      } else if ('gte' in v || 'lte' in v) {
        const d = new Date(row[k]).getTime();
        if ((v as any).gte && d < new Date((v as any).gte).getTime()) return false;
        if ((v as any).lte && d > new Date((v as any).lte).getTime()) return false;
      } else {
        if (!matchWhere(row[k] ?? {}, v)) return false;
      }
    } else {
      if (row[k] !== v) return false;
    }
  }
  return true;
}

export function createInMemoryPrisma() {
  const passwordHash = bcrypt.hashSync('Clinic@2026!', 8);
  const branch = {
    id: 'branch-main',
    name: 'Oltin Vodiy Tibbiyot Markazi (Asosiy filial)',
    code: 'MAIN',
    address: "Farg'ona sh., Al-Farg'oniy ko'chasi, 45-uy",
    phone: '+998732440011',
    isActive: true,
    settings: {
      id: 'cs-1',
      branchId: 'branch-main',
      clinicName: 'Oltin Vodiy Tibbiyot Markazi',
      address: "Farg'ona sh., Al-Farg'oniy ko'chasi, 45-uy",
      phone: '+998732440011',
      currency: 'UZS',
      receiptFooter: "Sog'ligingiz - bizning eng oliy maqsadimiz!",
    },
  };

  const users = [
    { id: 'u-admin', branchId: branch.id, branch, username: 'admin', passwordHash, fullName: 'Alisher Karimov (Bosh Admin)', role: 'SUPER_ADMIN', department: 'Ma’muriyat', isActive: true, commissionPercent: 0 },
    { id: 'u-rec', branchId: branch.id, branch, username: 'reception', passwordHash, fullName: 'Dilnoza Rahimova', role: 'RECEPTIONIST', department: 'Qabulxona', isActive: true, commissionPercent: 0 },
    { id: 'u-cash', branchId: branch.id, branch, username: 'cashier', passwordHash, fullName: 'Sardor Tursunov', role: 'CASHIER', department: 'Kassa', isActive: true, commissionPercent: 0 },
    { id: 'u-doc1', branchId: branch.id, branch, username: 'dr.umid', passwordHash, fullName: 'Dr. Umidjon Xolmatov', role: 'DOCTOR', department: 'Terapiya', specialization: 'Terapevt', roomNumber: '101', isActive: true, commissionPercent: 30 },
    { id: 'u-doc2', branchId: branch.id, branch, username: 'dr.malika', passwordHash, fullName: 'Dr. Malika Azizova', role: 'DOCTOR', department: 'Kardiologiya', specialization: 'Kardiolog', roomNumber: '104', isActive: true, commissionPercent: 35 },
    { id: 'u-doc3', branchId: branch.id, branch, username: 'dr.jasur', passwordHash, fullName: 'Dr. Jasurbek Qodirov', role: 'DOCTOR', department: 'UZI Diagnostika', specialization: 'UZI shifokori', roomNumber: '108', isActive: true, commissionPercent: 30 },
    { id: 'u-lab1', branchId: branch.id, branch, username: 'lab1', passwordHash, fullName: 'Nodira Yusupova', role: 'LAB_TECH', department: 'Laboratoriya', roomNumber: '201', isActive: true, commissionPercent: 0 },
  ];

  const categories = [
    { id: 'cat-consult', code: 'CONSULT', name: 'Shifokor maslahati', sortOrder: 1, isActive: true },
    { id: 'cat-lab', code: 'LAB', name: 'Laboratoriya tahlillari', sortOrder: 2, isActive: true },
    { id: 'cat-uzi', code: 'UZI', name: 'UZI diagnostika', sortOrder: 3, isActive: true },
  ];

  const labParams = [
    { id: 'lp-1', serviceId: 'svc-cbc', name: 'Hemoglobin (HGB)', unit: 'g/L', refMin: 120, refMax: 160, sortOrder: 1 },
    { id: 'lp-2', serviceId: 'svc-cbc', name: 'Leykotsitlar (WBC)', unit: '10^9/L', refMin: 4.0, refMax: 9.0, sortOrder: 2 },
    { id: 'lp-3', serviceId: 'svc-cbc', name: 'Trombotsitlar (PLT)', unit: '10^9/L', refMin: 180, refMax: 320, sortOrder: 3 },
  ];

  const services = [
    { id: 'svc-ter', categoryId: 'cat-consult', category: categories[0], code: 'CONS-TER', name: 'Terapevt qabuli', price: 120000, durationMinutes: 20, department: 'Terapiya', defaultDoctorId: 'u-doc1', isLabTest: false, isActive: true, labParameters: [] },
    { id: 'svc-card', categoryId: 'cat-consult', category: categories[0], code: 'CONS-CARD', name: 'Kardiolog qabuli + EKG', price: 180000, durationMinutes: 30, department: 'Kardiologiya', defaultDoctorId: 'u-doc2', isLabTest: false, isActive: true, labParameters: [] },
    { id: 'svc-uzi', categoryId: 'cat-uzi', category: categories[2], code: 'UZI-ABD', name: "Qorin bo'shlig'i UZI", price: 150000, durationMinutes: 20, department: 'UZI Diagnostika', defaultDoctorId: 'u-doc3', isLabTest: false, isActive: true, labParameters: [] },
    { id: 'svc-cbc', categoryId: 'cat-lab', category: categories[1], code: 'LAB-CBC', name: 'Umumiy qon tahlili (OAK)', price: 55000, durationMinutes: 10, department: 'Laboratoriya', isLabTest: true, isActive: true, labParameters: labParams },
  ];

  const patients = [
    { id: 'p-1', cardNumber: 'OV-2026-00001', fullName: 'Sobirov Baxtiyor Olimovich', gender: 'MALE', phone: '+998901234567', bloodType: 'A+', allergies: 'Penitsillin', chronicDiseases: 'Gipertenziya', dateOfBirth: new Date('1985-04-12'), createdAt: new Date() },
    { id: 'p-2', cardNumber: 'OV-2026-00002', fullName: 'Karimova Madina Rustamovna', gender: 'FEMALE', phone: '+998912345678', bloodType: 'O+', allergies: "Yo'q", chronicDiseases: "Yo'q", dateOfBirth: new Date('1994-09-23'), createdAt: new Date() },
    { id: 'p-3', cardNumber: 'OV-2026-00003', fullName: 'Rustamov Javohir Akmalovich', gender: 'MALE', phone: '+998935551122', bloodType: 'B+', allergies: "Yo'q", chronicDiseases: 'Surunkali gastrit', dateOfBirth: new Date('1989-07-15'), createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) },
    { id: 'p-4', cardNumber: 'OV-2026-00004', fullName: 'Toshmatova Dilfuza Karimovna', gender: 'FEMALE', phone: '+998947778899', bloodType: 'AB+', allergies: 'Aspirin', chronicDiseases: 'Anemiya', dateOfBirth: new Date('1991-11-03'), createdAt: new Date(Date.now() - 32 * 24 * 60 * 60 * 1000) },
  ];

  const icd10 = [
    { code: 'J06.9', title: "Yuqori nafas yo'llarining o'tkir infeksiyasi (ORVI)" },
    { code: 'I10', title: 'Essensial (birlamchi) gipertenziya' },
    { code: 'K29.7', title: 'Gastrit, aniqlanmagan' },
    { code: 'E11.9', title: '2-tip qandli diabet, asoratsiz' },
  ];

  const today = new Date();
  const twoMonthsAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
  const oneMonthAgo = new Date(Date.now() - 32 * 24 * 60 * 60 * 1000);
  const visits: any[] = [
    {
      id: 'v-1',
      visitNumber: 'V-20261201-001',
      patientId: 'p-1',
      branchId: branch.id,
      createdById: 'u-rec',
      status: 'OPEN',
      paymentStatus: 'UNPAID',
      chiefComplaint: 'Bosh og‘rig‘i va qon bosimi ko‘tarilishi',
      totalAmount: 175000,
      discountAmount: 0,
      paidAmount: 0,
      debtAmount: 175000,
      visitDate: today,
      createdAt: today,
      updatedAt: today,
    },
    {
      id: 'v-2',
      visitNumber: 'V-20261201-002',
      patientId: 'p-2',
      branchId: branch.id,
      createdById: 'u-rec',
      status: 'IN_PROGRESS',
      paymentStatus: 'UNPAID',
      chiefComplaint: 'Yurak urishi tezlashishi',
      totalAmount: 330000,
      discountAmount: 0,
      paidAmount: 0,
      debtAmount: 330000,
      visitDate: today,
      createdAt: today,
      updatedAt: today,
    },
    {
      id: 'v-old-1',
      visitNumber: 'V-20261004-003',
      patientId: 'p-3',
      branchId: branch.id,
      createdById: 'u-rec',
      status: 'COMPLETED',
      paymentStatus: 'PAID',
      chiefComplaint: 'Oshqozon sohasida og‘riq va jig‘ildon qaynashi',
      totalAmount: 270000,
      discountAmount: 0,
      paidAmount: 270000,
      debtAmount: 0,
      visitDate: twoMonthsAgo,
      createdAt: twoMonthsAgo,
      updatedAt: twoMonthsAgo,
    },
    {
      id: 'v-old-2',
      visitNumber: 'V-20261101-005',
      patientId: 'p-4',
      branchId: branch.id,
      createdById: 'u-rec',
      status: 'COMPLETED',
      paymentStatus: 'PAID',
      chiefComplaint: 'Holsizlik, bosh aylanishi',
      totalAmount: 175000,
      discountAmount: 0,
      paidAmount: 175000,
      debtAmount: 0,
      visitDate: oneMonthAgo,
      createdAt: oneMonthAgo,
      updatedAt: oneMonthAgo,
    },
  ];

  const visitServices: any[] = [
    {
      id: 'vs-1',
      visitId: 'v-1',
      serviceId: 'svc-ter',
      assignedDoctorId: 'u-doc1',
      orderedById: 'u-rec',
      department: 'Terapiya',
      queueNumber: 1,
      queueStatus: 'WAITING',
      priceAtTime: 120000,
      discount: 0,
      createdAt: today,
      updatedAt: today,
    },
    {
      id: 'vs-2',
      visitId: 'v-1',
      serviceId: 'svc-cbc',
      assignedDoctorId: null,
      orderedById: 'u-rec',
      department: 'Laboratoriya',
      queueNumber: 1,
      queueStatus: 'WAITING',
      priceAtTime: 55000,
      discount: 0,
      createdAt: today,
      updatedAt: today,
    },
    {
      id: 'vs-3',
      visitId: 'v-2',
      serviceId: 'svc-card',
      assignedDoctorId: 'u-doc2',
      orderedById: 'u-rec',
      department: 'Kardiologiya',
      queueNumber: 1,
      queueStatus: 'WAITING',
      priceAtTime: 180000,
      discount: 0,
      createdAt: today,
      updatedAt: today,
    },
    {
      id: 'vs-4',
      visitId: 'v-2',
      serviceId: 'svc-uzi',
      assignedDoctorId: 'u-doc3',
      orderedById: 'u-rec',
      department: 'UZI Diagnostika',
      queueNumber: 1,
      queueStatus: 'WAITING',
      priceAtTime: 150000,
      discount: 0,
      createdAt: today,
      updatedAt: today,
    },
    {
      id: 'vs-old-1',
      visitId: 'v-old-1',
      serviceId: 'svc-ter',
      assignedDoctorId: 'u-doc1',
      orderedById: 'u-rec',
      department: 'Terapiya',
      queueNumber: 3,
      queueStatus: 'DONE',
      priceAtTime: 120000,
      discount: 0,
      createdAt: twoMonthsAgo,
      updatedAt: twoMonthsAgo,
    },
    {
      id: 'vs-old-2',
      visitId: 'v-old-1',
      serviceId: 'svc-uzi',
      assignedDoctorId: 'u-doc3',
      orderedById: 'u-rec',
      department: 'UZI Diagnostika',
      queueNumber: 2,
      queueStatus: 'DONE',
      priceAtTime: 150000,
      discount: 0,
      createdAt: twoMonthsAgo,
      updatedAt: twoMonthsAgo,
    },
    {
      id: 'vs-old-3',
      visitId: 'v-old-2',
      serviceId: 'svc-ter',
      assignedDoctorId: 'u-doc1',
      orderedById: 'u-rec',
      department: 'Terapiya',
      queueNumber: 5,
      queueStatus: 'DONE',
      priceAtTime: 120000,
      discount: 0,
      createdAt: oneMonthAgo,
      updatedAt: oneMonthAgo,
    },
    {
      id: 'vs-old-4',
      visitId: 'v-old-2',
      serviceId: 'svc-cbc',
      assignedDoctorId: null,
      orderedById: 'u-rec',
      department: 'Laboratoriya',
      queueNumber: 4,
      queueStatus: 'DONE',
      priceAtTime: 55000,
      discount: 0,
      createdAt: oneMonthAgo,
      updatedAt: oneMonthAgo,
    },
  ];

  const consultations: any[] = [
    {
      id: 'cons-1',
      visitServiceId: 'vs-1',
      visitId: 'v-1',
      patientId: 'p-1',
      doctorId: 'u-doc1',
      complaint: 'Bosh og‘rig‘i, holsizlik',
      examination: 'Qon bosimi 150/95 mm.Hg, yurak tonlari aniq',
      icd10Code: 'I10',
      icd10Title: 'Essensial (birlamchi) gipertenziya',
      diagnosis: 'Arterial gipertenziya I-daraja',
      recommendations: 'Tuz iste’molini kamaytirish, kuniga 2 mahal qon bosimini o‘lchash, 10 kundan keyin qayta ko‘rik',
      createdAt: today,
      updatedAt: today,
    },
    {
      id: 'cons-old-1',
      visitServiceId: 'vs-old-1',
      visitId: 'v-old-1',
      patientId: 'p-3',
      doctorId: 'u-doc1',
      complaint: 'Oshqozon og‘rig‘i, ovqatdan keyin og‘irlik',
      examination: 'Epigastral sohada og‘riq seziladi',
      icd10Code: 'K29.7',
      icd10Title: 'Gastrit, aniqlanmagan',
      diagnosis: 'O‘tkir gastrit (2 oy oldingi ko‘rik)',
      recommendations: 'Parhez (achchiq va yog‘li taomlardan saqlanish), 14 kun davomida muolaja',
      createdAt: twoMonthsAgo,
      updatedAt: twoMonthsAgo,
    },
    {
      id: 'cons-old-2',
      visitServiceId: 'vs-old-3',
      visitId: 'v-old-2',
      patientId: 'p-4',
      doctorId: 'u-doc1',
      complaint: 'Holsizlik, bosh aylanishi',
      examination: 'Teri qoplamalari oqargan, A/B 100/65',
      icd10Code: 'D50.9',
      icd10Title: 'Temir tanqisligi anemiyasi',
      diagnosis: 'Temir tanqisligi anemiyasi (1 oy oldingi ko‘rik)',
      recommendations: 'Temir preparatlari kursi, 1 oydan keyin qon tahlilini qayta topshirish',
      createdAt: oneMonthAgo,
      updatedAt: oneMonthAgo,
    },
  ];
  const prescriptions: any[] = [
    {
      id: 'rx-1',
      consultationId: 'cons-1',
      visitId: 'v-1',
      patientId: 'p-1',
      doctorId: 'u-doc1',
      notes: 'Ovqatdan keyin ichish',
      createdAt: today,
    },
    {
      id: 'rx-old-1',
      consultationId: 'cons-old-1',
      visitId: 'v-old-1',
      patientId: 'p-3',
      doctorId: 'u-doc1',
      notes: 'Muolaja varaqasi: 14 kunlik kurs',
      createdAt: twoMonthsAgo,
    },
    {
      id: 'rx-old-2',
      consultationId: 'cons-old-2',
      visitId: 'v-old-2',
      patientId: 'p-4',
      doctorId: 'u-doc1',
      notes: 'Muolaja varaqasi: 30 kunlik kurs',
      createdAt: oneMonthAgo,
    },
  ];
  const prescriptionItems: any[] = [
    { id: 'rxi-1', prescriptionId: 'rx-1', drugName: 'Enalapril', dosage: '10 mg', frequency: 'Kuniga 1 mahal (ertalab)', duration: '30 kun' },
    { id: 'rxi-2', prescriptionId: 'rx-1', drugName: 'Magniy B6', dosage: '1 tabletka', frequency: 'Kuniga 2 mahal', duration: '14 kun' },
    { id: 'rxi-3', prescriptionId: 'rx-old-1', drugName: 'Omez (Omeprazol)', dosage: '20 mg', frequency: 'Ovqatdan 30 daq oldin 2 mahal', duration: '14 kun' },
    { id: 'rxi-4', prescriptionId: 'rx-old-1', drugName: 'Almagel A', dosage: '10 ml', frequency: 'Kuniga 3 mahal', duration: '10 kun' },
    { id: 'rxi-5', prescriptionId: 'rx-old-2', drugName: 'Sorbifer Durules', dosage: '1 tabletka', frequency: 'Kuniga 2 mahal', duration: '30 kun' },
  ];
  const labResults: any[] = [
    {
      id: 'lr-old-1',
      visitServiceId: 'vs-old-4',
      visitId: 'v-old-2',
      patientId: 'p-4',
      enteredById: 'u-lab1',
      status: 'COMPLETED',
      completedAt: oneMonthAgo,
      createdAt: oneMonthAgo,
      updatedAt: oneMonthAgo,
    },
  ];
  const labResultItems: any[] = [
    { id: 'lri-old-1', labResultId: 'lr-old-1', parameterName: 'Hemoglobin (HGB)', value: '98', unit: 'g/L', refMin: 120, refMax: 160, isAbnormal: true, abnormalFlag: 'LOW', sortOrder: 1 },
    { id: 'lri-old-2', labResultId: 'lr-old-1', parameterName: 'Leykotsitlar (WBC)', value: '6.2', unit: '10^9/L', refMin: 4.0, refMax: 9.0, isAbnormal: false, abnormalFlag: 'NORMAL', sortOrder: 2 },
  ];
  const referrals: any[] = [];
  const payments: any[] = [];
  const notifications: any[] = [];
  const auditLogs: any[] = [];

  if (fs.existsSync(DATA_FILE)) {
    try {
      const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      const replaceArr = (target: any[], src?: any[]) => {
        if (Array.isArray(src)) {
          target.splice(0, target.length, ...src);
        }
      };
      replaceArr(users, saved.users);
      replaceArr(patients, saved.patients);
      replaceArr(visits, saved.visits);
      replaceArr(visitServices, saved.visitServices);
      replaceArr(consultations, saved.consultations);
      replaceArr(prescriptions, saved.prescriptions);
      replaceArr(prescriptionItems, saved.prescriptionItems);
      replaceArr(labResults, saved.labResults);
      replaceArr(labResultItems, saved.labResultItems);
      replaceArr(referrals, saved.referrals);
      replaceArr(payments, saved.payments);
      replaceArr(notifications, saved.notifications);
      replaceArr(auditLogs, saved.auditLogs);
    } catch {
      // ignore corrupted local cache
    }
  }

  function persistState() {
    try {
      fs.writeFileSync(
        DATA_FILE,
        JSON.stringify({
          users,
          patients,
          visits,
          visitServices,
          consultations,
          prescriptions,
          prescriptionItems,
          labResults,
          labResultItems,
          referrals,
          payments,
          notifications,
          auditLogs,
        }),
      );
    } catch {
      // ignore disk write errors
    }
  }

  const findUser = (id: string) => users.find((u) => u.id === id) || null;
  const findService = (id: string) => services.find((s) => s.id === id) || null;
  const findPatient = (id: string) => patients.find((p) => p.id === id) || null;

  function hydrateVisitService(vs: any) {
    const v = visits.find((x) => x.id === vs.visitId);
    const c = consultations.find((x) => x.visitServiceId === vs.id) || null;
    const lr = labResults.find((x) => x.visitServiceId === vs.id) || null;
    return {
      ...vs,
      service: findService(vs.serviceId),
      assignedDoctor: vs.assignedDoctorId ? findUser(vs.assignedDoctorId) : null,
      visit: v ? { ...v, patient: findPatient(v.patientId) } : null,
      consultation: c,
      labResult: lr ? { ...lr, items: labResultItems.filter((i) => i.labResultId === lr.id) } : null,
    };
  }

  function hydrateVisit(v: any) {
    const vServices = visitServices.filter((vs) => vs.visitId === v.id).map(hydrateVisitService);
    const vConsults = consultations
      .filter((c) => c.visitId === v.id)
      .map((c) => ({
        ...c,
        doctor: findUser(c.doctorId),
        prescriptions: prescriptions
          .filter((rx) => rx.consultationId === c.id)
          .map((rx) => ({ ...rx, doctor: findUser(rx.doctorId), items: prescriptionItems.filter((i) => i.prescriptionId === rx.id) })),
      }));
    const vLabs = labResults
      .filter((lr) => lr.visitId === v.id)
      .map((lr) => ({
        ...lr,
        items: labResultItems.filter((i) => i.labResultId === lr.id),
        visitService: hydrateVisitService(visitServices.find((vs) => vs.id === lr.visitServiceId) || {}),
        enteredBy: findUser(lr.enteredById),
      }));
    const vRx = prescriptions
      .filter((rx) => rx.visitId === v.id)
      .map((rx) => ({
        ...rx,
        doctor: findUser(rx.doctorId),
        items: prescriptionItems.filter((i) => i.prescriptionId === rx.id),
      }));
    const vRefs = referrals
      .filter((r) => r.visitId === v.id)
      .map((r) => ({
        ...r,
        fromDoctor: findUser(r.fromDoctorId),
        toDoctor: r.toDoctorId ? findUser(r.toDoctorId) : null,
      }));
    const vPays = payments
      .filter((p) => p.visitId === v.id)
      .map((p) => ({ ...p, cashier: findUser(p.cashierId) }));

    return {
      ...v,
      patient: findPatient(v.patientId),
      branch,
      services: vServices,
      consultations: vConsults,
      labResults: vLabs,
      prescriptions: vRx,
      referrals: vRefs,
      payments: vPays,
    };
  }

  function makeTable(rows: any[], hydrator?: (r: any) => any) {
    const hydrate = (r: any) => (r && hydrator ? hydrator(r) : r);
    const table: any = {
      _rows: rows,
      findMany: async (args: any = {}) => {
        let res = rows.filter((r) => matchWhere(hydrate(r), args.where));
        if (args.skip) res = res.slice(args.skip);
        if (args.take) res = res.slice(0, args.take);
        return res.map(hydrate);
      },
      findFirst: async (args: any = {}) => {
        const found = rows.find((r) => matchWhere(hydrate(r), args.where));
        return found ? hydrate(found) : null;
      },
      findUnique: async (args: any = {}) => {
        const found = rows.find((r) => matchWhere(hydrate(r), args.where));
        return found ? hydrate(found) : null;
      },
      count: async (args: any = {}) => rows.filter((r) => matchWhere(hydrate(r), args.where)).length,
      create: async (args: any) => {
        const row = {
          id: args.data.id || crypto.randomUUID(),
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...args.data,
        };
        rows.push(row);
        persistState();
        return hydrate(row);
      },
      update: async (args: any) => {
        const idx = rows.findIndex((r) => matchWhere(r, args.where));
        if (idx === -1) throw new Error('Record not found');
        rows[idx] = { ...rows[idx], ...args.data, updatedAt: new Date() };
        persistState();
        return hydrate(rows[idx]);
      },
      updateMany: async (args: any) => {
        let count = 0;
        for (let i = 0; i < rows.length; i++) {
          if (matchWhere(rows[i], args.where)) {
            rows[i] = { ...rows[i], ...args.data, updatedAt: new Date() };
            count++;
          }
        }
        persistState();
        return { count };
      },
      upsert: async (args: any) => {
        const idx = rows.findIndex((r) => matchWhere(r, args.where));
        if (idx >= 0) {
          rows[idx] = { ...rows[idx], ...args.update, updatedAt: new Date() };
          persistState();
          return hydrate(rows[idx]);
        }
        return table.create({ data: args.create });
      },
      deleteMany: async (args: any = {}) => {
        const before = rows.length;
        for (let i = rows.length - 1; i >= 0; i--) {
          if (matchWhere(rows[i], args.where)) rows.splice(i, 1);
        }
        persistState();
        return { count: before - rows.length };
      },
    };
    return table;
  }

  const visitTable = makeTable(visits, hydrateVisit);
  visitTable.create = async (args: any) => {
    const { services: nestedSvcs, ...rest } = args.data;
    const visitRow = {
      id: rest.id || crypto.randomUUID(),
      status: 'OPEN',
      paymentStatus: 'UNPAID',
      paidAmount: 0,
      visitDate: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      ...rest,
    };
    visits.unshift(visitRow);
    if (nestedSvcs?.create) {
      for (const item of nestedSvcs.create) {
        visitServices.push({
          id: crypto.randomUUID(),
          visitId: visitRow.id,
          serviceId: item.service.connect.id,
          assignedDoctorId: item.assignedDoctor?.connect?.id || null,
          orderedById: item.orderedBy?.connect?.id || null,
          department: item.department,
          queueNumber: item.queueNumber,
          queueStatus: 'WAITING',
          priceAtTime: item.priceAtTime,
          discount: item.discount || 0,
          notes: item.notes,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
    }
    persistState();
    return hydrateVisit(visitRow);
  };

  const rxTable = makeTable(prescriptions);
  rxTable.create = async (args: any) => {
    const { items: nestedItems, ...rest } = args.data;
    const rxRow = { id: crypto.randomUUID(), createdAt: new Date(), ...rest };
    prescriptions.push(rxRow);
    if (nestedItems?.create) {
      for (const it of nestedItems.create) {
        prescriptionItems.push({ id: crypto.randomUUID(), prescriptionId: rxRow.id, ...it });
      }
    }
    persistState();
    return { ...rxRow, doctor: findUser(rxRow.doctorId), items: prescriptionItems.filter((i) => i.prescriptionId === rxRow.id) };
  };

  const labTable = makeTable(labResults);
  labTable.create = async (args: any) => {
    const { items: nestedItems, ...rest } = args.data;
    const lrRow = { id: crypto.randomUUID(), createdAt: new Date(), updatedAt: new Date(), ...rest };
    labResults.push(lrRow);
    if (nestedItems?.create) {
      for (const it of nestedItems.create) {
        labResultItems.push({ id: crypto.randomUUID(), labResultId: lrRow.id, ...it });
      }
    }
    persistState();
    return { ...lrRow, items: labResultItems.filter((i) => i.labResultId === lrRow.id) };
  };
  labTable.update = async (args: any) => {
    const idx = labResults.findIndex((r) => matchWhere(r, args.where));
    if (idx === -1) throw new Error('LabResult not found');
    const { items: nestedItems, ...rest } = args.data;
    labResults[idx] = { ...labResults[idx], ...rest, updatedAt: new Date() };
    if (nestedItems?.create) {
      for (const it of nestedItems.create) {
        labResultItems.push({ id: crypto.randomUUID(), labResultId: labResults[idx].id, ...it });
      }
    }
    return { ...labResults[idx], items: labResultItems.filter((i) => i.labResultId === labResults[idx].id) };
  };

  const client: any = {
    $connect: async () => undefined,
    $disconnect: async () => undefined,
    $transaction: async (cb: any) => (Array.isArray(cb) ? Promise.all(cb) : cb(client)),
    branch: makeTable([branch]),
    clinicSetting: makeTable([branch.settings]),
    user: makeTable(users),
    refreshToken: makeTable([]),
    patient: makeTable(patients),
    telegramLinkToken: makeTable([], (t) => ({
      ...t,
      patient: findPatient(t.patientId),
    })),
    serviceCategory: makeTable(categories),
    service: makeTable(services),
    labTestParameter: makeTable(labParams),
    visit: visitTable,
    visitService: makeTable(visitServices, hydrateVisitService),
    labResult: labTable,
    labResultItem: makeTable(labResultItems),
    icd10Code: makeTable(icd10),
    consultation: makeTable(consultations),
    prescription: rxTable,
    prescriptionItem: makeTable(prescriptionItems),
    referral: makeTable(referrals, (r) => ({
      ...r,
      patient: findPatient(r.patientId),
      fromDoctor: findUser(r.fromDoctorId),
      toDoctor: r.toDoctorId ? findUser(r.toDoctorId) : null,
      service: r.serviceId ? findService(r.serviceId) : null,
      visit: visits.find((v) => v.id === r.visitId) || null,
    })),
    payment: makeTable(payments),
    notificationLog: makeTable(notifications, (n) => {
      const v = n.visitId ? visits.find((x) => x.id === n.visitId) : null;
      return {
        ...n,
        patient: findPatient(n.patientId),
        visit: v ? hydrateVisit(v) : null,
      };
    }),
    auditLog: makeTable(auditLogs, (a) => ({ ...a, user: a.userId ? findUser(a.userId) : null })),
  };

  return client;
}
