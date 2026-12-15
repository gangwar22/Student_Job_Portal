import { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { RatingBadge } from './RatingBadge';

const PROFILE_LINKS = [
  ['LinkedIn', 'linkedinUrl'],
  ['GitHub', 'githubUrl'],
  ['Portfolio', 'portfolioUrl'],
];

export function WorkerProfilePanel({ worker, onClose }) {
  const initials = (worker.name || 'W')
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  const links = PROFILE_LINKS.filter(([, field]) => worker[field]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="profile-drawer-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        className="profile-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="worker-profile-title"
      >
        <header className="profile-drawer-header">
          <div className="profile-drawer-heading">
            <div className="profile-drawer-avatar" aria-hidden="true">{initials}</div>
            <div className="stack-xs">
              <span className="profile-drawer-eyebrow">Applicant profile</span>
              <h2 id="worker-profile-title" className="section-title">{worker.name}</h2>
              <RatingBadge averageRating={worker.averageRating} ratingCount={worker.ratingCount} />
            </div>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onClose}
            aria-label="Close worker profile"
          >
            <X size={18} />
          </button>
        </header>

        <div className="profile-drawer-content">
          {worker.profileIsSample && (
            <div className="profile-sample-notice">
              <span className="badge badge-warning">Sample profile</span>
              <span className="caption">These details have not been confirmed by the worker.</span>
            </div>
          )}

          <section className="profile-drawer-section">
            <div className="row-between">
              <h3 className="section-title">Skills</h3>
              <span className="caption">{worker.skills?.length || 0} listed</span>
            </div>
            {worker.skills?.length ? (
              <div className="row-wrap">
                {worker.skills.map((skill) => (
                  <span key={skill} className="badge badge-primary">{skill}</span>
                ))}
              </div>
            ) : (
              <p className="muted">No skills added yet.</p>
            )}
          </section>

          <section className="profile-drawer-section">
            <h3 className="section-title">Work details</h3>
            <div className="profile-detail-grid">
              {[
                ['Experience', worker.experience],
                ['Availability', worker.availability],
                ['Preferred area', worker.preferredArea],
                ['Languages', worker.languages?.join(', ')],
              ].map(([label, value]) => (
                <div key={label} className="profile-detail-item">
                  <span className="caption">{label}</span>
                  <strong>{value || 'Not set'}</strong>
                </div>
              ))}
            </div>
          </section>

          <section className="profile-drawer-section">
            <h3 className="section-title">About</h3>
            <p className="muted">{worker.bio || 'No bio added.'}</p>
          </section>

          <section className="profile-drawer-section">
            <h3 className="section-title">Professional links</h3>
            {links.length ? (
              <div className="profile-link-list">
                {links.map(([label, field]) => (
                  <a
                    key={field}
                    className="profile-link-item"
                    href={worker[field]}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <span>{label}</span>
                    <ExternalLink size={16} />
                  </a>
                ))}
              </div>
            ) : (
              <p className="muted">No professional links added.</p>
            )}
          </section>
        </div>

        <footer className="profile-drawer-footer">
          <span className="caption">Visible because this worker applied to your job.</span>
        </footer>
      </aside>
    </div>
  );
}
