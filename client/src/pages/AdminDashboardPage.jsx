import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Download,
  Lock,
  LogOut,
  MapPin,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { API_BASE, apiRequest, getStoredToken } from '../api/client';
import { JobDescription } from '../components/JobDescription';
import { RatingBadge } from '../components/RatingBadge';
import { useAuth } from '../context/AuthContext';
import {
  formatDate,
  formatEmploymentType,
  formatJobDuration,
  formatWage,
} from '../utils/locations';

const STATUS_BADGE = {
  open: 'badge-primary',
  in_progress: 'badge-warning',
  completed: 'badge-success',
  closed: 'badge-neutral',
  applied: 'badge-neutral',
  shortlisted: 'badge-warning',
  hired: 'badge-primary',
  rejected: 'badge-danger',
};

export function AdminDashboardPage() {
  const { user, loginWithToken, logout } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [passkey, setPasskey] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState('jobs'); // jobs | applications | users
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedJobId, setExpandedJobId] = useState(null);
  const [downloadingResumeId, setDownloadingResumeId] = useState(null);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/admin/overview');
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await apiRequest('/admin/login', {
        method: 'POST',
        body: { passkey },
      });
      loginWithToken(res.token, res.user);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleJobStatus = async (jobId, status) => {
    setError('');
    try {
      await apiRequest(`/admin/jobs/${jobId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteJob = async (jobId) => {
    setError('');
    try {
      await apiRequest(`/admin/jobs/${jobId}`, { method: 'DELETE' });
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAppStatus = async (appId, status) => {
    setError('');
    try {
      await apiRequest(`/admin/applications/${appId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleResumeDownload = async (userId) => {
    setDownloadingResumeId(userId);
    setError('');
    try {
      const headers = {};
      const token = getStoredToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      const response = await fetch(`${API_BASE}/admin/users/${userId}/resume`, { headers });
      if (!response.ok) {
        const responseData = await response.json().catch(() => ({}));
        throw new Error(responseData.error || 'Unable to download this resume.');
      }

      const downloadUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = 'worker-resume.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloadingResumeId(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="auth-page admin-shell">
        <div className="auth-card stack-lg">
          <div className="stack-xs">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="brand-mark">
                <Shield size={18} />
              </div>
              <span className="brand-name" style={{ fontSize: '1.2rem' }}>Rozgar Admin</span>
            </div>
            <h1 className="page-title" style={{ marginTop: 6 }}>Admin Console</h1>
            <p className="muted">
              Sign in to monitor recruiters, job locations, student profiles, and applications.
            </p>
          </div>

          <form className="stack-md" onSubmit={handleAdminLogin}>
            <div className="input-group">
              <label className="input-label" htmlFor="admin-passkey">
                Admin Passkey
              </label>
              <input
                id="admin-passkey"
                type="password"
                className="input"
                placeholder="Enter the configured admin passkey"
                value={passkey}
                onChange={(e) => setPasskey(e.target.value)}
                required
              />
            </div>

            {authError && <div className="alert alert-error">{authError}</div>}

            <button type="submit" className="btn btn-primary btn-full" disabled={authLoading}>
              <Lock size={16} />
              {authLoading ? 'Signing in...' : 'Open Admin Console'}
            </button>
          </form>

          <a href="/" className="btn btn-ghost btn-full btn-sm" style={{ textDecoration: 'none' }}>
            Back to Rozgar App
          </a>
        </div>
      </div>
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const stats = data?.stats || {};

  const filteredJobs = (data?.jobs || []).filter((j) => {
    if (statusFilter !== 'all' && j.status !== statusFilter) return false;
    if (!q) return true;
    return (
      j.typeOfWork?.toLowerCase().includes(q) ||
      j.address?.toLowerCase().includes(q) ||
      j.recruiter?.name?.toLowerCase().includes(q) ||
      j.recruiter?.phone?.includes(q)
    );
  });

  const filteredApps = (data?.applications || []).filter((a) => {
    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    if (!q) return true;
    return (
      a.worker?.name?.toLowerCase().includes(q) ||
      a.worker?.phone?.includes(q) ||
      a.job?.typeOfWork?.toLowerCase().includes(q) ||
      a.job?.address?.toLowerCase().includes(q) ||
      a.job?.recruiter?.name?.toLowerCase().includes(q)
    );
  });

  const filteredUsers = (data?.users || []).filter((u) => {
    if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
    if (!q) return true;
    return (
      u.name?.toLowerCase().includes(q) ||
      u.phone?.includes(q) ||
      u.preferredArea?.toLowerCase().includes(q) ||
      (u.skills || []).some((s) => s.toLowerCase().includes(q))
    );
  });

  return (
    <div className="app-shell admin-shell">
      <header className="top-header">
        <div className="top-header-inner">
          <div className="brand">
            <div className="brand-mark">
              <Shield size={18} />
            </div>
            <div>
              <div className="brand-name">Rozgar Admin</div>
              <div className="brand-tag">Platform Control Center</div>
            </div>
          </div>

          <div className="row-wrap">
            <Link to="/recruiter" className="btn btn-outline btn-sm" style={{ textDecoration: 'none' }}>
              <Briefcase size={14} /> Recruiter Dashboard
            </Link>
            <button type="button" className="btn btn-outline btn-sm" onClick={loadOverview}>
              <RefreshCw size={14} /> Refresh
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={logout}>
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="page-container stack-lg">
        {/* KPI Stats */}
        <div className="stats-grid">
          <div className="stat-tile">
            <div className="stat-label">Recruiters</div>
            <div className="stat-value">{stats.totalRecruiters ?? 0}</div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Workers & Students</div>
            <div className="stat-value" style={{ color: 'var(--brand)' }}>{stats.totalWorkers ?? 0}</div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Total Jobs ({stats.openJobs ?? 0} Open)</div>
            <div className="stat-value">{stats.totalJobs ?? 0}</div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Applications</div>
            <div className="stat-value" style={{ color: 'var(--success)' }}>{stats.totalApplications ?? 0}</div>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="card stack-sm" style={{ padding: 16 }}>
          <div className="row-between" style={{ flexWrap: 'wrap', gap: 12 }}>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${tab === 'jobs' ? 'active' : ''}`}
                onClick={() => {
                  setTab('jobs');
                  setStatusFilter('all');
                }}
              >
                <Briefcase size={14} /> Jobs ({data?.jobs?.length || 0})
              </button>
              <button
                type="button"
                className={`segmented-btn ${tab === 'applications' ? 'active' : ''}`}
                onClick={() => {
                  setTab('applications');
                  setStatusFilter('all');
                }}
              >
                <ClipboardList size={14} /> Applications ({data?.applications?.length || 0})
              </button>
              <button
                type="button"
                className={`segmented-btn ${tab === 'users' ? 'active' : ''}`}
                onClick={() => {
                  setTab('users');
                  setStatusFilter('all');
                }}
              >
                <Users size={14} /> Users ({data?.users?.length || 0})
              </button>
            </div>

            <div className="row-wrap" style={{ flex: 1, justifyContent: 'flex-end', minWidth: 260 }}>
              <div style={{ position: 'relative', flex: 1, maxWidth: 340 }}>
                <Search
                  size={15}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--ink-muted)',
                  }}
                />
                <input
                  type="text"
                  className="input"
                  style={{ paddingLeft: 36, minHeight: 40 }}
                  placeholder="Search name, phone, area, or skill..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {tab === 'jobs' && (
                <select
                  className="select"
                  style={{ width: 150, minHeight: 40 }}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">All Statuses</option>
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="closed">Closed</option>
                </select>
              )}

              {tab === 'applications' && (
                <select
                  className="select"
                  style={{ width: 150, minHeight: 40 }}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">All Statuses</option>
                  <option value="applied">Applied</option>
                  <option value="shortlisted">Shortlisted</option>
                  <option value="hired">Hired</option>
                  <option value="completed">Completed</option>
                  <option value="rejected">Rejected</option>
                </select>
              )}

              {tab === 'users' && (
                <select
                  className="select"
                  style={{ width: 170, minHeight: 40 }}
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                >
                  <option value="all">All Roles</option>
                  <option value="worker">Workers / Students</option>
                  <option value="recruiter">Recruiters</option>
                </select>
              )}
            </div>
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {loading && !data ? (
          <div className="card" style={{ textAlign: 'center', padding: 36 }}>
            <p className="muted">Loading platform data...</p>
          </div>
        ) : null}

        {/* TAB 1: JOBS & LOCATIONS */}
        {tab === 'jobs' && (
          <div className="stack-md">
            {filteredJobs.map((job) => {
              const coords = job.location?.coordinates;
              const latLngStr =
                Array.isArray(coords) && coords.length === 2
                  ? `${coords[1].toFixed(4)}, ${coords[0].toFixed(4)}`
                  : 'N/A';
              const isExpanded = expandedJobId === job._id;

              return (
                <div key={job._id} className="card stack-sm">
                  <div className="row-between" style={{ flexWrap: 'wrap' }}>
                    <div className="row-wrap">
                      <h2 style={{ fontSize: '1.08rem', fontWeight: 700 }}>{job.typeOfWork}</h2>
                      <span className={`badge ${STATUS_BADGE[job.status] || 'badge-neutral'}`}>
                        {job.status.replace('_', ' ')}
                      </span>
                      <span className="badge badge-accent tabular">
                        {job.applicantCount} Applicant{job.applicantCount === 1 ? '' : 's'}
                      </span>
                    </div>
                    <span className="wage-display">{formatWage(job.wageAmount, job.wageUnit)}</span>
                  </div>

                  <JobDescription job={job} />

                  <div className="row-wrap" style={{ fontSize: '0.88rem' }}>
                    <strong>Recruiter:</strong> {job.recruiter?.name || 'Unknown'} (+91 {job.recruiter?.phone || '—'})
                    <RatingBadge
                      averageRating={job.recruiter?.averageRating}
                      ratingCount={job.recruiter?.ratingCount}
                    />
                  </div>

                  <div className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
                    <MapPin size={14} color="var(--brand)" />
                    <span>
                      {job.address} <span className="caption tabular">({latLngStr})</span>
                    </span>
                  </div>

                  <div className="caption">
                    {job.timing} • {formatDate(job.jobDate)} •{' '}
                    {formatEmploymentType(job.employmentType, job.workingHoursPerDay, job.workingDaysPerWeek)} •{' '}
                    {formatJobDuration(job.duration, job.durationMonths, job.durationDays)}
                  </div>

                  <div className="divider" />

                  <div className="row-between" style={{ flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setExpandedJobId(isExpanded ? null : job._id)}
                    >
                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      {isExpanded ? 'Hide Applicants' : `View Applicants (${job.applicantCount})`}
                    </button>

                    <div className="row-wrap">
                      <select
                        className="select"
                        style={{ width: 140, minHeight: 36, padding: '4px 10px', fontSize: '0.82rem' }}
                        value={job.status}
                        onChange={(e) => handleJobStatus(job._id, e.target.value)}
                      >
                        <option value="open">open</option>
                        <option value="in_progress">in_progress</option>
                        <option value="completed">completed</option>
                        <option value="closed">closed</option>
                      </select>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDeleteJob(job._id)}
                        aria-label="Delete job"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="surface-subtle stack-xs">
                      <strong style={{ fontSize: '0.84rem' }}>Applicants</strong>
                      {job.applicants?.length === 0 ? (
                        <span className="caption">No applications yet.</span>
                      ) : (
                        job.applicants.map((a) => (
                          <div
                            key={a._id}
                            className="card row-between"
                            style={{ padding: 12, borderRadius: 10 }}
                          >
                            <div>
                              <div className="row-wrap">
                                <strong style={{ fontSize: '0.9rem' }}>{a.worker?.name}</strong>
                                <span className="caption tabular">+91 {a.worker?.phone}</span>
                                <RatingBadge
                                  averageRating={a.worker?.averageRating}
                                  ratingCount={a.worker?.ratingCount}
                                />
                              </div>
                              {a.worker?.skills?.length > 0 && (
                                <div className="caption" style={{ marginTop: 3 }}>
                                  Skills: {a.worker.skills.join(', ')}
                                  {a.worker.experience ? ` • ${a.worker.experience}` : ''}
                                </div>
                              )}
                            </div>
                            <span className={`badge ${STATUS_BADGE[a.status] || 'badge-neutral'}`}>
                              {a.status}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 2: APPLICATIONS TABLE */}
        {tab === 'applications' && (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student / Worker</th>
                  <th>Applied For</th>
                  <th>Recruiter</th>
                  <th>Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredApps.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 28 }} className="muted">
                      No matching applications found.
                    </td>
                  </tr>
                ) : (
                  filteredApps.map((app) => (
                    <tr key={app._id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{app.worker?.name || 'Worker'}</div>
                        <div className="caption tabular">+91 {app.worker?.phone}</div>
                        {app.worker?.skills?.length > 0 && (
                          <div className="caption">{app.worker.skills.join(', ')}</div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{app.job?.typeOfWork || 'Job'}</div>
                        <div className="caption">{app.job?.address}</div>
                      </td>
                      <td>
                        <div>{app.job?.recruiter?.name}</div>
                        <div className="caption tabular">+91 {app.job?.recruiter?.phone}</div>
                      </td>
                      <td className="caption tabular">{formatDate(app.createdAt)}</td>
                      <td>
                        <select
                          className="select"
                          style={{ width: 135, minHeight: 34, padding: '4px 8px', fontSize: '0.82rem' }}
                          value={app.status}
                          onChange={(e) => handleAppStatus(app._id, e.target.value)}
                        >
                          <option value="applied">applied</option>
                          <option value="shortlisted">shortlisted</option>
                          <option value="hired">hired</option>
                          <option value="completed">completed</option>
                          <option value="rejected">rejected</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: USERS & PROFILES */}
        {tab === 'users' && (
          <div className="grid-2">
            {filteredUsers.map((u) => (
              <div key={u._id} className="card stack-sm">
                <div className="row-between">
                  <div className="row-wrap">
                    <strong style={{ fontSize: '1rem' }}>{u.name}</strong>
                    <span className={`badge ${u.role === 'recruiter' ? 'badge-accent' : 'badge-primary'}`}>
                      {u.role === 'worker' ? 'Worker / Student' : 'Recruiter'}
                    </span>
                  </div>
                  <RatingBadge averageRating={u.averageRating} ratingCount={u.ratingCount} />
                </div>

                <div className="caption tabular">+91 {u.phone}</div>

                <div className="row-wrap">
                  {u.role === 'recruiter' ? (
                    <span className="badge badge-neutral">Jobs Posted: {u.jobsPostedCount}</span>
                  ) : (
                    <span className="badge badge-neutral">Applications: {u.applicationsCount}</span>
                  )}
                  {u.experience && <span className="badge badge-neutral">{u.experience}</span>}
                  {u.preferredArea && <span className="badge badge-neutral">{u.preferredArea}</span>}
                  {u.availability && <span className="badge badge-neutral">{u.availability}</span>}
                </div>

                {u.skills?.length > 0 && (
                  <div className="caption">
                    <strong>Skills:</strong> {u.skills.join(', ')}
                  </div>
                )}
                {u.role === 'worker' && (
                  <>
                    {u.profileIsSample && (
                      <span className="badge badge-warning">Sample profile not confirmed</span>
                    )}
                    {u.languages?.length > 0 && (
                      <div className="caption"><strong>Languages:</strong> {u.languages.join(', ')}</div>
                    )}
                    <div className="row-wrap">
                      {[
                        ['LinkedIn', u.linkedinUrl],
                        ['GitHub', u.githubUrl],
                        ['Portfolio', u.portfolioUrl],
                      ]
                        .filter(([, url]) => url)
                        .map(([label, url]) => (
                          <a
                            key={label}
                            className="btn btn-outline btn-sm"
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {label}
                          </a>
                        ))}
                      {u.resumeFile?.originalName && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={downloadingResumeId === u._id}
                          onClick={() => handleResumeDownload(u._id)}
                        >
                          <Download size={14} />
                          {downloadingResumeId === u._id ? 'Downloading...' : 'Download PDF resume'}
                        </button>
                      )}
                    </div>
                  </>
                )}
                {u.bio && <p className="muted" style={{ fontSize: '0.84rem' }}>&ldquo;{u.bio}&rdquo;</p>}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
