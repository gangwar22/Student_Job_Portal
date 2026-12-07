import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, Edit3, MapPin, PlusCircle, Users, XCircle } from 'lucide-react';
import { apiRequest } from '../api/client';
import { formatDate, formatWage } from '../utils/locations';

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
    <div className="stack-md">
      <div className="hero-card row-between">
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Recruiter Dashboard</h2>
          <p className="muted">Post local work, shortlist by rating, and hire fast.</p>
        </div>
        <Link
          to="/recruiter/post"
          className="btn btn-sm"
          style={{
            textDecoration: 'none',
            background: '#ffffff',
            color: 'var(--primary-dark)',
          }}
        >
          <PlusCircle size={16} /> Post Job
        </Link>
      </div>

      {/* Stats Grid */}
      <div className="stats-grid">
        <div className="stat-tile">
          <div className="stat-value">{jobs.length}</div>
          <div className="stat-label">Total Jobs</div>
        </div>
        <div className="stat-tile">
          <div className="stat-value" style={{ color: 'var(--primary)' }}>{openCount}</div>
          <div className="stat-label">Open</div>
        </div>
        <div className="stat-tile">
          <div className="stat-value" style={{ color: 'var(--warning)' }}>{activeCount}</div>
          <div className="stat-label">In Progress</div>
        </div>
        <div className="stat-tile">
          <div className="stat-value" style={{ color: 'var(--success)' }}>{completedCount}</div>
          <div className="stat-label">Completed</div>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 24 }}>
          <p className="muted">Loading your jobs...</p>
        </div>
      ) : jobs.length === 0 ? (
        <div className="card stack-md" style={{ textAlign: 'center', padding: 28 }}>
          <h3>No jobs posted yet</h3>
          <p className="muted">Post what work you need, where, and how much it pays.</p>
          <Link to="/recruiter/post" className="btn btn-primary" style={{ textDecoration: 'none' }}>
            <PlusCircle size={18} /> Post Your First Job
          </Link>
        </div>
      ) : (
        jobs.map((job) => (
          <div key={job._id} className="card job-card stack-sm">
            <div className="row-between">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h3 style={{ fontSize: '1.12rem', fontWeight: 800 }}>{job.typeOfWork}</h3>
                <span className={`badge ${JOB_STATUS_BADGE[job.status] || 'badge-neutral'}`}>
                  {job.status.replace('_', ' ')}
                </span>
              </div>
              <div className="wage-pill" style={{ fontSize: '0.92rem', padding: '4px 10px' }}>
                {formatWage(job.wageAmount, job.wageUnit)}
              </div>
            </div>

            <div className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <MapPin size={14} color="var(--primary)" /> {job.address}
            </div>
            <div className="muted">
              {job.timing} • {formatDate(job.jobDate)} • {job.duration}
            </div>

            <div className="divider" />

            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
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
                    <CheckCircle size={15} /> Mark Completed
                  </button>
                )}

                {job.status !== 'completed' && (
                  <Link
                    to={`/recruiter/edit/${job._id}`}
                    className="btn btn-outline btn-sm"
                    style={{ textDecoration: 'none' }}
                  >
                    <Edit3 size={15} /> Edit
                  </Link>
                )}

                {(job.status === 'open' || job.status === 'closed') && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={busyId === job._id}
                    onClick={() => handleToggleClose(job)}
                  >
                    <XCircle size={15} /> {job.status === 'closed' ? 'Reopen' : 'Close'}
                  </button>
                )}
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
