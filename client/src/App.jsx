import { useEffect, useState } from 'react';
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import {
  Briefcase,
  ClipboardList,
  MapPin,
  Mic,
  PlusCircle,
  User,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginPage } from './pages/LoginPage';
import { WorkerFeedPage } from './pages/WorkerFeedPage';
import { ApplicationsPage } from './pages/ApplicationsPage';
import { RecruiterJobsPage } from './pages/RecruiterJobsPage';
import { PostJobPage } from './pages/PostJobPage';
import { JobApplicantsPage } from './pages/JobApplicantsPage';
import { ProfilePage } from './pages/ProfilePage';
import { AskRozgarPage } from './pages/AskRozgarPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { RatingBadge } from './components/RatingBadge';

function MainAppRoutes() {
  const { user, loading } = useAuth();
  const [coords, setCoords] = useState(null);

  useEffect(() => {
    if (!user || user.role !== 'worker' || coords) return;
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        },
        () => {
          // Handled inside WorkerFeedPage / AskRozgarPage
        },
        { timeout: 6000 }
      );
    }
  }, [user, coords]);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <p className="muted">Loading Rozgar...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  if (user.role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  const isWorker = user.role === 'worker';
  const defaultRoute = isWorker ? '/jobs' : '/recruiter';
  const initials = (user.name || 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const navItems = isWorker
    ? [
        { to: '/jobs', label: 'Find Work', icon: MapPin },
        { to: '/applications', label: 'Applications', icon: ClipboardList },
        { to: '/assistant', label: 'Ask Rozgar', icon: Mic },
        { to: '/profile', label: 'Profile', icon: User },
      ]
    : [
        { to: '/recruiter', label: 'My Jobs', icon: Briefcase, end: true },
        { to: '/recruiter/post', label: 'Post Job', icon: PlusCircle },
        { to: '/profile', label: 'Profile', icon: User },
      ];

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="top-header-inner">
          <NavLink to={defaultRoute} className="brand">
            <div className="brand-mark">R</div>
            <div>
              <div className="brand-name">Rozgar</div>
              <div className="brand-tag">
                {isWorker ? 'Worker & Student' : 'Recruiter'}
              </div>
            </div>
          </NavLink>

          <nav className="desktop-nav" aria-label="Desktop navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `desktop-nav-link ${isActive ? 'active' : ''}`
                  }
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <NavLink to="/profile" className="user-pill" style={{ textDecoration: 'none' }}>
            <span className="user-avatar-sm">{initials}</span>
            <span>{user.name.split(' ')[0]}</span>
            <RatingBadge
              averageRating={user.averageRating}
              ratingCount={user.ratingCount}
            />
          </NavLink>
        </div>
      </header>

      <main className="page-container">
        <Routes>
          {isWorker ? (
            <>
              <Route
                path="/jobs"
                element={<WorkerFeedPage onLocationUpdate={setCoords} />}
              />
              <Route path="/applications" element={<ApplicationsPage />} />
              <Route
                path="/assistant"
                element={<AskRozgarPage coords={coords} />}
              />
              <Route path="/profile" element={<ProfilePage />} />
            </>
          ) : (
            <>
              <Route path="/recruiter" element={<RecruiterJobsPage />} />
              <Route path="/recruiter/post" element={<PostJobPage />} />
              <Route path="/recruiter/edit/:id" element={<PostJobPage />} />
              <Route
                path="/recruiter/jobs/:id/applicants"
                element={<JobApplicantsPage />}
              />
              <Route path="/profile" element={<ProfilePage />} />
            </>
          )}
          <Route path="*" element={<Navigate to={defaultRoute} replace />} />
        </Routes>
      </main>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="*" element={<MainAppRoutes />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
