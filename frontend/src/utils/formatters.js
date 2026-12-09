/**
 * Format numeric amount to Vietnamese currency string: e.g. 4.500.000 đ
 */
export function formatCurrency(amount) {
  const num = Number(amount);
  if (Number.isNaN(num)) return '0 đ';
  return `${new Intl.NumberFormat('vi-VN').format(num)} đ`;
}

/**
 * Parse a YYYY-MM-DD or SQLite/ISO datetime string safely into a Date object.
 * For pure YYYY-MM-DD dates, parse in local time to avoid UTC off-by-one day shifts.
 */
function parseDateValue(value) {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const str = String(value).trim();
  if (!str) return null;

  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]) - 1;
    const day = Number(ymdMatch[3]);
    const d = new Date(year, month, day);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Handle SQLite "YYYY-MM-DD HH:MM:SS" or ISO strings
  const normalized = str.includes(' ') && !str.includes('T') ? str.replace(' ', 'T') : str;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Format date string to DD/MM/YYYY
 */
export function formatDate(value) {
  const d = parseDateValue(value);
  if (!d) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Format datetime string to DD/MM/YYYY HH:mm
 */
export function formatDateTime(value) {
  const d = parseDateValue(value);
  if (!d) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

/**
 * Calculate integer age from YYYY-MM-DD (or Date/ISO string) against current date.
 */
export function calculateAge(dobValue) {
  const dob = parseDateValue(dobValue);
  if (!dob) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

/**
 * Extract 2-character uppercase initials from a full name (ignoring common academic titles).
 */
export function getInitials(fullName) {
  if (!fullName || typeof fullName !== 'string') return 'UP';
  const cleaned = fullName
    .replace(/^(PGS\.TS\.|PGS\.|GS\.TS\.|GS\.|TS\.|ThS\.|CN\.|KS\.)\s*/gi, '')
    .trim();
  if (!cleaned) return 'UP';

  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  const first = parts[0].charAt(0);
  const last = parts[parts.length - 1].charAt(0);
  return `${first}${last}`.toUpperCase();
}

/**
 * Map role code to default landing route
 */
export function getRoleHomePath(maVaiTro) {
  switch (maVaiTro) {
    case 'SINH_VIEN':
      return '/student/profile';
    case 'GIANG_VIEN':
      return '/lecturer/profile';
    case 'PHONG_DAO_TAO':
      return '/academic/students';
    case 'PHONG_TAI_CHINH':
      return '/finance/fees';
    case 'QUAN_TRI_VIEN':
      return '/admin/accounts';
    default:
      return '/login';
  }
}
