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
import { RatingBadge } from './components/RatingBadge';

function AuthenticatedShell() {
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
          // Handled inside WorkerFeedPage / AskRozgarPage gracefully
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

  const isWorker = user.role === 'worker';
  const defaultRoute = isWorker ? '/jobs' : '/recruiter';

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="brand">
          <div className="brand-logo">R</div>
          <div>
            <div className="brand-title">Rozgar</div>
            <div className="brand-sub">
              {isWorker ? 'Worker Mode' : 'Recruiter Mode'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{user.name}</span>
          <RatingBadge
            averageRating={user.averageRating}
            ratingCount={user.ratingCount}
          />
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

      <nav className="bottom-nav" aria-label="Main navigation">
        {isWorker ? (
          <>
            <NavLink
              to="/jobs"
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <MapPin size={20} />
              <span>Nearby Jobs</span>
            </NavLink>
            <NavLink
              to="/applications"
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <ClipboardList size={20} />
              <span>Applied</span>
            </NavLink>
            <NavLink
              to="/assistant"
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <Mic size={20} />
              <span>Ask Rozgar</span>
            </NavLink>
            <NavLink
              to="/profile"
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <User size={20} />
              <span>Profile</span>
            </NavLink>
          </>
        ) : (
          <>
            <NavLink
              to="/recruiter"
              end
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <Briefcase size={20} />
              <span>My Jobs</span>
            </NavLink>
            <NavLink
              to="/recruiter/post"
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <PlusCircle size={20} />
              <span>Post Job</span>
            </NavLink>
            <NavLink
              to="/profile"
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <User size={20} />
              <span>Profile</span>
            </NavLink>
          </>
        )}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AuthenticatedShell />
      </AuthProvider>
    </BrowserRouter>
  );
}
