import { useEffect, useState } from 'react';
import {
  BrowserRouter,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import {
  ArrowUpRight,
  Briefcase,
  ClipboardList,
  MapPin,
  Mic,
  PlusCircle,
  Shield,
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
  const location = useLocation();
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

  const isAdmin = user.role === 'admin';
  const isWorker = user.role === 'worker';
  const defaultRoute = isAdmin ? '/admin' : isWorker ? '/jobs' : '/recruiter';
  const initials = (user.name || 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const workerNavItems = [
    { to: '/jobs', label: 'Find Work', icon: MapPin },
    { to: '/applications', label: 'Applications', icon: ClipboardList },
    { to: '/assistant', label: 'Ask Rozgar', icon: Mic },
  ];
  const recruiterNavItems = [
    { to: '/recruiter', label: 'My Jobs', icon: Briefcase, end: true },
    { to: '/recruiter/post', label: 'Post Job', icon: PlusCircle },
  ];
  const adminNavGroups = [
    {
      label: 'Admin',
      items: [{ to: '/admin', label: 'Admin Console', icon: Shield, end: true }],
    },
    { label: 'Recruiter Dashboard', items: recruiterNavItems },
  ];
  const navItems = isAdmin
    ? [
        { to: '/admin', label: 'Admin', icon: Shield, end: true },
        { to: '/recruiter', label: 'Recruiter', icon: Briefcase, end: true },
        { to: '/recruiter/post', label: 'Post Job', icon: PlusCircle },
      ]
    : isWorker
      ? workerNavItems
      : recruiterNavItems;
  const allNavItems = isAdmin
    ? adminNavGroups.flatMap((group) => group.items)
    : navItems;
  const firstName = user.name.split(' ')[0];
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const currentNavItem = allNavItems.find((item) =>
    item.end
      ? location.pathname === item.to
      : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
  );
  const sectionLabel =
    currentNavItem?.label ||
    (location.pathname === '/profile'
      ? isWorker
        ? 'Your profile'
        : 'Account'
      : location.pathname.includes('/edit/')
        ? 'Edit job'
        : location.pathname.includes('/applicants')
          ? 'Applicants'
          : 'Workspace');
  const isRecruiterRoute = location.pathname.startsWith('/recruiter');

  return (
    <div
      className={`workspace-shell ${
        isAdmin
          ? isRecruiterRoute
            ? 'workspace-recruiter admin-shell'
            : 'workspace-worker admin-shell'
          : isWorker
            ? 'workspace-worker'
            : 'workspace-recruiter'
      }`}
    >
      <aside className="workspace-sidebar">
        <NavLink to={defaultRoute} className="workspace-brand">
          <div className="brand-mark">R</div>
          <div>
            <div className="brand-name">Rozgar</div>
            <div className="brand-tag">Work, closer to home</div>
          </div>
        </NavLink>

        {isAdmin ? (
          <div className="stack-md" style={{ overflowY: 'auto', paddingBottom: 12 }}>
            {adminNavGroups.map((group) => (
              <div key={group.label}>
                <div className="workspace-nav-label">{group.label}</div>
                <nav className="workspace-nav" aria-label={group.label}>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) =>
                          `workspace-nav-link ${isActive ? 'active' : ''}`
                        }
                      >
                        <Icon size={18} strokeWidth={1.9} />
                        <span>{item.label}</span>
                        <span className="workspace-nav-indicator" />
                      </NavLink>
                    );
                  })}
                </nav>
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="workspace-nav-label">Workspace</div>
            <nav className="workspace-nav" aria-label="Main navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `workspace-nav-link ${isActive ? 'active' : ''}`
                    }
                  >
                    <Icon size={18} strokeWidth={1.9} />
                    <span>{item.label}</span>
                    <span className="workspace-nav-indicator" />
                  </NavLink>
                );
              })}
            </nav>
          </>
        )}

        {isAdmin ? (
          <div className="sidebar-tip">
            <span className="sidebar-tip-icon"><Shield size={16} /></span>
            <strong>Admin &amp; Recruiter Access</strong>
            <span>Manage platform users, review worker profiles, and post or manage jobs.</span>
          </div>
        ) : isWorker ? (
          <div className="sidebar-tip">
            <span className="sidebar-tip-icon"><MapPin size={16} /></span>
            <strong>Work that fits your day</strong>
            <span>Explore local openings and track every application here.</span>
          </div>
        ) : (
          <div className="sidebar-tip">
            <span className="sidebar-tip-icon"><Briefcase size={16} /></span>
            <strong>Hire local talent faster</strong>
            <span>Post daily or monthly roles, shortlist top-rated workers, and track completion in one place.</span>
          </div>
        )}

        <NavLink
          to="/profile"
          className="workspace-account"
          aria-label={`Open ${user.name}'s profile`}
        >
          <span className="user-avatar-sm">{initials}</span>
          <span className="workspace-account-copy">
            <span className="workspace-account-name">{firstName}</span>
            <span className="workspace-account-role">
              {isAdmin ? 'Administrator' : isWorker ? 'Worker / Student' : 'Recruiter'}
            </span>
          </span>
          <span className="workspace-account-arrow" aria-hidden="true">
            <ArrowUpRight size={16} />
          </span>
        </NavLink>
      </aside>

      <div className="workspace-main">
        <header className="workspace-topbar">
          <div className="workspace-topbar-inner">
            <div>
              <span className="workspace-eyebrow">{sectionLabel}</span>
              <p className="workspace-greeting">{greeting}, {firstName}</p>
            </div>
            <div className="row-wrap">
              {isAdmin && (
                <NavLink to="/admin" className="btn btn-outline btn-sm" style={{ textDecoration: 'none' }}>
                  <Shield size={14} /> Admin Console
                </NavLink>
              )}
              <NavLink
                to="/profile"
                className="workspace-user-pill"
                aria-label={`Open ${user.name}'s profile`}
              >
                <span className="user-avatar-sm">{initials}</span>
                <span className="workspace-user-name">{user.name}</span>
                <RatingBadge
                  averageRating={user.averageRating}
                  ratingCount={user.ratingCount}
                />
              </NavLink>
            </div>
          </div>
        </header>

        <main className="page-container workspace-content">
          <div className="workspace-view" key={location.pathname}>
            <Routes location={location}>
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
                </>
              )}
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="*" element={<Navigate to={defaultRoute} replace />} />
            </Routes>
          </div>
        </main>
      </div>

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
