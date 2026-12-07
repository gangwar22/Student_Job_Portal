import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Star, UserCheck, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { RateUserModal } from '../components/RateUserModal';
import { RatingBadge } from '../components/RatingBadge';

export function JobApplicantsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [sortBy, setSortBy] = useState('rating');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [ratingTarget, setRatingTarget] = useState(null);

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

  const handleStatusChange = async (applicationId, status) => {
    setBusyId(applicationId);
    setError('');
    try {
      await apiRequest(`/applications/${applicationId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      await loadApplicants();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="page-container-narrow stack-lg" style={{ margin: '0 auto' }}>
      <div className="row-between" style={{ flexWrap: 'wrap' }}>
        <div className="row-wrap">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate('/recruiter')}>
            <ArrowLeft size={15} /> My Jobs
          </button>
          <div>
            <h1 className="page-title">{job ? `${job.typeOfWork} — Applicants` : 'Applicants'}</h1>
            {job && <p className="caption">{job.address}</p>}
          </div>
        </div>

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
      ) : (
        <div className="stack-md">
          {applicants.map((app) => {
            const worker = app.worker || {};
            const canDecide = job && ['open', 'in_progress'].includes(job.status);

            return (
              <article key={app._id} className="card stack-sm">
                <div className="row-between" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{worker.name}</div>
                    <div className="caption tabular">+91 {worker.phone}</div>
                  </div>
                  <div className="row-wrap">
                    <RatingBadge
                      averageRating={worker.averageRating}
                      ratingCount={worker.ratingCount}
                    />
                    <span className="badge badge-neutral">{app.status}</span>
                  </div>
                </div>

                {(worker.skills?.length > 0 ||
                  worker.experience ||
                  worker.preferredArea ||
                  worker.availability ||
                  worker.bio) && (
                  <div className="surface-subtle stack-xs">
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
                        onClick={() => handleStatusChange(app._id, 'rejected')}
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
    </div>
  );
}
