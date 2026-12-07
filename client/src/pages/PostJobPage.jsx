import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Save } from 'lucide-react';
import { apiRequest } from '../api/client';
import { LocationPicker } from '../components/LocationPicker';
import { WORK_TYPES, searchAreaCoordinates } from '../utils/locations';

function todayIsoDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function PostJobPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();

  const [typeOfWork, setTypeOfWork] = useState('Cook');
  const [customWork, setCustomWork] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState(12.9716);
  const [lng, setLng] = useState(77.6412);
  const [pinTouched, setPinTouched] = useState(isEditing);
  const [gpsStatus, setGpsStatus] = useState('');
  const [wageAmount, setWageAmount] = useState('600');
  const [wageUnit, setWageUnit] = useState('per_day');
  const [timing, setTiming] = useState('9 AM - 6 PM');
  const [jobDate, setJobDate] = useState(todayIsoDate());
  const [duration, setDuration] = useState('1 day');

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isEditing || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(5)));
        setLng(Number(pos.coords.longitude.toFixed(5)));
        setPinTouched(true);
        setGpsStatus('Pinned to your current GPS location.');
      },
      () => {
        setGpsStatus('Enter your address and click "Pin Address" so nearby workers see this job.');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  }, [isEditing]);

  useEffect(() => {
    if (!id) return;
    apiRequest(`/jobs/${id}`)
      .then((data) => {
        const j = data.job;
        if (WORK_TYPES.includes(j.typeOfWork)) {
          setTypeOfWork(j.typeOfWork);
        } else {
          setTypeOfWork('Other');
          setCustomWork(j.typeOfWork);
        }
        setDescription(j.description || '');
        setAddress(j.address || '');
        if (j.location?.coordinates?.length === 2) {
          setLng(j.location.coordinates[0]);
          setLat(j.location.coordinates[1]);
        }
        setWageAmount(String(j.wageAmount));
        setWageUnit(j.wageUnit);
        setTiming(j.timing);
        setJobDate(j.jobDate ? j.jobDate.slice(0, 10) : todayIsoDate());
        setDuration(j.duration);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const handleFindAddressOnMap = async () => {
    if (!address.trim()) return;
    setError('');
    try {
      const results = await searchAreaCoordinates(address);
      if (results[0]) {
        setLat(Number(results[0].lat.toFixed(5)));
        setLng(Number(results[0].lng.toFixed(5)));
        setPinTouched(true);
        setGpsStatus(`Pinned to ${results[0].label.split(',').slice(0, 2).join(', ')}`);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const finalWork = typeOfWork === 'Other' ? customWork.trim() : typeOfWork;
    if (!finalWork) {
      setError('Please select or enter the type of work.');
      return;
    }
    const wageNum = Number(wageAmount);
    if (Number.isNaN(wageNum) || wageNum <= 0) {
      setError('Wage must be a positive number.');
      return;
    }
    if (jobDate < todayIsoDate()) {
      setError('Job date cannot be in the past.');
      return;
    }

    setSaving(true);
    try {
      let submitLat = lat;
      let submitLng = lng;

      if (!pinTouched && address.trim()) {
        try {
          const matches = await searchAreaCoordinates(address.trim());
          if (matches[0]) {
            submitLat = Number(matches[0].lat.toFixed(5));
            submitLng = Number(matches[0].lng.toFixed(5));
          }
        } catch {
          // Keep fallback coordinates
        }
      }

      const payload = {
        typeOfWork: finalWork,
        description,
        address,
        lat: submitLat,
        lng: submitLng,
        wageAmount: wageNum,
        wageUnit,
        timing,
        jobDate,
        duration,
      };
      if (isEditing) {
        await apiRequest(`/jobs/${id}`, { method: 'PATCH', body: payload });
      } else {
        await apiRequest('/jobs', { method: 'POST', body: payload });
      }
      navigate('/recruiter');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 36 }}>
        <p className="muted">Loading job details...</p>
      </div>
    );
  }

  return (
    <div className="page-container-narrow stack-lg" style={{ margin: '0 auto' }}>
      <div className="row-between">
        <div>
          <h1 className="page-title">{isEditing ? 'Edit Job Posting' : 'Post a Job'}</h1>
          <p className="muted">Describe the work clearly — nearby workers will see it immediately.</p>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(-1)}>
          <ArrowLeft size={15} /> Back
        </button>
      </div>

      <form className="card stack-lg" onSubmit={handleSubmit}>
        <section className="stack-sm">
          <h2 className="section-title">1. Work Details</h2>
          <div className="input-group">
            <span className="input-label">Type of Work</span>
            <div className="row-wrap">
              {[...WORK_TYPES, 'Other'].map((wt) => (
                <button
                  key={wt}
                  type="button"
                  className={`chip ${typeOfWork === wt ? 'active' : ''}`}
                  onClick={() => setTypeOfWork(wt)}
                >
                  {wt}
                </button>
              ))}
            </div>
            {typeOfWork === 'Other' && (
              <input
                type="text"
                className="input"
                placeholder="Enter work type (e.g. Painter, Mason)"
                value={customWork}
                onChange={(e) => setCustomWork(e.target.value)}
                required
              />
            )}
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="job-desc">
              Short Note (Optional)
            </label>
            <input
              id="job-desc"
              type="text"
              className="input"
              placeholder="e.g. Morning breakfast & lunch prep for small hotel"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </section>

        <div className="divider" />

        <section className="stack-sm">
          <h2 className="section-title">2. Pay & Schedule</h2>
          <div className="grid-2" style={{ gap: 12 }}>
            <div className="input-group">
              <label className="input-label" htmlFor="wage-amount">
                Wage (₹)
              </label>
              <input
                id="wage-amount"
                type="number"
                min="1"
                className="input tabular"
                value={wageAmount}
                onChange={(e) => setWageAmount(e.target.value)}
                required
              />
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="wage-unit">
                Pay Basis
              </label>
              <select
                id="wage-unit"
                className="select"
                value={wageUnit}
                onChange={(e) => setWageUnit(e.target.value)}
              >
                <option value="per_day">Per Day</option>
                <option value="per_hour">Per Hour</option>
                <option value="per_job">Per Job</option>
              </select>
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="job-date">
                Start Date
              </label>
              <input
                id="job-date"
                type="date"
                min={todayIsoDate()}
                className="input"
                value={jobDate}
                onChange={(e) => setJobDate(e.target.value)}
                required
              />
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="job-duration">
                Duration
              </label>
              <input
                id="job-duration"
                type="text"
                className="input"
                placeholder="e.g. 1 day, 2 weeks"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="job-timing">
              Working Hours / Timing
            </label>
            <input
              id="job-timing"
              type="text"
              className="input"
              placeholder="e.g. 9 AM - 6 PM"
              value={timing}
              onChange={(e) => setTiming(e.target.value)}
              required
            />
          </div>
        </section>

        <div className="divider" />

        <section className="stack-sm">
          <h2 className="section-title">3. Workplace & Map Pin</h2>
          <div className="input-group">
            <label className="input-label" htmlFor="job-address">
              Address / Landmark
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="job-address"
                type="text"
                className="input"
                placeholder="Shop/House name, street, city"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ whiteSpace: 'nowrap' }}
                onClick={handleFindAddressOnMap}
              >
                <MapPin size={15} /> Pin Address
              </button>
            </div>
            {gpsStatus && <span className="caption">{gpsStatus}</span>}
          </div>

          <LocationPicker
            lat={lat}
            lng={lng}
            onChange={(nextLat, nextLng) => {
              setLat(nextLat);
              setLng(nextLng);
              setPinTouched(true);
            }}
            onAddressSuggestion={(suggested) => {
              if (!address.trim()) setAddress(suggested);
            }}
          />
        </section>

        {error && <div className="alert alert-error">{error}</div>}

        <button type="submit" className="btn btn-primary btn-full" disabled={saving}>
          <Save size={17} />
          {saving ? 'Publishing...' : isEditing ? 'Save Changes' : 'Publish Job'}
        </button>
      </form>
    </div>
  );
}
