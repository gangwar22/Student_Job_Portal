import { useCallback, useEffect, useState } from 'react';
import { Clock, MapPin, Star } from 'lucide-react';
import { apiRequest } from '../api/client';
import { JobDescription } from '../components/JobDescription';
import { RateUserModal } from '../components/RateUserModal';
import { RatingBadge } from '../components/RatingBadge';
import {
  formatDate,
  formatEmploymentType,
  formatJobDuration,
  formatWageUnit,
} from '../utils/locations';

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
    <div className="stack-lg">
      <div className="row-between">
        <div>
          <h1 className="page-title">My Applications</h1>
          <p className="muted">Track your job status and rate recruiters after completing work.</p>
        </div>
        <span className="badge badge-neutral tabular">{applications.length} Total</span>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 36 }}>
          <p className="muted">Loading applications...</p>
        </div>
      ) : applications.length === 0 ? (
        <div className="card stack-xs" style={{ textAlign: 'center', padding: 40 }}>
          <h2 className="section-title">No applications yet</h2>
          <p className="muted">Open Find Work and tap Apply on any job near you.</p>
        </div>
      ) : (
        <div className="grid-2">
          {applications.map((app) => {
            const job = app.job;
            if (!job) return null;
            return (
              <article key={app._id} className="card stack-sm" style={{ justifyContent: 'space-between' }}>
                <div className="stack-sm">
                  <div className="row-between" style={{ alignItems: 'flex-start' }}>
                    <div className="row-wrap">
                      <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>{job.typeOfWork}</h2>
                      {job.jobSector === 'it' && (
                        <span className="badge badge-accent">IT &amp; Technology</span>
                      )}
                      <span className={`badge ${STATUS_CLASS[app.status] || 'badge-neutral'}`}>
                        {app.status}
                      </span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="wage-display">₹{job.wageAmount}</div>
                      <div className="wage-unit">
                        {formatWageUnit(job.wageUnit)}
                      </div>
                    </div>
                  </div>

                  <JobDescription job={job} />

                  {app.status === 'rejected' && (
                    <div
                      className="surface-subtle stack-xs"
                      role="status"
                      style={{
                        borderLeft: '4px solid var(--danger)',
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-sm)',
                      }}
                    >
                      <strong>Application rejected</strong>
                      {app.rejectionFeedback ? (
                        <p className="muted">
                          Recruiter feedback: {app.rejectionFeedback}
                        </p>
                      ) : (
                        <p className="muted">The recruiter did not leave feedback.</p>
                      )}
                    </div>
                  )}

                  <div className="stack-xs" style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <MapPin size={14} color="var(--ink-muted)" /> {job.address}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Clock size={14} color="var(--ink-muted)" /> {job.timing} • {formatDate(job.jobDate)} • {formatEmploymentType(job.employmentType, job.workingHoursPerDay, job.workingDaysPerWeek)} • {formatJobDuration(job.duration, job.durationMonths, job.durationDays)}
                    </div>
                  </div>
                </div>

                <div className="stack-sm">
                  <div className="divider" />
                  <div className="row-between">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 600, fontSize: '0.86rem' }}>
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
                        <Star size={14} /> Rate Recruiter
                      </button>
                    )}

                    {app.status === 'completed' && app.hasRatedRecruiter && (
                      <span className="badge badge-success">Rated</span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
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
