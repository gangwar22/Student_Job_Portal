import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, Clock, Edit3, MapPin, PlusCircle, Users, XCircle } from 'lucide-react';
import { apiRequest } from '../api/client';
import { formatDate } from '../utils/locations';

const JOB_STATUS_BADGE = {
  open: 'badge-primary',
  in_progress: 'badge-warning',
  completed: 'badge-success',
  closed: 'badge-neutral',
};

export function RecruiterJobsPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadMyJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/jobs/my');
      setJobs(data.jobs || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMyJobs();
  }, [loadMyJobs]);

  const handleToggleClose = async (job) => {
    setBusyId(job._id);
    setError('');
    try {
      const nextStatus = job.status === 'closed' ? 'open' : 'closed';
      await apiRequest(`/jobs/${job._id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      await loadMyJobs();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkCompleted = async (jobId) => {
    setBusyId(jobId);
    setError('');
    try {
      await apiRequest(`/jobs/${jobId}/complete`, { method: 'PATCH' });
      await loadMyJobs();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const openCount = jobs.filter((j) => j.status === 'open').length;
  const activeCount = jobs.filter((j) => j.status === 'in_progress').length;
  const completedCount = jobs.filter((j) => j.status === 'completed').length;

  return (
    <div className="stack-lg">
      <div className="row-between" style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 className="page-title">My Job Postings</h1>
          <p className="muted">Manage active jobs, review applicants by rating, and mark completed.</p>
        </div>
        <Link to="/recruiter/post" className="btn btn-primary" style={{ textDecoration: 'none' }}>
          <PlusCircle size={17} /> Post a Job
        </Link>
      </div>

      {/* Stats Grid */}
      <div className="stats-grid">
        <div className="stat-tile">
          <div className="stat-label">Total Jobs</div>
          <div className="stat-value">{jobs.length}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">Open</div>
          <div className="stat-value" style={{ color: 'var(--brand)' }}>{openCount}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">In Progress</div>
          <div className="stat-value" style={{ color: 'var(--warning)' }}>{activeCount}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">Completed</div>
          <div className="stat-value" style={{ color: 'var(--success)' }}>{completedCount}</div>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 36 }}>
          <p className="muted">Loading your job postings...</p>
        </div>
      ) : jobs.length === 0 ? (
        <div className="card stack-md" style={{ textAlign: 'center', padding: 40, alignItems: 'center' }}>
          <h2 className="section-title">No jobs posted yet</h2>
          <p className="muted">Describe the work, pay, and location to reach nearby workers.</p>
          <Link to="/recruiter/post" className="btn btn-primary" style={{ textDecoration: 'none' }}>
            <PlusCircle size={17} /> Post Your First Job
          </Link>
        </div>
      ) : (
        <div className="grid-2">
          {jobs.map((job) => (
            <article key={job._id} className="card card-interactive stack-sm" style={{ justifyContent: 'space-between' }}>
              <div className="stack-sm">
                <div className="row-between" style={{ alignItems: 'flex-start' }}>
                  <div className="stack-xs">
                    <div className="row-wrap">
                      <h2 style={{ fontSize: '1.08rem', fontWeight: 700 }}>{job.typeOfWork}</h2>
                      <span className={`badge ${JOB_STATUS_BADGE[job.status] || 'badge-neutral'}`}>
                        {job.status.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="wage-display">₹{job.wageAmount}</div>
                    <div className="wage-unit">
                      {job.wageUnit === 'per_hour'
                        ? 'per hour'
                        : job.wageUnit === 'per_job'
                        ? 'per job'
                        : 'per day'}
                    </div>
                  </div>
                </div>

                <div className="stack-xs" style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <MapPin size={14} color="var(--ink-muted)" /> {job.address}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Clock size={14} color="var(--ink-muted)" /> {job.timing} • {formatDate(job.jobDate)} • {job.duration}
                  </div>
                </div>
              </div>

              <div className="stack-sm">
                <div className="divider" />
                <div className="row-between" style={{ flexWrap: 'wrap' }}>
                  <Link
                    to={`/recruiter/jobs/${job._id}/applicants`}
                    className="btn btn-primary btn-sm"
                    style={{ textDecoration: 'none' }}
                  >
                    <Users size={15} /> Applicants ({job.applicantCount || 0})
                  </Link>

                  <div className="row-wrap">
                    {job.status === 'in_progress' && (
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        disabled={busyId === job._id}
                        onClick={() => handleMarkCompleted(job._id)}
                      >
                        <CheckCircle size={14} /> Complete
                      </button>
                    )}

                    {job.status !== 'completed' && (
                      <Link
                        to={`/recruiter/edit/${job._id}`}
                        className="btn btn-outline btn-sm"
                        style={{ textDecoration: 'none' }}
                      >
                        <Edit3 size={14} /> Edit
                      </Link>
                    )}

                    {(job.status === 'open' || job.status === 'closed') && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busyId === job._id}
                        onClick={() => handleToggleClose(job)}
                      >
                        <XCircle size={14} /> {job.status === 'closed' ? 'Reopen' : 'Close'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
