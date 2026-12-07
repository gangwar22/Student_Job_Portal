import { useCallback, useEffect, useState } from 'react';
import { Clock, MapPin, Star } from 'lucide-react';
import { apiRequest } from '../api/client';
import { RateUserModal } from '../components/RateUserModal';
import { RatingBadge } from '../components/RatingBadge';
import { formatDate, formatWage } from '../utils/locations';

const STATUS_CLASS = {
  applied: 'badge-neutral',
  shortlisted: 'badge-warning',
  hired: 'badge-primary',
  completed: 'badge-success',
  rejected: 'badge-danger',
};

export function ApplicationsPage() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ratingTarget, setRatingTarget] = useState(null);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/applications/my');
      setApplications(data.applications || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  return (
    <div className="stack-md">
      <div className="row-between">
        <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>My Applications</h2>
        <span className="badge badge-neutral">{applications.length} total</span>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 24 }}>
          <p className="muted">Loading your applications...</p>
        </div>
      ) : applications.length === 0 ? (
        <div className="card stack-sm" style={{ textAlign: 'center', padding: 28 }}>
          <h3>No applications yet</h3>
          <p className="muted">Tap &quot;Apply in 1 Tap&quot; on any nearby job to get started.</p>
        </div>
      ) : (
        applications.map((app) => {
          const job = app.job;
          if (!job) return null;
          return (
            <div key={app._id} className="card stack-sm">
              <div className="row-between">
                <h3 style={{ fontSize: '1.08rem', fontWeight: 800 }}>{job.typeOfWork}</h3>
                <span className={`badge ${STATUS_CLASS[app.status] || 'badge-neutral'}`}>
                  {app.status}
                </span>
              </div>

              <div style={{ fontWeight: 800, color: 'var(--primary)' }}>
                {formatWage(job.wageAmount, job.wageUnit)}
              </div>

              <div className="stack-sm" style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MapPin size={14} /> {job.address}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={14} /> {job.timing} • {formatDate(job.jobDate)} • {job.duration}
                </div>
              </div>

              <div className="divider" />

              <div className="row-between">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                    {job.recruiter?.name || 'Recruiter'}
                  </span>
                  <RatingBadge
                    averageRating={job.recruiter?.averageRating}
                    ratingCount={job.recruiter?.ratingCount}
                  />
                </div>

                {app.status === 'completed' && !app.hasRatedRecruiter && (
                  <button
                    type="button"
                    className="btn btn-accent btn-sm"
                    onClick={() =>
                      setRatingTarget({
                        jobId: job._id,
                        name: job.recruiter?.name || 'Recruiter',
                      })
                    }
                  >
                    <Star size={15} /> Rate Recruiter
                  </button>
                )}

                {app.status === 'completed' && app.hasRatedRecruiter && (
                  <span className="badge badge-success">Rated</span>
                )}
              </div>
            </div>
          );
        })
      )}

      {ratingTarget && (
        <RateUserModal
          jobId={ratingTarget.jobId}
          targetName={ratingTarget.name}
          onClose={() => setRatingTarget(null)}
          onRated={() => {
            setRatingTarget(null);
            void loadApplications();
          }}
        />
      )}
    </div>
  );
}
