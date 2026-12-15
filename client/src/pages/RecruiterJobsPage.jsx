import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  CheckCircle,
  Clock,
  Edit3,
  MapPin,
  PlusCircle,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { JobDescription } from '../components/JobDescription';
import {
  formatDate,
  formatEmploymentType,
  formatJobDuration,
  formatWageUnit,
} from '../utils/locations';

const JOB_STATUS_BADGE = {
  open: 'badge-primary',
  in_progress: 'badge-warning',
  completed: 'badge-success',
  closed: 'badge-neutral',
};

const STATUS_LABELS = {
  all: 'All',
  open: 'Open',
  in_progress: 'In Progress',
  completed: 'Completed',
  closed: 'Closed',
};

export function RecruiterJobsPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest');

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
    setToast('');
    try {
      const nextStatus = job.status === 'closed' ? 'open' : 'closed';
      await apiRequest(`/jobs/${job._id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setToast(
        nextStatus === 'closed'
          ? `"${job.typeOfWork}" closed and hidden from new applicants.`
          : `"${job.typeOfWork}" reopened for local workers.`
      );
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
    setToast('');
    try {
      await apiRequest(`/jobs/${jobId}/complete`, { method: 'PATCH' });
      setToast('Job marked completed. You can now rate the hired worker under Applicants.');
      await loadMyJobs();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const stats = useMemo(() => {
    const counts = { open: 0, in_progress: 0, completed: 0, closed: 0 };
    let totalApplicants = 0;
    let totalShortlisted = 0;
    for (const j of jobs) {
      if (Object.hasOwn(counts, j.status)) counts[j.status] += 1;
      totalApplicants += j.applicantCount || 0;
      totalShortlisted += j.shortlistedCount || 0;
    }
    return { ...counts, total: jobs.length, totalApplicants, totalShortlisted };
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = jobs.filter((j) => {
      if (statusFilter !== 'all' && j.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        j.typeOfWork,
        j.itRole,
        j.address,
        j.description,
        ...(j.technologySkills || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    if (sortBy === 'applicants') {
      return [...list].sort((a, b) => (b.applicantCount || 0) - (a.applicantCount || 0));
    }
    if (sortBy === 'wage') {
      return [...list].sort((a, b) => (b.wageAmount || 0) - (a.wageAmount || 0));
    }
    return list;
  }, [jobs, searchQuery, sortBy, statusFilter]);

  const toggleKpiFilter = (target) => {
    setStatusFilter((prev) => (prev === target ? 'all' : target));
  };

  return (
    <div className="stack-lg">
      <div className="page-hero page-hero-recruiter">
        <div className="page-hero-copy">
          <span className="page-eyebrow">Recruiter workspace</span>
          <h1 className="page-title">Hiring &amp; Job Postings</h1>
          <p className="muted">
            Post daily or monthly roles, review top-rated applicants, and track active hires.
          </p>
        </div>
        <div className="row-wrap page-hero-action">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadMyJobs}
            disabled={loading}
            aria-label="Refresh job postings"
          >
            <RefreshCw size={15} /> Refresh
          </button>
          <Link to="/recruiter/post" className="btn btn-primary" style={{ textDecoration: 'none' }}>
            <PlusCircle size={17} /> Post a Job
          </Link>
        </div>
      </div>

      {/* Executive KPI Strip */}
      <div className="stats-grid">
        <button
          type="button"
          className={`recruiter-kpi-tile ${statusFilter === 'open' ? 'active' : ''}`}
          onClick={() => toggleKpiFilter('open')}
        >
          <div className="recruiter-kpi-top">
            <span className="stat-label">Open Roles</span>
            <span className="recruiter-kpi-icon brand">
              <Briefcase size={16} />
            </span>
          </div>
          <div>
            <div className="stat-value" style={{ color: 'var(--brand)' }}>{stats.open}</div>
            <div className="recruiter-kpi-sub">
              {stats.total} total posted
            </div>
          </div>
        </button>

        <button
          type="button"
          className={`recruiter-kpi-tile ${statusFilter === 'in_progress' ? 'active' : ''}`}
          onClick={() => toggleKpiFilter('in_progress')}
        >
          <div className="recruiter-kpi-top">
            <span className="stat-label">In Progress</span>
            <span className="recruiter-kpi-icon warning">
              <Clock size={16} />
            </span>
          </div>
          <div>
            <div className="stat-value" style={{ color: 'var(--warning)' }}>{stats.in_progress}</div>
            <div className="recruiter-kpi-sub">Active hired work</div>
          </div>
        </button>

        <button
          type="button"
          className={`recruiter-kpi-tile ${sortBy === 'applicants' && statusFilter === 'all' ? 'active' : ''}`}
          onClick={() => {
            setStatusFilter('all');
            setSortBy((prev) => (prev === 'applicants' ? 'newest' : 'applicants'));
          }}
        >
          <div className="recruiter-kpi-top">
            <span className="stat-label">Applicants</span>
            <span className="recruiter-kpi-icon">
              <Users size={16} />
            </span>
          </div>
          <div>
            <div className="stat-value">{stats.totalApplicants}</div>
            <div className="recruiter-kpi-sub">
              {stats.totalShortlisted} shortlisted
            </div>
          </div>
        </button>

        <button
          type="button"
          className={`recruiter-kpi-tile ${statusFilter === 'completed' ? 'active' : ''}`}
          onClick={() => toggleKpiFilter('completed')}
        >
          <div className="recruiter-kpi-top">
            <span className="stat-label">Completed</span>
            <span className="recruiter-kpi-icon success">
              <CheckCircle size={16} />
            </span>
          </div>
          <div>
            <div className="stat-value" style={{ color: 'var(--success)' }}>{stats.completed}</div>
            <div className="recruiter-kpi-sub">
              {stats.closed} closed
            </div>
          </div>
        </button>
      </div>

      {/* Filter & Search Command Bar */}
      {jobs.length > 0 && (
        <div className="recruiter-toolbar">
          <div className="segmented" role="tablist" aria-label="Filter postings by status" style={{ overflowX: 'auto', maxWidth: '100%' }}>
            {['all', 'open', 'in_progress', 'completed', 'closed'].map((status) => {
              const count = status === 'all' ? stats.total : stats[status];
              return (
                <button
                  key={status}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === status}
                  className={`segmented-btn ${statusFilter === status ? 'active' : ''}`}
                  onClick={() => setStatusFilter(status)}
                >
                  {STATUS_LABELS[status]} ({count})
                </button>
              );
            })}
          </div>

          <div className="recruiter-toolbar-controls">
            <div className="recruiter-search-wrap">
              <Search size={15} className="recruiter-search-icon" />
              <input
                type="search"
                className="input recruiter-search-input"
                placeholder="Search role, skill, or address..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search posted jobs"
              />
            </div>

            <select
              className="select recruiter-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort posted jobs"
            >
              <option value="newest">Newest first</option>
              <option value="applicants">Most applicants</option>
              <option value="wage">Highest pay</option>
            </select>
          </div>
        </div>
      )}

      {toast && <div className="alert alert-success">{toast}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 44 }}>
          <p className="muted">Loading your job postings...</p>
        </div>
      ) : jobs.length === 0 ? (
        <div className="card stack-md" style={{ textAlign: 'center', padding: 48, alignItems: 'center' }}>
          <div className="work-icon-box" style={{ width: 52, height: 52, borderRadius: 14 }}>
            <Sparkles size={22} />
          </div>
          <div className="stack-xs" style={{ maxWidth: 420 }}>
            <h2 className="section-title" style={{ fontSize: '1.2rem' }}>No jobs posted yet</h2>
            <p className="muted">
              Create your first posting with pay basis, working hours, and exact address so nearby workers can apply right away.
            </p>
          </div>
          <Link to="/recruiter/post" className="btn btn-primary" style={{ textDecoration: 'none' }}>
            <PlusCircle size={17} /> Post Your First Job
          </Link>
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="card stack-sm" style={{ textAlign: 'center', padding: 40, alignItems: 'center' }}>
          <h2 className="section-title">No matching job postings</h2>
          <p className="muted">Try clearing your search or switching status filters.</p>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setStatusFilter('all');
              setSearchQuery('');
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid-2">
          {filteredJobs.map((job) => (
            <article
              key={job._id}
              className={`recruiter-job-card recruiter-job-card--${job.status}`}
            >
              <div className="stack-sm">
                <div className="recruiter-card-head">
                  <div className="recruiter-card-title-group">
                    <div className="work-icon-box">
                      <Briefcase size={18} />
                    </div>
                    <div className="stack-xs" style={{ minWidth: 0 }}>
                      <h2 className="recruiter-card-title">{job.typeOfWork}</h2>
                      <div className="row-wrap">
                        <span className={`badge ${JOB_STATUS_BADGE[job.status] || 'badge-neutral'}`}>
                          {(job.status === 'open' || job.status === 'in_progress') && (
                            <span className="status-pulse" aria-hidden="true" />
                          )}
                          {job.status.replace('_', ' ')}
                        </span>
                        {job.jobSector === 'it' && (
                          <span className="badge badge-accent">IT &amp; Tech</span>
                        )}
                        {job.hasHired && job.status !== 'completed' && (
                          <span className="badge badge-success">Worker Hired</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="recruiter-wage-box">
                    <div className="wage-display">₹{Number(job.wageAmount || 0).toLocaleString('en-IN')}</div>
                    <div className="wage-unit">{formatWageUnit(job.wageUnit)}</div>
                  </div>
                </div>

                <div className="recruiter-address-row">
                  <MapPin size={14} color="var(--ink-muted)" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    {job.address}
                    {job.recruiter?.name ? ` • Posted by ${job.recruiter.name}` : ''}
                  </span>
                </div>

                <div className="recruiter-meta-grid">
                  <div className="recruiter-meta-cell">
                    <span className="recruiter-meta-label">Schedule</span>
                    <span className="recruiter-meta-value" title={formatEmploymentType(job.employmentType, job.workingHoursPerDay, job.workingDaysPerWeek)}>
                      {formatEmploymentType(job.employmentType, job.workingHoursPerDay, job.workingDaysPerWeek)}
                    </span>
                  </div>
                  <div className="recruiter-meta-cell">
                    <span className="recruiter-meta-label">Duration</span>
                    <span className="recruiter-meta-value">
                      {formatJobDuration(job.duration, job.durationMonths, job.durationDays) || 'Flexible'}
                    </span>
                  </div>
                  <div className="recruiter-meta-cell">
                    <span className="recruiter-meta-label">Timing</span>
                    <span className="recruiter-meta-value" title={job.timing}>{job.timing}</span>
                  </div>
                  <div className="recruiter-meta-cell">
                    <span className="recruiter-meta-label">Starts</span>
                    <span className="recruiter-meta-value tabular">{formatDate(job.jobDate)}</span>
                  </div>
                </div>

                <JobDescription job={job} />

                <div className="recruiter-pipeline-strip">
                  <span>
                    {job.applicantCount > 0
                      ? `${job.applicantCount} total applicant${job.applicantCount === 1 ? '' : 's'}`
                      : 'Waiting for nearby workers to apply'}
                  </span>
                  {job.shortlistedCount > 0 && (
                    <span className="badge badge-warning">{job.shortlistedCount} shortlisted</span>
                  )}
                </div>
              </div>

              <div className="recruiter-card-footer">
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

                  {job.status !== 'completed' && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busyId === job._id}
                      onClick={() => handleToggleClose(job)}
                    >
                      <XCircle size={14} /> {job.status === 'closed' ? 'Reopen' : 'Close'}
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
