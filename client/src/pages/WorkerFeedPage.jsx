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
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { JobDescription } from '../components/JobDescription';
import { RatingBadge } from '../components/RatingBadge';
import {
  AREA_PRESETS,
  WORK_TYPES,
  formatDate,
  formatEmploymentType,
  formatJobDuration,
  formatWageUnit,
  searchAreaCoordinates,
} from '../utils/locations';
import { IT_SECTOR_FILTER } from '../utils/itJobs';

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
      setLocationLabel('GPS unavailable. Choose your area below.');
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
        setLocationLabel('Location permission denied. Enter an area or view All Open Jobs.');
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
      if (typeFilter === IT_SECTOR_FILTER) {
        openParams.set('jobSector', 'it');
      } else if (typeFilter !== 'All') {
        openParams.set('typeOfWork', typeFilter);
      }

      const requests = [apiRequest(`/jobs/open?${openParams.toString()}`)];

      if (coords) {
        const nearbyParams = new URLSearchParams({
          lat: String(coords.lat),
          lng: String(coords.lng),
          radius: String(radius),
        });
        if (typeFilter === IT_SECTOR_FILTER) {
          nearbyParams.set('jobSector', 'it');
        } else if (typeFilter !== 'All') {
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
      setToast('Application sent! You can track status under Applications.');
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
    updateLocation(12.9716, 77.6412, 'Indiranagar, Bengaluru');
  };

  const displayedJobs = feedMode === 'nearby' ? nearbyJobs : allOpenJobs;

  return (
    <div className="stack-lg">
      <div className="page-hero page-hero-worker">
        <div className="page-hero-copy">
          <span className="page-eyebrow">Opportunities near you</span>
          <h1 className="page-title">Find Work</h1>
          <p className="page-hero-location">
            <MapPin size={14} color="var(--brand)" /> {locationLabel}
          </p>
        </div>

        <div className="row-wrap">
          <div className="segmented" role="tablist" aria-label="Job feed mode">
            <button
              type="button"
              role="tab"
              aria-selected={feedMode === 'nearby'}
              className={`segmented-btn ${feedMode === 'nearby' ? 'active' : ''}`}
              onClick={() => setFeedMode('nearby')}
            >
              <MapPin size={14} /> Nearby ({nearbyJobs.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={feedMode === 'all'}
              className={`segmented-btn ${feedMode === 'all' ? 'active' : ''}`}
              onClick={() => setFeedMode('all')}
            >
              <Globe size={14} /> All Open ({allOpenJobs.length})
            </button>
          </div>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={fetchJobs}
            aria-label="Refresh jobs"
          >
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {/* Location & Filter Toolbar */}
      <div className="card stack-sm" style={{ padding: 16 }}>
        {permissionDenied && (
          <div className="alert alert-info">
            Location permission was denied. Search your area below or switch to the &quot;All Open&quot; tab.
          </div>
        )}

        <div className="row-between" style={{ flexWrap: 'wrap', gap: 12 }}>
          <form
            onSubmit={handleManualAreaSearch}
            style={{ display: 'flex', gap: 8, flex: 1, minWidth: 240 }}
          >
            <div style={{ position: 'relative', flex: 1 }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--ink-muted)',
                }}
              />
              <input
                type="text"
                className="input"
                style={{ paddingLeft: 36, minHeight: 40 }}
                placeholder="Enter area (e.g. New Delhi, Indiranagar)"
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-outline btn-sm" style={{ minHeight: 40 }}>
              Set Area
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ minHeight: 40 }}
              onClick={captureGps}
              title="Use Current GPS"
            >
              <Crosshair size={15} />
            </button>
          </form>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              background: 'var(--surface-subtle)',
              padding: '6px 12px',
              borderRadius: 10,
              border: '1px solid var(--border)',
            }}
          >
            <SlidersHorizontal size={14} color="var(--ink-secondary)" />
            <span className="tabular" style={{ fontSize: '0.82rem', fontWeight: 600 }}>
              Radius: {radius} km
            </span>
            <input
              type="range"
              min={1}
              max={10}
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              style={{ width: 110, accentColor: 'var(--brand)' }}
              aria-label="Search radius in kilometers"
            />
          </div>
        </div>

        {/* Horizontal Filter Rail */}
        <div className="filter-scroll">
          {['All', IT_SECTOR_FILTER, ...WORK_TYPES].map((wt) => (
            <button
              key={wt}
              type="button"
              className={`chip ${typeFilter === wt ? 'active' : ''}`}
              onClick={() => setTypeFilter(wt)}
            >
              {wt}
            </button>
          ))}
        </div>
      </div>

      {toast && <div className="alert alert-success">{toast}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {/* Job Feed Grid */}
      {feedMode === 'nearby' && !coords ? (
        <div className="card stack-md" style={{ textAlign: 'center', padding: 36, alignItems: 'center' }}>
          <p className="muted">Waiting for GPS or manual area selection...</p>
          <div className="row-wrap" style={{ justifyContent: 'center' }}>
            {AREA_PRESETS.slice(0, 2).map((p) => (
              <button
                key={p.label}
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => updateLocation(p.lat, p.lng, p.label)}
              >
                {p.label}
              </button>
            ))}
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setFeedMode('all')}>
              View All Open ({allOpenJobs.length})
            </button>
          </div>
        </div>
      ) : loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 36 }}>
          <p className="muted">Loading jobs...</p>
        </div>
      ) : displayedJobs.length === 0 ? (
        <div className="card stack-md" style={{ textAlign: 'center', padding: 36, alignItems: 'center' }}>
          <h2 className="section-title">
            {feedMode === 'nearby'
              ? `No open jobs within ${radius} km`
              : 'No open jobs found'}
          </h2>
          {feedMode === 'nearby' && allOpenJobs.length > 0 ? (
            <>
              <p className="muted">
                {allOpenJobs.length} open job{allOpenJobs.length === 1 ? '' : 's'} available in other areas.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setFeedMode('all')}
              >
                <Globe size={16} /> Show All Open Jobs ({allOpenJobs.length})
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-outline" onClick={switchToDemoHub}>
              Try Indiranagar, Bengaluru
            </button>
          )}
        </div>
      ) : (
        <div className="grid-2">
          {displayedJobs.map((job) => {
            const recruiterInitial = (job.recruiter?.name || 'R')[0]?.toUpperCase();
            return (
              <article key={job._id} className="card card-interactive stack-sm" style={{ justifyContent: 'space-between' }}>
                <div className="stack-sm">
                  <div className="row-between" style={{ alignItems: 'flex-start' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                      <div className="work-icon-box">
                        <Briefcase size={19} />
                      </div>
                      <div>
                        <h2 style={{ fontSize: '1.05rem', fontWeight: 700, lineHeight: 1.25 }}>
                          {job.typeOfWork}
                        </h2>
                        {job.jobSector === 'it' && (
                          <span className="badge badge-accent">IT &amp; Technology</span>
                        )}
                        {job.distanceKm !== null && job.distanceKm !== undefined ? (
                          <span className="caption tabular">
                            {job.distanceKm} km away
                          </span>
                        ) : (
                          <span className="caption">Open position</span>
                        )}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div className="wage-display">
                        ₹{job.wageAmount}
                      </div>
                      <div className="wage-unit">
                        {formatWageUnit(job.wageUnit)}
                      </div>
                    </div>
                  </div>

                  <JobDescription job={job} />

                  <div className="stack-xs" style={{ fontSize: '0.83rem', color: 'var(--ink-secondary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <MapPin size={14} color="var(--ink-muted)" />
                      <span>{job.address}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Clock size={14} color="var(--ink-muted)" />
                      <span>
                        {job.timing} • {formatDate(job.jobDate)} •{' '}
                        {formatEmploymentType(job.employmentType, job.workingHoursPerDay, job.workingDaysPerWeek)} •{' '}
                        {formatJobDuration(job.duration, job.durationMonths, job.durationDays)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="stack-sm">
                  <div className="divider" />
                  <div className="row-between">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span
                        className="user-avatar-sm"
                        style={{ background: 'var(--surface-subtle)', color: 'var(--ink)', border: '1px solid var(--border)' }}
                      >
                        {recruiterInitial}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                          {job.recruiter?.name || 'Recruiter'}
                        </span>
                        <RatingBadge
                          averageRating={job.recruiter?.averageRating}
                          ratingCount={job.recruiter?.ratingCount}
                        />
                      </div>
                    </div>

                    {job.myApplicationStatus ? (
                      <span className="badge badge-success">
                        <CheckCircle2 size={13} /> {job.myApplicationStatus}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={applyingId === job._id}
                        onClick={() => handleApply(job._id)}
                      >
                        {applyingId === job._id ? 'Applying...' : 'Apply'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
