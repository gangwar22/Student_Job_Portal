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

  // Auto-detect recruiter's current GPS for new jobs so nearby workers match accurately
  useEffect(() => {
    if (isEditing || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(5)));
        setLng(Number(pos.coords.longitude.toFixed(5)));
        setPinTouched(true);
        setGpsStatus('Location pinned to your current GPS.');
      },
      () => {
        setGpsStatus('Tip: Search your area below or tap "Find on Map" so workers nearby find this job.');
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

      // If recruiter didn't touch GPS/map pin, resolve typed address automatically
      if (!pinTouched && address.trim()) {
        try {
          const matches = await searchAreaCoordinates(address.trim());
          if (matches[0]) {
            submitLat = Number(matches[0].lat.toFixed(5));
            submitLng = Number(matches[0].lng.toFixed(5));
          }
        } catch {
          // Keep current coordinates if geocoding unavailable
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
      <div className="card" style={{ textAlign: 'center', padding: 24 }}>
        <p className="muted">Loading job details...</p>
      </div>
    );
  }

  return (
    <div className="stack-md">
      <div className="row-between">
        <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(-1)}>
          <ArrowLeft size={16} /> Back
        </button>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 800 }}>
          {isEditing ? 'Edit Job' : 'Post a Local Job'}
        </h2>
      </div>

      <form className="card stack-md" onSubmit={handleSubmit}>
        <div className="input-group">
          <span className="input-label">What work do you need?</span>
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
            Short note (optional)
          </label>
          <input
            id="job-desc"
            type="text"
            className="input"
            placeholder="e.g. Morning tiffin & lunch prep for small hotel"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="input-group">
          <label className="input-label" htmlFor="job-address">
            Work Place / Address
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
          {gpsStatus && (
            <span className="muted" style={{ fontSize: '0.78rem' }}>
              {gpsStatus}
            </span>
          )}
        </div>

        <div className="input-group">
          <span className="input-label">Pin Location on Map</span>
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
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div className="input-group">
            <label className="input-label" htmlFor="wage-amount">
              Wage (₹)
            </label>
            <input
              id="wage-amount"
              type="number"
              min="1"
              className="input"
              value={wageAmount}
              onChange={(e) => setWageAmount(e.target.value)}
              required
            />
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="wage-unit">
              Paid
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
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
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
            Timing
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

        {error && <div className="alert alert-error">{error}</div>}

        <button type="submit" className="btn btn-primary btn-full" disabled={saving}>
          <Save size={18} />
          {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Post Job Now'}
        </button>
      </form>
    </div>
  );
}
