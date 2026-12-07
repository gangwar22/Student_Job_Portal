import { useEffect, useState } from 'react';
import { LogOut, Phone, Star } from 'lucide-react';
import { apiRequest } from '../api/client';
import { RatingBadge } from '../components/RatingBadge';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/locations';

export function ProfilePage() {
  const { user, logout, refreshUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [ratings, setRatings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  const initials = (user.name || 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const avg = profile?.averageRating ?? user.averageRating;
  const count = profile?.ratingCount ?? user.ratingCount;

  return (
    <div className="stack-md">
      <div className="hero-card stack-md">
        <div className="row-between">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.2)',
                border: '2px solid rgba(255,255,255,0.4)',
                color: '#ffffff',
                display: 'grid',
                placeItems: 'center',
                fontSize: '1.25rem',
                fontWeight: 800,
              }}
            >
              {initials}
            </div>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>{user.name}</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <span
                  className="badge"
                  style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}
                >
                  {user.role}
                </span>
                <span
                  className="muted"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.84rem' }}
                >
                  <Phone size={13} /> +91 {user.phone}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-sm"
            style={{ background: 'rgba(255,255,255,0.18)', color: '#fff' }}
            onClick={logout}
          >
            <LogOut size={15} /> Logout
          </button>
        </div>

        <div
          style={{
            background: 'rgba(255,255,255,0.13)',
            borderRadius: 12,
            padding: '12px 14px',
          }}
          className="row-between"
        >
          <div>
            <div className="muted" style={{ fontSize: '0.78rem' }}>
              Trust Rating History
            </div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>
              {count === 0 ? 'New (No ratings yet)' : `${Number(avg).toFixed(1)} / 5.0`}
            </div>
          </div>
          <RatingBadge averageRating={avg} ratingCount={count} />
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="stack-sm">
        <h3 style={{ fontSize: '1.05rem', fontWeight: 800 }}>
          Ratings Received ({ratings.length})
        </h3>

        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: 20 }}>
            <p className="muted">Loading ratings...</p>
          </div>
        ) : ratings.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: 24 }}>
            <p className="muted">
              No ratings yet. Ratings appear here after you complete a job.
            </p>
          </div>
        ) : (
          ratings.map((r) => (
            <div key={r._id} className="card stack-sm">
              <div className="row-between">
                <strong>{r.fromUser?.name || 'User'}</strong>
                <span className="badge badge-warning">
                  <Star size={13} fill="#b45309" stroke="#b45309" /> {r.stars} / 5
                </span>
              </div>
              <div className="muted" style={{ fontSize: '0.82rem' }}>
                {r.job?.typeOfWork} • {r.job?.address} • {formatDate(r.createdAt)}
              </div>
              {r.comment && <p style={{ fontSize: '0.94rem' }}>&ldquo;{r.comment}&rdquo;</p>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
