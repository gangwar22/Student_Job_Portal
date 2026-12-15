import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, CheckCircle2, Edit3, LogOut, Phone, Save, Shield, Star, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { RatingBadge } from '../components/RatingBadge';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/locations';
import { SKILL_OPTIONS } from '../utils/skills';

const EXPERIENCE_OPTIONS = [
  'Fresher',
  'Less than 1 year',
  '1-2 years',
  '3-5 years',
  '5+ years',
];

const AVAILABILITY_OPTIONS = [
  'Full-time',
  'Part-time',
  'Morning Shift',
  'Evening Shift',
  'Night Shift',
  'Weekends Only',
];

const LANGUAGE_OPTIONS = ['Hindi', 'English', 'Kannada', 'Tamil', 'Telugu', 'Bengali', 'Marathi', 'Punjabi'];

export function ProfilePage() {
  const { user, logout, refreshUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [ratings, setRatings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveMsg, setSaveMsg] = useState('');

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [skills, setSkills] = useState([]);
  const [customSkill, setCustomSkill] = useState('');
  const [experience, setExperience] = useState('');
  const [preferredArea, setPreferredArea] = useState('');
  const [availability, setAvailability] = useState('');
  const [languages, setLanguages] = useState([]);
  const [bio, setBio] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [profileConfirmed, setProfileConfirmed] = useState(false);
  const [selectedResumeFile, setSelectedResumeFile] = useState(null);
  const resumeFileInput = useRef(null);
  const [resumeBusy, setResumeBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user?.id || editing) return;
    setName(user.name || '');
    setSkills(user.skills || []);
    setExperience(user.experience || '');
    setPreferredArea(user.preferredArea || '');
    setAvailability(user.availability || '');
    setLanguages(user.languages || []);
    setBio(user.bio || '');
    setLinkedinUrl(user.linkedinUrl || '');
    setGithubUrl(user.githubUrl || '');
    setPortfolioUrl(user.portfolioUrl || '');
    setProfileConfirmed(false);
  }, [user, editing]);

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);
    Promise.all([apiRequest(`/ratings/user/${user.id}`), refreshUser()])
      .then(([data]) => {
        setProfile(data.profile);
        setRatings(data.ratings || []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [user?.id, refreshUser]);

  if (!user) return null;

  const toggleItem = (list, setList, value) => {
    setList(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  };

  const handleAddCustomSkill = () => {
    const clean = customSkill.trim();
    if (!clean) return;
    if (!skills.includes(clean)) {
      setSkills([...skills, clean]);
    }
    setCustomSkill('');
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSaveMsg('');
    try {
      const body = { name, skills, experience, preferredArea, availability, languages, bio };
      if (user.role === 'worker') {
        Object.assign(body, {
          linkedinUrl,
          githubUrl,
          portfolioUrl,
          confirmRealProfile: profileConfirmed,
        });
      }
      await apiRequest('/auth/profile', {
        method: 'PUT',
        body,
      });
      if (selectedResumeFile && user.role === 'worker') {
        const formData = new FormData();
        formData.append('resume', selectedResumeFile);
        await apiRequest('/auth/profile/resume', { method: 'PUT', body: formData });
        setSelectedResumeFile(null);
        if (resumeFileInput.current) resumeFileInput.current.value = '';
      }
      await refreshUser();
      setEditing(false);
      setSaveMsg('Profile updated successfully.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleResumeFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setError('Resume must be a PDF file.');
      e.target.value = '';
      setSelectedResumeFile(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Resume PDF must be 5 MB or smaller.');
      e.target.value = '';
      setSelectedResumeFile(null);
      return;
    }
    setError('');
    setSelectedResumeFile(file);
  };

  const handleRemoveResume = async () => {
    setResumeBusy(true);
    setError('');
    setSaveMsg('');
    try {
      await apiRequest('/auth/profile/resume', { method: 'DELETE' });
      setSelectedResumeFile(null);
      if (resumeFileInput.current) resumeFileInput.current.value = '';
      await refreshUser();
      setSaveMsg('Uploaded resume removed.');
    } catch (err) {
      setError(err.message);
    } finally {
      setResumeBusy(false);
    }
  };

  const handleToggleEditing = () => {
    if (editing) {
      setSelectedResumeFile(null);
      if (resumeFileInput.current) resumeFileInput.current.value = '';
      setError('');
    }
    setEditing((current) => !current);
  };

  const initials = (user.name || 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const isWorker = user.role === 'worker';
  const isAdmin = user.role === 'admin';
  const avg = profile?.averageRating ?? user.averageRating;
  const count = profile?.ratingCount ?? user.ratingCount;
  const completion = user.profileCompletion ?? 20;

  return (
    <div className="stack-lg">
      <div className="row-between">
        <div>
          <h1 className="page-title">
            {isWorker ? 'Profile & Trust Ratings' : 'Account & Trust Ratings'}
          </h1>
          <p className="muted">
            {isWorker
              ? 'Keep your skills and availability updated so recruiters hire faster.'
              : isAdmin
                ? 'Administrator account with access to Admin Console, Recruiter Dashboard, and worker profile reviews.'
                : 'View your recruiter account details, trust ratings from workers, or sign out.'}
          </p>
        </div>
      </div>

      {saveMsg && (
        <div className="alert alert-success">
          <CheckCircle2 size={17} /> {saveMsg}
        </div>
      )}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-profile">
        {/* Left Sidebar: Identity & Trust Score */}
        <aside className="card stack-md">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                background: 'var(--brand)',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                fontSize: '1.2rem',
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              {initials}
            </div>
            <div>
              <h2 className="section-title">{user.name}</h2>
              <div className="row-wrap" style={{ marginTop: 4 }}>
                <span className="badge badge-neutral">
                  {user.role === 'worker' ? 'Worker / Student' : user.role}
                </span>
                <span className="caption tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Phone size={12} /> +91 {user.phone}
                </span>
              </div>
            </div>
          </div>

          <div className="divider" />

          <div className="surface-subtle row-between">
            <div>
              <div className="caption">Trust Score</div>
              <div className="tabular" style={{ fontSize: '1.25rem', fontWeight: 700 }}>
                {count === 0 ? 'New' : `${Number(avg).toFixed(1)} / 5.0`}
              </div>
            </div>
            <RatingBadge averageRating={avg} ratingCount={count} />
          </div>

          {isWorker && (
            <div className="stack-xs">
              <div className="row-between">
                <span className="caption" style={{ fontWeight: 600 }}>Profile completeness</span>
                <span className="caption tabular" style={{ fontWeight: 700, color: 'var(--brand)' }}>
                  {completion}%
                </span>
              </div>
              <div
                style={{
                  height: 6,
                  width: '100%',
                  background: 'var(--surface-subtle)',
                  borderRadius: 999,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${completion}%`,
                    background: 'var(--brand)',
                    transition: 'width 0.3s ease',
                  }}
                />
              </div>
            </div>
          )}

          <button type="button" className="btn btn-outline btn-full btn-sm" onClick={logout}>
            <LogOut size={15} /> Sign Out
          </button>
        </aside>

        {/* Right Content: Worker Profile Builder / Admin Shortcuts + Ratings */}
        <div className="stack-md">
          {isAdmin && (
            <div className="card stack-md">
              <div>
                <h3 className="section-title">Admin Dashboard Access</h3>
                <p className="caption">
                  Jump directly to any workspace from your administrator account.
                </p>
              </div>
              <div className="row-wrap">
                <Link to="/admin" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
                  <Shield size={14} /> Admin Console
                </Link>
                <Link to="/recruiter" className="btn btn-outline btn-sm" style={{ textDecoration: 'none' }}>
                  <Briefcase size={14} /> Recruiter Dashboard
                </Link>
              </div>
            </div>
          )}

          {isWorker && (
          <div className="card stack-md">
            <div className="row-between">
              <div>
                <h3 className="section-title">Work Profile</h3>
                <p className="caption">
                  Your profile details are shared with recruiters when you apply.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleToggleEditing}
              >
                {editing ? (
                  <>
                    <X size={14} /> Cancel
                  </>
                ) : (
                  <>
                    <Edit3 size={14} /> Edit Profile
                  </>
                )}
              </button>
            </div>

            {!editing ? (
              <div className="stack-md">
                {user.role === 'worker' && user.profileIsSample && (
                  <div className="surface-subtle stack-xs">
                    <span className="badge badge-warning">Sample profile data</span>
                    <p className="caption">
                      These are example details, not verified information. Update them before applying;
                      recruiters will also see that they are sample data.
                    </p>
                  </div>
                )}
                <div className="stack-xs">
                  <span className="caption" style={{ fontWeight: 600 }}>Skills</span>
                  {user.skills?.length > 0 ? (
                    <div className="row-wrap">
                      {user.skills.map((s) => (
                        <span key={s} className="badge badge-primary">
                          {s}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="muted">Not added yet — click Edit Profile to add skills.</span>
                  )}
                </div>

                {user.role === 'worker' && (
                  <div className="stack-xs">
                    <span className="caption" style={{ fontWeight: 600 }}>Resume & Links</span>
                    {user.hasResumeFile && (
                      <span className="caption">PDF uploaded: {user.resumeFileName}</span>
                    )}
                    {[
                      ['LinkedIn', user.linkedinUrl],
                      ['GitHub', user.githubUrl],
                      ['Portfolio', user.portfolioUrl],
                    ]
                      .filter(([, url]) => url)
                      .map(([label, url]) => (
                        <a key={label} href={url} target="_blank" rel="noreferrer">
                          {label}
                        </a>
                      ))}
                    {!user.hasResumeFile &&
                      !user.linkedinUrl &&
                      !user.githubUrl &&
                      !user.portfolioUrl && (
                        <span className="muted">Add a resume or professional links in Edit Profile.</span>
                      )}
                  </div>
                )}

                <div className="grid-2" style={{ gap: 12 }}>
                  <div className="surface-subtle stack-xs">
                    <span className="caption">Experience</span>
                    <strong style={{ fontSize: '0.9rem' }}>{user.experience || 'Not set'}</strong>
                  </div>
                  <div className="surface-subtle stack-xs">
                    <span className="caption">Availability</span>
                    <strong style={{ fontSize: '0.9rem' }}>{user.availability || 'Not set'}</strong>
                  </div>
                  <div className="surface-subtle stack-xs">
                    <span className="caption">Preferred Area</span>
                    <strong style={{ fontSize: '0.9rem' }}>{user.preferredArea || 'Not set'}</strong>
                  </div>
                  <div className="surface-subtle stack-xs">
                    <span className="caption">Languages</span>
                    <strong style={{ fontSize: '0.9rem' }}>
                      {user.languages?.length > 0 ? user.languages.join(', ') : 'Not set'}
                    </strong>
                  </div>
                </div>

                <div className="stack-xs">
                  <span className="caption" style={{ fontWeight: 600 }}>About Me</span>
                  <p className="muted">{user.bio || 'Add a short note about your work reliability.'}</p>
                </div>
              </div>
            ) : (
              <form className="stack-md" onSubmit={handleSaveProfile}>
                {user.role === 'worker' && user.profileIsSample && (
                  <div className="surface-subtle stack-xs">
                    <span className="badge badge-warning">Sample profile data</span>
                    <p className="caption">
                      Replace the sample details with accurate information. Your profile remains labeled
                      as sample data until you confirm the details below.
                    </p>
                    <label className="row-wrap caption">
                      <input
                        type="checkbox"
                        checked={profileConfirmed}
                        onChange={(e) => setProfileConfirmed(e.target.checked)}
                        required
                      />
                      I replaced the sample profile details with accurate information.
                    </label>
                  </div>
                )}
                <div className="input-group">
                  <label className="input-label" htmlFor="profile-name">
                    Full Name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    className="input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>

                <div className="input-group">
                  <span className="input-label">Skills & Work Types</span>
                  <div className="row-wrap">
                    {SKILL_OPTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={`chip ${skills.includes(s) ? 'active' : ''}`}
                        onClick={() => toggleItem(skills, setSkills, s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                    <input
                      type="text"
                      className="input"
                      style={{ minHeight: 40 }}
                      placeholder="Add custom skill (e.g. Carpenter)"
                      value={customSkill}
                      onChange={(e) => setCustomSkill(e.target.value)}
                    />
                    <button type="button" className="btn btn-outline btn-sm" onClick={handleAddCustomSkill}>
                      Add
                    </button>
                  </div>
                </div>

                {user.role === 'worker' && (
                  <section className="stack-sm">
                    <h4 className="input-label">Resume & Professional Links</h4>
                    <div className="input-group">
                      <label className="input-label" htmlFor="profile-linkedin">LinkedIn</label>
                      <input
                        id="profile-linkedin"
                        type="url"
                        maxLength={500}
                        className="input"
                        placeholder="https://linkedin.com/in/..."
                        value={linkedinUrl}
                        onChange={(e) => setLinkedinUrl(e.target.value)}
                      />
                    </div>
                    <div className="input-group">
                      <label className="input-label" htmlFor="profile-github">GitHub</label>
                      <input
                        id="profile-github"
                        type="url"
                        maxLength={500}
                        className="input"
                        placeholder="https://github.com/..."
                        value={githubUrl}
                        onChange={(e) => setGithubUrl(e.target.value)}
                      />
                    </div>
                    <div className="input-group">
                      <label className="input-label" htmlFor="profile-portfolio">Portfolio</label>
                      <input
                        id="profile-portfolio"
                        type="url"
                        maxLength={500}
                        className="input"
                        placeholder="https://..."
                        value={portfolioUrl}
                        onChange={(e) => setPortfolioUrl(e.target.value)}
                      />
                    </div>
                    <div className="input-group">
                      <label className="input-label" htmlFor="profile-resume-file">Upload resume PDF</label>
                      <input
                        id="profile-resume-file"
                        ref={resumeFileInput}
                        type="file"
                        accept="application/pdf,.pdf"
                        className="input"
                        onChange={handleResumeFileChange}
                      />
                      <span className="caption">
                        {selectedResumeFile
                          ? `Ready to upload: ${selectedResumeFile.name}`
                          : user.resumeFileName
                            ? `Current file: ${user.resumeFileName}`
                            : 'PDF only, up to 5 MB.'}
                      </span>
                      {user.hasResumeFile && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={handleRemoveResume}
                          disabled={resumeBusy || saving}
                        >
                          {resumeBusy ? 'Removing...' : 'Remove uploaded PDF'}
                        </button>
                      )}
                    </div>
                  </section>
                )}

                <div className="grid-2" style={{ gap: 12 }}>
                  <div className="input-group">
                    <label className="input-label" htmlFor="profile-exp">
                      Experience
                    </label>
                    <select
                      id="profile-exp"
                      className="select"
                      value={experience}
                      onChange={(e) => setExperience(e.target.value)}
                    >
                      <option value="">Select experience</option>
                      {EXPERIENCE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="input-group">
                    <label className="input-label" htmlFor="profile-avail">
                      Availability
                    </label>
                    <select
                      id="profile-avail"
                      className="select"
                      value={availability}
                      onChange={(e) => setAvailability(e.target.value)}
                    >
                      <option value="">Select shift</option>
                      {AVAILABILITY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="input-group">
                  <label className="input-label" htmlFor="profile-area">
                    Preferred Work Area / City
                  </label>
                  <input
                    id="profile-area"
                    type="text"
                    className="input"
                    placeholder="e.g. Connaught Place, New Delhi"
                    value={preferredArea}
                    onChange={(e) => setPreferredArea(e.target.value)}
                  />
                </div>

                <div className="input-group">
                  <span className="input-label">Languages Spoken</span>
                  <div className="row-wrap">
                    {LANGUAGE_OPTIONS.map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        className={`chip ${languages.includes(lang) ? 'active' : ''}`}
                        onClick={() => toggleItem(languages, setLanguages, lang)}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="input-group">
                  <label className="input-label" htmlFor="profile-bio">
                    Short Bio
                  </label>
                  <textarea
                    id="profile-bio"
                    className="textarea"
                    maxLength={300}
                    placeholder="e.g. Final year student looking for evening shifts."
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                  />
                </div>

                <button type="submit" className="btn btn-primary btn-full" disabled={saving}>
                  <Save size={16} />
                  {saving ? 'Saving...' : 'Save Profile'}
                </button>
              </form>
            )}
          </div>
          )}

          {/* Ratings Received */}
          <div className="card stack-md">
            <div className="row-between">
              <h3 className="section-title">Ratings Received</h3>
              <span className="badge badge-neutral tabular">{ratings.length}</span>
            </div>

            {loading ? (
              <p className="muted">Loading ratings...</p>
            ) : ratings.length === 0 ? (
              <p className="muted">No ratings yet. Ratings appear after completing jobs.</p>
            ) : (
              <div className="stack-sm">
                {ratings.map((r) => (
                  <div key={r._id} className="surface-subtle stack-xs">
                    <div className="row-between">
                      <strong style={{ fontSize: '0.92rem' }}>{r.fromUser?.name || 'User'}</strong>
                      <span className="badge badge-warning tabular">
                        <Star size={12} fill="#b45309" stroke="#b45309" /> {r.stars} / 5
                      </span>
                    </div>
                    <div className="caption">
                      {r.job?.typeOfWork} • {r.job?.address} • {formatDate(r.createdAt)}
                    </div>
                    {r.comment && <p style={{ fontSize: '0.88rem' }}>&ldquo;{r.comment}&rdquo;</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
