import { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  Crosshair,
  Globe,
  MapPin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { RatingBadge } from '../components/RatingBadge';
import {
  AREA_PRESETS,
  WORK_TYPES,
  formatDate,
  formatWage,
  searchAreaCoordinates,
} from '../utils/locations';

export function WorkerFeedPage({ onLocationUpdate }) {
  const [feedMode, setFeedMode] = useState('nearby'); // nearby | all
  const [coords, setCoords] = useState(null);
  const [locationLabel, setLocationLabel] = useState('Detecting your location...');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [manualQuery, setManualQuery] = useState('');
  const [radius, setRadius] = useState(5);
  const [typeFilter, setTypeFilter] = useState('All');
  const [nearbyJobs, setNearbyJobs] = useState([]);
  const [allOpenJobs, setAllOpenJobs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [applyingId, setApplyingId] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const updateLocation = useCallback(
    (lat, lng, label) => {
      const next = { lat, lng };
      setCoords(next);
      setLocationLabel(label);
      setPermissionDenied(false);
      if (onLocationUpdate) onLocationUpdate(next);
    },
    [onLocationUpdate]
  );

  const captureGps = useCallback(() => {
    setError('');
    if (!navigator.geolocation) {
      setPermissionDenied(true);
      setLocationLabel('GPS unavailable. Choose your area manually below.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        updateLocation(
          pos.coords.latitude,
          pos.coords.longitude,
          `Current GPS (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`
        );
      },
      () => {
        setPermissionDenied(true);
        setLocationLabel('Location permission denied. Pick an area or view All Open Jobs.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [updateLocation]);

  useEffect(() => {
    captureGps();
  }, [captureGps]);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const openParams = new URLSearchParams();
      if (coords) {
        openParams.set('lat', String(coords.lat));
        openParams.set('lng', String(coords.lng));
      }
      if (typeFilter !== 'All') {
        openParams.set('typeOfWork', typeFilter);
      }

      const requests = [apiRequest(`/jobs/open?${openParams.toString()}`)];

      if (coords) {
        const nearbyParams = new URLSearchParams({
          lat: String(coords.lat),
          lng: String(coords.lng),
          radius: String(radius),
        });
        if (typeFilter !== 'All') {
          nearbyParams.set('typeOfWork', typeFilter);
        }
        requests.push(apiRequest(`/jobs/nearby?${nearbyParams.toString()}`));
      }

      const [openRes, nearbyRes] = await Promise.all(requests);
      setAllOpenJobs(openRes.jobs || []);
      setNearbyJobs(nearbyRes?.jobs || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [coords, radius, typeFilter]);

  useEffect(() => {
    void fetchJobs();
  }, [fetchJobs]);

  const handleManualAreaSearch = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const results = await searchAreaCoordinates(manualQuery);
      if (results[0]) {
        updateLocation(
          results[0].lat,
          results[0].lng,
          results[0].label.split(',').slice(0, 2).join(', ')
        );
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleApply = async (jobId) => {
    setApplyingId(jobId);
    setError('');
    setToast('');
    try {
      await apiRequest('/applications', {
        method: 'POST',
        body: { jobId },
      });
      setToast('Applied! Track your application under the Applied tab.');
      const markApplied = (list) =>
        list.map((j) => (j._id === jobId ? { ...j, myApplicationStatus: 'applied' } : j));
      setNearbyJobs(markApplied);
      setAllOpenJobs(markApplied);
    } catch (err) {
      setError(err.message);
    } finally {
      setApplyingId(null);
    }
  };

  const switchToDemoHub = () => {
    updateLocation(12.9716, 77.6412, 'Indiranagar, Bengaluru (Demo Hub)');
  };

  const displayedJobs = feedMode === 'nearby' ? nearbyJobs : allOpenJobs;

  return (
    <div className="stack-md">
      {/* Location & Radius Hero Card */}
      <div className="hero-card stack-sm">
        <div className="row-between">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                background: 'rgba(255,255,255,0.18)',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <MapPin size={20} color="#ffffff" />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>Jobs Dashboard</div>
              <div className="muted" style={{ fontSize: '0.82rem' }}>{locationLabel}</div>
            </div>
          </div>

          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}
              onClick={fetchJobs}
              aria-label="Refresh jobs"
            >
              <RefreshCw size={15} />
            </button>
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}
              onClick={captureGps}
            >
              <Crosshair size={15} /> GPS
            </button>
          </div>
        </div>

        <div
          style={{
            background: 'rgba(255,255,255,0.12)',
            borderRadius: 12,
            padding: '10px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.88rem' }}>
            <SlidersHorizontal size={15} /> Nearby Radius: {radius} km ({nearbyJobs.length})
          </span>
          <input
            type="range"
            min={1}
            max={10}
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
            style={{ width: 145, accentColor: '#5eead4' }}
            aria-label="Search radius in kilometers"
          />
        </div>

        {/* Feed Mode Tabs: Nearby (within radius) vs All Open Jobs */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            type="button"
            className="btn btn-sm"
            style={{
              background: feedMode === 'nearby' ? '#ffffff' : 'rgba(255,255,255,0.16)',
              color: feedMode === 'nearby' ? 'var(--primary-dark)' : '#ffffff',
            }}
            onClick={() => setFeedMode('nearby')}
          >
            <MapPin size={15} /> Nearby ({nearbyJobs.length})
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{
              background: feedMode === 'all' ? '#ffffff' : 'rgba(255,255,255,0.16)',
              color: feedMode === 'all' ? 'var(--primary-dark)' : '#ffffff',
            }}
            onClick={() => setFeedMode('all')}
          >
            <Globe size={15} /> All Open ({allOpenJobs.length})
          </button>
        </div>
      </div>

      {/* Area Search & Work Type Filters */}
      <div className="card stack-sm">
        {permissionDenied && (
          <div className="alert alert-info">
            Location permission denied. Enter your area below or switch to the &quot;All Open&quot; tab above.
          </div>
        )}

        <form onSubmit={handleManualAreaSearch} style={{ display: 'flex', gap: 8 }}>
          <input
            type="text"
            className="input"
            style={{ minHeight: 42 }}
            placeholder="Search area (e.g. New Delhi, Indiranagar)"
            value={manualQuery}
            onChange={(e) => setManualQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm" style={{ minHeight: 42 }}>
            <Search size={16} /> Go
          </button>
        </form>

        <div className="row-wrap">
          {AREA_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="chip"
              style={{ minHeight: 32, padding: '4px 10px', fontSize: '0.78rem' }}
              onClick={() => updateLocation(preset.lat, preset.lng, preset.label)}
            >
              {preset.label.split(',')[0]}
            </button>
          ))}
        </div>

        <div className="divider" />

        <div className="row-wrap">
          {['All', ...WORK_TYPES].map((wt) => (
            <button
              key={wt}
              type="button"
              className={`chip ${typeFilter === wt ? 'active' : ''}`}
              style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.82rem' }}
              onClick={() => setTypeFilter(wt)}
            >
              {wt}
            </button>
          ))}
        </div>
      </div>

      {toast && <div className="alert alert-success">{toast}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {/* Job Cards */}
      {feedMode === 'nearby' && !coords ? (
        <div className="card stack-md" style={{ textAlign: 'center', padding: 28, alignItems: 'center' }}>
          <p className="muted">Waiting for GPS or manual area selection...</p>
          <div className="row-wrap" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary" onClick={switchToDemoHub}>
              <Sparkles size={17} /> Indiranagar Hub
            </button>
            <button type="button" className="btn btn-outline" onClick={() => setFeedMode('all')}>
              <Globe size={17} /> View All Open ({allOpenJobs.length})
            </button>
          </div>
        </div>
      ) : loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 28 }}>
          <p className="muted">Loading open jobs...</p>
        </div>
      ) : displayedJobs.length === 0 ? (
        <div className="card stack-md" style={{ textAlign: 'center', padding: 28, alignItems: 'center' }}>
          <h3>
            {feedMode === 'nearby'
              ? `No open jobs within ${radius} km of this location`
              : 'No open jobs available right now'}
          </h3>
          {feedMode === 'nearby' && allOpenJobs.length > 0 ? (
            <>
              <p className="muted">
                There are <strong>{allOpenJobs.length} open jobs</strong> in other areas. View them all or increase your radius.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setFeedMode('all')}
              >
                <Globe size={17} /> Show All {allOpenJobs.length} Open Jobs
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={switchToDemoHub}>
              <Sparkles size={17} /> Switch to Indiranagar Demo Hub
            </button>
          )}
        </div>
      ) : (
        <div className="stack-md">
          {displayedJobs.map((job) => (
            <div key={job._id} className="card job-card stack-sm">
              <div className="row-between">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className="work-icon-box">
                    <Briefcase size={20} />
                  </div>
                  <div>
                    <h2 style={{ fontSize: '1.12rem', fontWeight: 800, lineHeight: 1.2 }}>
                      {job.typeOfWork}
                    </h2>
                    {job.distanceKm !== null && job.distanceKm !== undefined ? (
                      <span className="badge badge-primary" style={{ marginTop: 3 }}>
                        {job.distanceKm} km away
                      </span>
                    ) : (
                      <span className="badge badge-neutral" style={{ marginTop: 3 }}>
                        Open Job
                      </span>
                    )}
                  </div>
                </div>

                <div className="wage-pill">{formatWage(job.wageAmount, job.wageUnit)}</div>
              </div>

              {job.description && (
                <p style={{ fontSize: '0.92rem', color: 'var(--text)' }}>{job.description}</p>
              )}

              <div className="stack-sm" style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MapPin size={15} color="var(--primary)" /> {job.address}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={15} color="var(--primary)" /> {job.timing} • {formatDate(job.jobDate)} •{' '}
                  {job.duration}
                </div>
              </div>

              <div className="divider" />

              <div className="row-between">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                    {job.recruiter?.name || 'Recruiter'}
                  </span>
                  <RatingBadge
                    averageRating={job.recruiter?.averageRating}
                    ratingCount={job.recruiter?.ratingCount}
                  />
                </div>

                {job.myApplicationStatus ? (
                  <span className="badge badge-success" style={{ padding: '6px 12px' }}>
                    <CheckCircle2 size={14} /> {job.myApplicationStatus}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={applyingId === job._id}
                    onClick={() => handleApply(job._id)}
                  >
                    {applyingId === job._id ? 'Applying...' : 'Apply in 1 Tap'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
