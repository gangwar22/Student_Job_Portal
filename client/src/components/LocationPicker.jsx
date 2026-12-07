import { useState } from 'react';
import { Crosshair, MapPin, Search } from 'lucide-react';
import { AREA_PRESETS, searchAreaCoordinates } from '../utils/locations';

/**
 * Mobile-friendly location selector with GPS capture, area search, presets,
 * and an interactive coordinate pin pad (COEP-safe without external iframe/tiles).
 */
export function LocationPicker({ lat, lng, onChange, onAddressSuggestion }) {
  const [searchText, setSearchText] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState([]);
  const [locError, setLocError] = useState('');
  const [anchor, setAnchor] = useState({
    lat: lat ?? 12.9716,
    lng: lng ?? 77.6412,
  });

  const handleUseGps = () => {
    setLocError('');
    if (!navigator.geolocation) {
      setLocError('GPS is not supported by this browser. Search or pick an area below.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(5));
        const nextLng = Number(pos.coords.longitude.toFixed(5));
        setAnchor({ lat: nextLat, lng: nextLng });
        onChange(nextLat, nextLng);
      },
      () => {
        setLocError('Location permission denied. Search your area or tap a locality preset below.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSearch = async () => {
    setLocError('');
    setSearching(true);
    try {
      const found = await searchAreaCoordinates(searchText);
      setResults(found);
      if (found[0]) {
        const nextLat = Number(found[0].lat.toFixed(5));
        const nextLng = Number(found[0].lng.toFixed(5));
        setAnchor({ lat: nextLat, lng: nextLng });
        onChange(nextLat, nextLng);
        if (onAddressSuggestion) onAddressSuggestion(found[0].label.split(',').slice(0, 3).join(', '));
      }
    } catch (err) {
      setLocError(err.message);
    } finally {
      setSearching(false);
    }
  };

  // Click anywhere on the local ~4km x 4km map grid to fine-tune pin
  const handleMapPadClick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = (e.clientX - rect.left) / rect.width - 0.5; // -0.5 to 0.5
    const yRatio = 0.5 - (e.clientY - rect.top) / rect.height; // -0.5 to 0.5
    const spanDeg = 0.04; // ~4.4 km across
    const nextLat = Number((anchor.lat + yRatio * spanDeg).toFixed(5));
    const nextLng = Number((anchor.lng + xRatio * spanDeg).toFixed(5));
    onChange(nextLat, nextLng);
  };

  const pinLeftPct = Math.min(95, Math.max(5, 50 + ((lng - anchor.lng) / 0.04) * 100));
  const pinTopPct = Math.min(95, Math.max(5, 50 - ((lat - anchor.lat) / 0.04) * 100));

  return (
    <div className="stack-sm">
      <div className="row-wrap">
        <button type="button" className="btn btn-outline btn-sm" onClick={handleUseGps}>
          <Crosshair size={16} /> Use My GPS
        </button>
        <div style={{ display: 'flex', flex: 1, minWidth: 200, gap: 6 }}>
          <input
            type="text"
            className="input"
            style={{ minHeight: 40, padding: '6px 10px' }}
            placeholder="Search area (e.g. Indiranagar)"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSearch();
              }
            }}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleSearch}
            disabled={searching}
          >
            <Search size={16} />
          </button>
        </div>
      </div>

      {locError && <div className="alert alert-error">{locError}</div>}

      {results.length > 1 && (
        <div className="row-wrap">
          {results.map((r, i) => (
            <button
              key={i}
              type="button"
              className="chip"
              onClick={() => {
                const nextLat = Number(r.lat.toFixed(5));
                const nextLng = Number(r.lng.toFixed(5));
                setAnchor({ lat: nextLat, lng: nextLng });
                onChange(nextLat, nextLng);
                if (onAddressSuggestion) onAddressSuggestion(r.label.split(',').slice(0, 3).join(', '));
              }}
            >
              {r.label.split(',').slice(0, 2).join(', ')}
            </button>
          ))}
        </div>
      )}

      <div className="row-wrap">
        {AREA_PRESETS.slice(0, 4).map((p) => (
          <button
            key={p.label}
            type="button"
            className="chip"
            style={{ minHeight: 32, fontSize: '0.78rem', padding: '4px 10px' }}
            onClick={() => {
              setAnchor({ lat: p.lat, lng: p.lng });
              onChange(p.lat, p.lng);
              if (onAddressSuggestion) onAddressSuggestion(p.label);
            }}
          >
            {p.label.split(',')[0]}
          </button>
        ))}
      </div>

      {/* Interactive Pin Pad */}
      <div
        onClick={handleMapPadClick}
        role="button"
        tabIndex={0}
        aria-label="Tap to drop job location pin"
        style={{
          position: 'relative',
          height: 165,
          borderRadius: 12,
          border: '1.5px solid #cbd5e1',
          background:
            'radial-gradient(circle at center, #ecfdf5 0%, #f0f9ff 65%, #e2e8f0 100%)',
          backgroundImage:
            'linear-gradient(to right, rgba(15, 118, 110, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(15, 118, 110, 0.08) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          overflow: 'hidden',
          cursor: 'crosshair',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 8,
            left: 10,
            background: 'rgba(255,255,255,0.9)',
            padding: '2px 8px',
            borderRadius: 8,
            fontSize: '0.74rem',
            fontWeight: 700,
            color: '#0f766e',
          }}
        >
          Tap map pad to move pin ({lat.toFixed(4)}, {lng.toFixed(4)})
        </div>

        <div
          style={{
            position: 'absolute',
            left: `${pinLeftPct}%`,
            top: `${pinTopPct}%`,
            transform: 'translate(-50%, -90%)',
            color: '#ea580c',
            pointerEvents: 'none',
          }}
        >
          <MapPin size={34} fill="#ea580c" stroke="#ffffff" strokeWidth={1.8} />
        </div>
      </div>
    </div>
  );
}
