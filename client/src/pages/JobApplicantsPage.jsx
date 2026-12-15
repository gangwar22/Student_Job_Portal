import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Clock, MapPin, Star, UserCheck, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { JobDescription } from '../components/JobDescription';
import { RateUserModal } from '../components/RateUserModal';
import { RatingBadge } from '../components/RatingBadge';
import { WorkerProfilePanel } from '../components/WorkerProfilePanel';
import {
  formatDate,
  formatEmploymentType,
  formatJobDuration,
  formatWageUnit,
} from '../utils/locations';

const APP_STATUS_BADGE = {
  applied: 'badge-primary',
  shortlisted: 'badge-warning',
  hired: 'badge-success',
  completed: 'badge-success',
  rejected: 'badge-danger',
};

export function JobApplicantsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [sortBy, setSortBy] = useState('rating');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [ratingTarget, setRatingTarget] = useState(null);
  const [profileTarget, setProfileTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectionFeedback, setRejectionFeedback] = useState('');

  const loadApplicants = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/applications/job/${id}?sort=${sortBy}`);
      setJob(data.job);
      setApplicants(data.applicants || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id, sortBy]);

  useEffect(() => {
    void loadApplicants();
  }, [loadApplicants]);

  const handleStatusChange = async (applicationId, status, feedback = '') => {
    setBusyId(applicationId);
    setError('');
    setToast('');
    try {
      await apiRequest(`/applications/${applicationId}/status`, {
        method: 'PATCH',
        body: {
          status,
          ...(status === 'rejected' ? { rejectionFeedback: feedback } : {}),
        },
      });
      const statusMsg =
        status === 'hired'
          ? 'Worker hired! Job is now marked In Progress.'
          : status === 'shortlisted'
            ? 'Applicant added to Shortlisted.'
            : 'Applicant updated.';
      setToast(statusMsg);
      await loadApplicants();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const updated = await handleStatusChange(
      rejectTarget.applicationId,
      'rejected',
      rejectionFeedback
    );
    if (updated) {
      setRejectTarget(null);
      setRejectionFeedback('');
    }
  };

  const statusCounts = useMemo(() => {
    const counts = { all: applicants.length, applied: 0, shortlisted: 0, hired: 0, rejected: 0 };
    for (const app of applicants) {
      if (app.status === 'completed') {
        counts.hired += 1;
      } else if (Object.hasOwn(counts, app.status)) {
        counts[app.status] += 1;
      }
    }
    return counts;
  }, [applicants]);

  const filteredApplicants = useMemo(() => {
    if (statusFilter === 'all') return applicants;
    if (statusFilter === 'hired') {
      return applicants.filter((a) => a.status === 'hired' || a.status === 'completed');
    }
    return applicants.filter((a) => a.status === statusFilter);
  }, [applicants, statusFilter]);

  return (
    <div className="page-container-narrow stack-lg" style={{ margin: '0 auto' }}>
      <div className="row-between" style={{ flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate('/recruiter')}>
          <ArrowLeft size={15} /> Back to My Jobs
        </button>

        <div className="segmented">
          <button
            type="button"
            className={`segmented-btn ${sortBy === 'rating' ? 'active' : ''}`}
            onClick={() => setSortBy('rating')}
          >
            Highest Rating
          </button>
          <button
            type="button"
            className={`segmented-btn ${sortBy === 'newest' ? 'active' : ''}`}
            onClick={() => setSortBy('newest')}
          >
            Newest
          </button>
        </div>
      </div>

      {job && (
        <div className="ats-job-banner">
          <div className="stack-xs" style={{ minWidth: 0, flex: '1 1 320px' }}>
            <div className="row-wrap">
              <h1 className="page-title" style={{ fontSize: '1.35rem' }}>{job.typeOfWork}</h1>
              <span className="badge badge-primary">{job.status.replace('_', ' ')}</span>
            </div>
            <div className="recruiter-address-row">
              <MapPin size={14} color="var(--ink-muted)" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{job.address}</span>
            </div>
            <div className="caption" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Clock size={13} />
              <span>{job.timing}</span>
              <span>•</span>
              <span>{formatDate(job.jobDate)}</span>
              <span>•</span>
              <span>{formatEmploymentType(job.employmentType, job.workingHoursPerDay, job.workingDaysPerWeek)}</span>
              <span>•</span>
              <span>{formatJobDuration(job.duration, job.durationMonths, job.durationDays)}</span>
            </div>
          </div>

          <div className="recruiter-wage-box">
            <div className="wage-display">₹{Number(job.wageAmount || 0).toLocaleString('en-IN')}</div>
            <div className="wage-unit">{formatWageUnit(job.wageUnit)}</div>
          </div>
        </div>
      )}

      {job && <JobDescription job={job} />}

      {applicants.length > 0 && (
        <div className="filter-scroll">
          {[
            ['all', `All (${statusCounts.all})`],
            ['applied', `New (${statusCounts.applied})`],
            ['shortlisted', `Shortlisted (${statusCounts.shortlisted})`],
            ['hired', `Hired (${statusCounts.hired})`],
            ['rejected', `Rejected (${statusCounts.rejected})`],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`chip ${statusFilter === key ? 'active' : ''}`}
              onClick={() => setStatusFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {toast && <div className="alert alert-success">{toast}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 36 }}>
          <p className="muted">Loading applicants...</p>
        </div>
      ) : applicants.length === 0 ? (
        <div className="card stack-xs" style={{ textAlign: 'center', padding: 40 }}>
          <h2 className="section-title">No applicants yet</h2>
          <p className="muted">Workers nearby will see your job automatically.</p>
        </div>
      ) : filteredApplicants.length === 0 ? (
        <div className="card stack-sm" style={{ textAlign: 'center', padding: 36, alignItems: 'center' }}>
          <h2 className="section-title">No applicants in this stage</h2>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setStatusFilter('all')}
          >
            Show All Applicants
          </button>
        </div>
      ) : (
        <div className="stack-md">
          {filteredApplicants.map((app) => {
            const worker = app.worker || {};
            const canDecide = job && ['open', 'in_progress'].includes(job.status);
            const initials = (worker.name || 'W')
              .split(' ')
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase())
              .join('');

            return (
              <article key={app._id} className="ats-applicant-card stack-sm">
                <div className="row-between" style={{ flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="user-avatar-sm" style={{ width: 34, height: 34, fontSize: '0.8rem' }}>
                      {initials}
                    </span>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '1.03rem', lineHeight: 1.2 }}>{worker.name}</div>
                      {worker.preferredArea && (
                        <div className="caption">{worker.preferredArea}</div>
                      )}
                    </div>
                  </div>
                  <div className="row-wrap">
                    <RatingBadge
                      averageRating={worker.averageRating}
                      ratingCount={worker.ratingCount}
                    />
                    <span className={`badge ${APP_STATUS_BADGE[app.status] || 'badge-neutral'}`}>
                      {app.status}
                    </span>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setProfileTarget(worker)}
                    >
                      View Profile
                    </button>
                  </div>
                </div>

                {(worker.skills?.length > 0 ||
                  worker.experience ||
                  worker.preferredArea ||
                  worker.availability ||
                  worker.bio ||
                  worker.profileIsSample ||
                  worker.linkedinUrl ||
                  worker.githubUrl ||
                  worker.portfolioUrl) && (
                  <div className="surface-subtle stack-xs">
                    {worker.profileIsSample && (
                      <div className="row-wrap">
                        <span className="badge badge-warning">Sample profile</span>
                        <span className="caption">
                          These details have not been confirmed by the worker.
                        </span>
                      </div>
                    )}
                    {worker.skills?.length > 0 && (
                      <div className="row-wrap">
                        {worker.skills.map((s) => (
                          <span key={s} className="badge badge-primary">
                            {s}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="caption">
                      {[
                        worker.experience ? `Exp: ${worker.experience}` : null,
                        worker.availability || null,
                        worker.preferredArea ? `Area: ${worker.preferredArea}` : null,
                        worker.languages?.length ? `Speaks: ${worker.languages.join(', ')}` : null,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                    {worker.bio && (
                      <p style={{ fontSize: '0.86rem', color: 'var(--ink)' }}>
                        &ldquo;{worker.bio}&rdquo;
                      </p>
                    )}
                    <div className="row-wrap">
                      {worker.linkedinUrl && (
                        <a className="btn btn-outline btn-sm" href={worker.linkedinUrl} target="_blank" rel="noreferrer">
                          LinkedIn
                        </a>
                      )}
                      {worker.githubUrl && (
                        <a className="btn btn-outline btn-sm" href={worker.githubUrl} target="_blank" rel="noreferrer">
                          GitHub
                        </a>
                      )}
                      {worker.portfolioUrl && (
                        <a className="btn btn-outline btn-sm" href={worker.portfolioUrl} target="_blank" rel="noreferrer">
                          Portfolio
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {canDecide && app.status !== 'hired' && app.status !== 'completed' && (
                  <div className="row-wrap" style={{ paddingTop: 4 }}>
                    {app.status !== 'shortlisted' && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busyId === app._id}
                        onClick={() => handleStatusChange(app._id, 'shortlisted')}
                      >
                        <Check size={14} /> Shortlist
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyId === app._id}
                      onClick={() => handleStatusChange(app._id, 'hired')}
                    >
                      <UserCheck size={14} /> Hire
                    </button>
                    {app.status !== 'rejected' && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={busyId === app._id}
                        onClick={() => {
                          setRejectTarget({ applicationId: app._id, workerName: worker.name });
                          setRejectionFeedback('');
                          setError('');
                        }}
                      >
                        <X size={14} /> Reject
                      </button>
                    )}
                  </div>
                )}

                {job?.status === 'completed' && app.status === 'completed' && (
                  <div className="row-between" style={{ paddingTop: 4 }}>
                    <span className="badge badge-success">Job Completed</span>
                    {!app.hasRatedWorker ? (
                      <button
                        type="button"
                        className="btn btn-accent btn-sm"
                        onClick={() =>
                          setRatingTarget({
                            jobId: job._id,
                            name: worker.name,
                          })
                        }
                      >
                        <Star size={14} /> Rate Worker
                      </button>
                    ) : (
                      <span className="badge badge-success">Rated</span>
                    )}
                  </div>
                )}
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
            void loadApplicants();
          }}
        />
      )}
      {profileTarget && (
        <WorkerProfilePanel
          worker={profileTarget}
          onClose={() => setProfileTarget(null)}
        />
      )}
      {rejectTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="reject-title">
          <form className="modal-card stack-md" onSubmit={handleRejectSubmit}>
            <div className="row-between">
              <div>
                <h2 id="reject-title" className="section-title">Reject applicant</h2>
                <p className="caption">{rejectTarget.workerName}</p>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setRejectTarget(null)}
                aria-label="Close rejection form"
                disabled={busyId === rejectTarget.applicationId}
              >
                <X size={18} />
              </button>
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="rejection-feedback">
                Feedback for worker (optional)
              </label>
              <textarea
                id="rejection-feedback"
                className="textarea"
                rows={4}
                maxLength={500}
                placeholder="Share a brief, helpful reason if you’d like."
                value={rejectionFeedback}
                onChange={(e) => setRejectionFeedback(e.target.value)}
              />
              <span className="caption">{rejectionFeedback.length}/500 characters</span>
            </div>

            {toast && <div className="alert alert-success">{toast}</div>}
      {error && <div className="alert alert-error">{error}</div>}

            <div className="row-between">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setRejectTarget(null)}
                disabled={busyId === rejectTarget.applicationId}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-danger"
                disabled={busyId === rejectTarget.applicationId}
              >
                {busyId === rejectTarget.applicationId ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
