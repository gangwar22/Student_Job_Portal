export const WORK_TYPES = [
  'Cook',
  'Driver',
  'Security Guard',
  'Helper',
  'Cleaner',
  'Delivery',
  'Plumber',
  'Electrician',
];

export const AREA_PRESETS = [
  { label: 'Indiranagar, Bengaluru', lat: 12.9716, lng: 77.6412 },
  { label: 'Koramangala, Bengaluru', lat: 12.9352, lng: 77.6245 },
  { label: 'Whitefield, Bengaluru', lat: 12.9698, lng: 77.7499 },
  { label: 'MG Road, Bengaluru', lat: 12.9756, lng: 77.6066 },
  { label: 'Andheri West, Mumbai', lat: 19.1364, lng: 72.8296 },
  { label: 'Connaught Place, New Delhi', lat: 28.6315, lng: 77.2167 },
];

export function formatWage(amount, unit) {
  const label =
    unit === 'per_hour' ? '/ hour' : unit === 'per_job' ? '/ job' : '/ day';
  return `₹${amount} ${label}`;
}

export function formatDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Look up an Indian locality/area name using OpenStreetMap Nominatim.
 */
export async function searchAreaCoordinates(query) {
  const q = String(query || '').trim();
  if (!q) throw new Error('Enter an area or landmark to search.');
  const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=4&q=${encodeURIComponent(q)}`;
  const resp = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!resp.ok) {
    throw new Error('Area search failed. Pick an area preset or adjust pin manually.');
  }
  const results = await resp.json();
  if (!Array.isArray(results) || results.length === 0) {
    throw new Error('Area not found. Try a nearby landmark or city name.');
  }
  return results.map((r) => ({
    label: r.display_name,
    lat: Number(r.lat),
    lng: Number(r.lon),
  }));
}
