const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatDateIndo(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '-';
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1] ?? ''} ${y}`;
}

export function formatDateShort(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '-';
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${SHORT_MONTH_NAMES[m - 1] ?? ''} ${y}`;
}

export function getMonthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? '-';
}

export function getQuarterLabel(quarter: number): string {
  switch (quarter) {
    case 1:
      return 'Triwulan I (Jan - Mar)';
    case 2:
      return 'Triwulan II (Apr - Jun)';
    case 3:
      return 'Triwulan III (Jul - Sep)';
    case 4:
      return 'Triwulan IV (Okt - Des)';
    default:
      return `Triwulan ${quarter}`;
  }
}

export function getQuarterMonths(quarter: number): number[] {
  const start = (quarter - 1) * 3 + 1;
  return [start, start + 1, start + 2];
}

export function extractYouTubeEmbedUrl(rawUrl?: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      if (/^[a-zA-Z0-9_-]{6,15}$/.test(id)) {
        return `https://www.youtube.com/embed/${id}`;
      }
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname.startsWith('/embed/')) {
        const id = parsed.pathname.replace('/embed/', '').split('/')[0];
        if (/^[a-zA-Z0-9_-]{6,15}$/.test(id)) {
          return `https://www.youtube.com/embed/${id}`;
        }
      }
      if (parsed.pathname.startsWith('/shorts/')) {
        const id = parsed.pathname.replace('/shorts/', '').split('/')[0];
        if (/^[a-zA-Z0-9_-]{6,15}$/.test(id)) {
          return `https://www.youtube.com/embed/${id}`;
        }
      }
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,15}$/.test(v)) {
        return `https://www.youtube.com/embed/${v}`;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function assetUrl(path: string): string {
  if (!path) return path;
  if (/^(data:|https?:|blob:)/i.test(path)) return path;
  if (path.startsWith('/')) {
    const base = import.meta.env.BASE_URL || '/';
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;
    return `${normalizedBase}${path.slice(1)}`;
  }
  return path;
}

export function isSafeMediaUrl(url: string): boolean {
  if (!url) return false;
  if (
    url.startsWith('/src/assets/') ||
    url.startsWith('./src/assets/') ||
    url.startsWith('/assets/') ||
    url.startsWith('./assets/')
  ) {
    return true;
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(url)) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function calculateDonationSplit(amount: number) {
  const clean = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  const rtShare = Math.round(clean * 0.2);
  const rwDevelopmentShare = Math.round(clean * 0.2);
  const assetMaintenanceShare = clean - rtShare - rwDevelopmentShare;
  return {
    total: clean,
    rtShare,
    rwDevelopmentShare,
    assetMaintenanceShare,
  };
}

export function parseDigitsOnly(input: string): string {
  return input.replace(/[^\d]/g, '');
}

export function formatNumberDots(digits: string): string {
  if (!digits) return '';
  const num = Number(digits);
  if (!Number.isFinite(num)) return '';
  return num.toLocaleString('id-ID');
}

export function getLoanItemLabel(itemType: string, itemCustom?: string): string {
  if (itemType === 'Lain-lain' && itemCustom?.trim()) {
    return `${itemCustom.trim()} (Lain-lain)`;
  }
  return itemType;
}

export function getDatesInRange(startDate: string, endDate: string): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return [];
  }
  const result: string[] = [];
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (end < start) return [startDate];

  const cursor = new Date(start);
  let guard = 0;
  while (cursor <= end && guard < 120) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const d = String(cursor.getDate()).padStart(2, '0');
    result.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return result;
}
