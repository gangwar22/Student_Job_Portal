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
    <div className="stack-md">
      <div className="row-between">
        <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate('/recruiter')}>
          <ArrowLeft size={16} /> My Jobs
        </button>
        <div className="row-wrap">
          <button
            type="button"
            className={`chip ${sortBy === 'rating' ? 'active' : ''}`}
            style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.8rem' }}
            onClick={() => setSortBy('rating')}
          >
            Highest Rating
          </button>
          <button
            type="button"
            className={`chip ${sortBy === 'newest' ? 'active' : ''}`}
            style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.8rem' }}
            onClick={() => setSortBy('newest')}
          >
            Newest
          </button>
        </div>
      </div>

      {job && (
        <div className="card stack-sm">
          <div className="row-between">
            <h2 style={{ fontSize: '1.15rem', fontWeight: 800 }}>{job.typeOfWork} — Applicants</h2>
            <span className="badge badge-primary">{job.status.replace('_', ' ')}</span>
          </div>
          <div className="muted">{job.address}</div>
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 24 }}>
          <p className="muted">Loading applicants...</p>
        </div>
      ) : applicants.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 28 }}>
          <h3>No applicants yet</h3>
          <p className="muted">Workers nearby will see your job automatically.</p>
        </div>
      ) : (
        applicants.map((app) => {
          const worker = app.worker || {};
          const canDecide = job && ['open', 'in_progress'].includes(job.status);

          return (
            <div key={app._id} className="card stack-sm">
              <div className="row-between">
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{worker.name}</div>
                  <div className="muted">+91 {worker.phone}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <RatingBadge
                    averageRating={worker.averageRating}
                    ratingCount={worker.ratingCount}
                  />
                  <span className="badge badge-neutral">{app.status}</span>
                </div>
              </div>

              {canDecide && app.status !== 'hired' && app.status !== 'completed' && (
                <div className="row-wrap" style={{ marginTop: 4 }}>
                  {app.status !== 'shortlisted' && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busyId === app._id}
                      onClick={() => handleStatusChange(app._id, 'shortlisted')}
                    >
                      <Check size={15} /> Shortlist
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busyId === app._id}
                    onClick={() => handleStatusChange(app._id, 'hired')}
                  >
                    <UserCheck size={15} /> Hire
                  </button>
                  {app.status !== 'rejected' && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busyId === app._id}
                      onClick={() => handleStatusChange(app._id, 'rejected')}
                    >
                      <X size={15} /> Reject
                    </button>
                  )}
                </div>
              )}

              {job?.status === 'completed' && app.status === 'completed' && (
                <div className="row-between" style={{ marginTop: 4 }}>
                  <span className="badge badge-success">Completed Job</span>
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
                      <Star size={15} /> Rate Worker
                    </button>
                  ) : (
                    <span className="badge badge-success">Rated</span>
                  )}
                </div>
              )}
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
            void loadApplicants();
          }}
        />
      )}
    </div>
  );
}
