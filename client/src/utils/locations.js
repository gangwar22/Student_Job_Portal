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
  return `₹${amount} ${formatWageUnit(unit)}`;
}

export function formatWageUnit(unit) {
  const labels = {
    per_day: 'per day',
    per_hour: 'per hour',
    per_job: 'per job',
    per_month: 'per month',
    per_year: 'per year',
  };
  return labels[unit] || 'per day';
}

export function formatEmploymentType(type, workingHoursPerDay, workingDaysPerWeek) {
  const base = type === 'part_time' ? 'Part-time' : 'Full-time';
  const details = [];
  const hours = Number(workingHoursPerDay);
  if (!Number.isNaN(hours) && hours > 0) {
    details.push(`${hours} hrs/day`);
  }
  const days = Number(workingDaysPerWeek);
  if (Number.isInteger(days) && days >= 1 && days <= 7) {
    details.push(`${days} days/wk`);
  }
  return details.length > 0 ? `${base} (${details.join(', ')})` : base;
}

export function formatJobDuration(duration, durationMonths, durationDays) {
  const days = Number(durationDays);
  if (Number.isInteger(days) && days > 0) {
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }
  const months = Number(durationMonths);
  if (Number.isInteger(months) && months > 0) {
    return `${months} ${months === 1 ? 'month' : 'months'}`;
  }
  return duration || '';
}

export function formatDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function buildGeocodeCandidates(rawQuery) {
  const trimmed = String(rawQuery || '').trim().replace(/[.\s]+$/, '');
  if (!trimmed) return [];

  const pinMatch = trimmed.match(/\b([1-9]\d{5})\b/);
  const pinCode = pinMatch ? pinMatch[1] : null;

  const cleanedParts = trimmed
    .replace(/[–—-]+/g, ',')
    .split(',')
    .map((part) =>
      part
        .replace(/\b(district|dist\.?|tehsil|taluka|block)\b/gi, '')
        .replace(/\b[1-9]\d{5}\b/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter((part) => part && !/^india$/i.test(part));

  const candidates = [];
  const addCandidate = (q) => {
    const clean = String(q || '').trim();
    if (clean && !candidates.includes(clean)) {
      candidates.push(clean);
    }
  };

  addCandidate(trimmed);
  if (cleanedParts.length > 0 && cleanedParts.length <= 3) {
    addCandidate(cleanedParts.join(', '));
  }
  if (cleanedParts.length >= 3) {
    addCandidate(cleanedParts.slice(-3).join(', '));
  }
  if (cleanedParts.length >= 2) {
    addCandidate(cleanedParts.slice(-2).join(', '));
  }
  if (pinCode) {
    addCandidate(pinCode);
  }
  if (cleanedParts.length === 1) {
    addCandidate(cleanedParts[0]);
  }

  return candidates.slice(0, 5);
}

async function queryNominatim(candidate) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=4&q=${encodeURIComponent(candidate)}`;
  const resp = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!resp.ok) {
    return { ok: false, results: [] };
  }
  const results = await resp.json();
  if (!Array.isArray(results) || results.length === 0) {
    return { ok: true, results: [] };
  }
  return {
    ok: true,
    results: results.map((r) => ({
      label: r.display_name,
      lat: Number(r.lat),
      lng: Number(r.lon),
    })),
  };
}

async function queryPhoton(candidate) {
  const url = `https://photon.komoot.io/api/?limit=4&q=${encodeURIComponent(candidate)}`;
  const resp = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!resp.ok) {
    return { ok: false, results: [] };
  }
  const data = await resp.json();
  const features = Array.isArray(data?.features) ? data.features : [];
  const indian = features.filter(
    (f) => f?.properties?.countrycode === 'IN' || f?.properties?.country === 'India'
  );
  const picked = indian.length > 0 ? indian : features;
  if (picked.length === 0) {
    return { ok: true, results: [] };
  }
  return {
    ok: true,
    results: picked
      .filter((f) => Array.isArray(f?.geometry?.coordinates) && f.geometry.coordinates.length >= 2)
      .map((f) => {
        const p = f.properties || {};
        const label = [p.name, p.city || p.county, p.state, p.postcode, p.country]
          .filter(Boolean)
          .join(', ');
        return {
          label: label || candidate,
          lat: Number(f.geometry.coordinates[1]),
          lng: Number(f.geometry.coordinates[0]),
        };
      }),
  };
}

/**
 * Look up an Indian locality/area or full company address using OpenStreetMap Nominatim
 * (with Photon fallback), progressively falling back to locality/district/PIN code.
 */
export async function searchAreaCoordinates(query) {
  const candidates = buildGeocodeCandidates(query);
  if (candidates.length === 0) {
    throw new Error('Enter an area or landmark to search.');
  }

  let hadNetworkFailure = false;

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    if (i > 0) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }

    try {
      const nom = await queryNominatim(candidate);
      if (nom.results.length > 0) return nom.results;
      if (!nom.ok) hadNetworkFailure = true;
    } catch {
      hadNetworkFailure = true;
    }

    try {
      const pho = await queryPhoton(candidate);
      if (pho.results.length > 0) return pho.results;
      if (!pho.ok) hadNetworkFailure = true;
    } catch {
      hadNetworkFailure = true;
    }
  }

  if (hadNetworkFailure) {
    throw new Error('Location search failed. Try again or use Current GPS.');
  }
  throw new Error('Area not found. Try a nearby town, PIN code, or Use Current GPS.');
}
