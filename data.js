/**
 * Single source of truth for all editable store data.
 * Replace the sample values below with your actual pharmacy details and stock list.
 */
window.PHARMACY_DATA = {
  store: {
    name: 'Rajat Medical Store',
    shortTagline: 'Licensed Pharmacy & Healthcare Compliance Portal',
    heroTitle: 'Pharmacy License & Registered Pharmacist Information',
    heroLead:
      'Explore the official pharmacy license details, registered pharmacist credentials, available medicine stock, and regulatory information to ensure transparency, trust, and compliance with applicable government guidelines.',
    aboutSummary:
      'Located at your market premises, providing prescribed medicines and essential healthcare products under duly licensed pharmacy facilities and registered pharmacist supervision.',
    addressLines: [
        '68/83 A, Mundera Bazar,',
        'Opposite Lakshman Vatika',
        'Ghayasuddinpur,— Prayagraj',
        ' Uttar Pradesh — 211011'
    ],
    businessHours: 'Mon–Sat: 8:00 AM – 10:00 PM',
    sundayHours: 'Sun: Closed',
    phone: '+91 90000 00000',
    email: '',
    lastUpdated: '24 Dec 2026',
    lastUpdatedISO: '2026-12-24',
    stockUpdated: '24 Dec 2026, 10:00 PM',

    // Optional: store photo shown when hovering the overview compliance card (e.g. 'assets/store.jpg')
    storeImage: '',

    // Google Sheet Url

    medicinesCsvUrl: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSNzxXNiLbwTsR1R4-vt4dBE0JQyd5Lv3shA_7_xgrDsJe5KKP7wAtSs5A8uUXIpVuHziO7lM81AsF8/pub?gid=0&single=true&output=csv'
  },

  licenses: [
    {
      id: 'license-form-20',
      title: 'Pharmacy License',
      pharmacyName: 'Rajat Medical Store',
      licenseNumber: 'RLF20XX2026000001',
      form21Number: 'RLF21XX2026000002', // Leave blank '' if you only want to display one license number
      holderName: 'License Holder Name',
      addressLines: [
        '68/83 A, Mundera Bazar,',
        'Opposite Lakshman Vatika',
        'Ghayasuddinpur,— Prayagraj',
        ' Uttar Pradesh — 211011'
      ],
      licenseType: 'Drugs & Cosmetic License (Form 20 & Form 21)',
      issuingAuthority:
        'State Food Safety and Drug Administration, Office of the Licensing Authority, City, State — 000001, India',
      issueDate: '31 Mar 2026',
      expiryDate: '30 Mar 2031',
      lastUpdated: '24 Dec 2026',
      lastUpdatedISO: '2026-12-24'
    }
  ],

  pharmacists: [
    {
      name: 'Mr. Sample Pharmacist Name',
      qualification: 'D.Pharma',
      status: 'Currently Appointed',
      registrationNo: 'REG/000000/0000000',
      authority: 'State Pharmacy Council',
      updated: '24 Dec 2026',
      updatedISO: '2026-12-24',
      photoUrl: '' // Optional: set to 'assets/pharmacist.jpg' when you add a photo
    }
  ],

  // Sample inventory matching the exact columns from the reference site:
  // Medicine | Availability | Quantity | MRP | Purchase rate
  // status: 'ok' (In stock) or 'low' (Limited stock)
  // purchaseRate: number or null (renders as '—')
  medicines: [
    { name: 'Paracetamol 500mg Tablet (1x15)', status: 'ok', quantity: 240, mrp: 22.50, purchaseRate: 15.20 },
    { name: 'Examination Gloves (Pair)', status: 'ok', quantity: 300, mrp: 12.00, purchaseRate: 3.10 },
    { name: 'Surgical Face Mask (1x1)', status: 'ok', quantity: 150, mrp: 10.00, purchaseRate: 2.50 },
    { name: 'Surgeon Cap Disposable (1x1)', status: 'ok', quantity: 100, mrp: 12.00, purchaseRate: null },
    { name: 'Amoxicillin 500mg Capsule (1x10)', status: 'ok', quantity: 85, mrp: 88.00, purchaseRate: 62.40 },
    { name: 'Pantoprazole 40mg Tablet (1x10)', status: 'ok', quantity: 120, mrp: 145.00, purchaseRate: 98.50 },
    { name: 'Amlodipine 5mg Tablet (1x15)', status: 'ok', quantity: 64, mrp: 48.00, purchaseRate: 34.10 },
    { name: 'Oral Rehydration Salts (ORS) Sachet', status: 'ok', quantity: 90, mrp: 21.00, purchaseRate: 14.50 },
    { name: 'Ceftriaxone 1g Injection Vial', status: 'low', quantity: 6, mrp: 68.50, purchaseRate: 41.00 },
    { name: 'Sterile IV Normal Saline 500ml', status: 'ok', quantity: 48, mrp: 42.00, purchaseRate: 26.80 },
    { name: 'Antiseptic Liquid 100ml', status: 'ok', quantity: 32, mrp: 65.00, purchaseRate: 48.00 },
    { name: 'Alkalizer Oral Syrup 100ml', status: 'low', quantity: 4, mrp: 128.00, purchaseRate: 92.30 },
    { name: 'Vitamin D3 60000 IU Sachet', status: 'ok', quantity: 55, mrp: 38.00, purchaseRate: 25.60 },
    { name: 'Sterile Gauze Pad (Pack)', status: 'ok', quantity: 72, mrp: 35.00, purchaseRate: 19.00 },
    { name: 'Digital Thermometer', status: 'low', quantity: 5, mrp: 249.00, purchaseRate: 165.00 },
    { name: 'Insulin Syringe 40 IU (1x1)', status: 'ok', quantity: 110, mrp: 15.00, purchaseRate: 8.75 },
    { name: 'Azithromycin 500mg Tablet (1x5)', status: 'low', quantity: 8, mrp: 119.50, purchaseRate: 84.20 },
    { name: 'Nebulizer Mask Adult', status: 'low', quantity: 3, mrp: 185.00, purchaseRate: 110.00 }
  ]
};
