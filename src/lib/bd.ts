// Bangladesh: administrative divisions and districts, phone numbers and delivery zones.

export const DIVISIONS = [
  { name: 'Barishal', districts: ['Barguna', 'Barishal', 'Bhola', 'Jhalokathi', 'Patuakhali', 'Pirojpur'] },
  {
    name: 'Chattogram',
    districts: ['Bandarban', 'Brahmanbaria', 'Chandpur', 'Chattogram', "Cox's Bazar", 'Cumilla', 'Feni', 'Khagrachhari', 'Lakshmipur', 'Noakhali', 'Rangamati'],
  },
  {
    name: 'Dhaka',
    districts: ['Dhaka', 'Faridpur', 'Gazipur', 'Gopalganj', 'Kishoreganj', 'Madaripur', 'Manikganj', 'Munshiganj', 'Narayanganj', 'Narsingdi', 'Rajbari', 'Shariatpur', 'Tangail'],
  },
  { name: 'Khulna', districts: ['Bagerhat', 'Chuadanga', 'Jashore', 'Jhenaidah', 'Khulna', 'Kushtia', 'Magura', 'Meherpur', 'Narail', 'Satkhira'] },
  { name: 'Mymensingh', districts: ['Jamalpur', 'Mymensingh', 'Netrokona', 'Sherpur'] },
  { name: 'Rajshahi', districts: ['Bogura', 'Chapainawabganj', 'Joypurhat', 'Naogaon', 'Natore', 'Pabna', 'Rajshahi', 'Sirajganj'] },
  { name: 'Rangpur', districts: ['Dinajpur', 'Gaibandha', 'Kurigram', 'Lalmonirhat', 'Nilphamari', 'Panchagarh', 'Rangpur', 'Thakurgaon'] },
  { name: 'Sylhet', districts: ['Habiganj', 'Moulvibazar', 'Sunamganj', 'Sylhet'] },
] as const;

export type Division = (typeof DIVISIONS)[number]['name'];

export const DISTRICTS: string[] = DIVISIONS.flatMap((d) => [...d.districts]).sort((a, b) => a.localeCompare(b));

const DIVISION_OF = new Map<string, Division>(DIVISIONS.flatMap((d) => d.districts.map((x) => [x.toLowerCase(), d.name] as const)));

export function isDistrict(v: string): boolean {
  return DIVISION_OF.has(v.trim().toLowerCase());
}

export function divisionOf(district: string): Division | null {
  return DIVISION_OF.get(district.trim().toLowerCase()) ?? null;
}

export const COUNTRY = 'Bangladesh';

// ---------------------------------------------------------------- delivery zones

export type DeliveryZone = 'dhaka' | 'outside';

export function zoneFor(district: string): DeliveryZone {
  return district.trim().toLowerCase() === 'dhaka' ? 'dhaka' : 'outside';
}

export const ZONE_LABELS: Record<DeliveryZone, string> = {
  dhaka: 'Inside Dhaka',
  outside: 'Outside Dhaka',
};

// ---------------------------------------------------------------- phone numbers

/** Bangladeshi mobile numbers: 01XNNNNNNNN, optionally prefixed with 88 or +88. */
export const BD_MOBILE = /^(?:\+?88)?01[3-9]\d{8}$/;

/** Normalises any accepted spelling ("+880 1712-345 678") to "+8801712345678", or null if invalid. */
export function normalizeBdMobile(input: string): string | null {
  const compact = input.replace(/[\s\-().]/g, '');
  if (!BD_MOBILE.test(compact)) return null;
  return `+880${compact.slice(-10)}`;
}

/** "+8801712345678" → "01712-345678" for display. */
export function formatBdMobile(phone: string): string {
  const m = /^\+?(?:88)?(01\d{3})(\d{6})$/.exec(phone.replace(/[\s\-]/g, ''));
  return m ? `${m[1]}-${m[2]}` : phone;
}

/** wa.me link for a Bangladeshi mobile, or null. */
export function whatsappLink(phone: string): string | null {
  const n = normalizeBdMobile(phone);
  return n ? `https://wa.me/${n.slice(1)}` : null;
}

/** Masks a mobile wallet number for receipts: "01712-•••678". */
export function maskMobile(phone: string): string {
  const n = normalizeBdMobile(phone);
  if (!n) return '';
  const local = `0${n.slice(4)}`;
  return `${local.slice(0, 5)}-•••${local.slice(-3)}`;
}
