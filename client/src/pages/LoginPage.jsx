import { useEffect, useState } from 'react';
import { Briefcase, Clock, HardHat, MapPin, Phone, ShieldCheck, Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client';
import { RatingBadge } from '../components/RatingBadge';
import { useAuth } from '../context/AuthContext';
import { formatWage } from '../utils/locations';

export function LoginPage() {
  const { loginWithToken } = useAuth();
  const [step, setStep] = useState('phone'); // phone | otp | signup
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [signupToken, setSignupToken] = useState('');
  const [role, setRole] = useState('worker');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [otpMessage, setOtpMessage] = useState('');
  const [previewJobs, setPreviewJobs] = useState([]);

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  useEffect(() => {
    apiRequest('/jobs/preview')
      .then((data) => setPreviewJobs(data.jobs || []))
      .catch(() => {
        // Ignore if backend/DB not connected yet
      });
  }, []);

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    const cleaned = phone.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      setError('Enter a valid 10-digit Indian mobile number (starts with 6-9).');
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest('/auth/send-otp', {
        method: 'POST',
        body: { phone: cleaned },
      });
      setPhone(cleaned);
      setDevOtpHint(data.devOtp || '');
      setOtpMessage(data.message || `OTP sent via SMS to +91 ${cleaned}.`);
      setResendTimer(30);
      setStep('otp');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit OTP.');
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest('/auth/verify-otp', {
        method: 'POST',
        body: { phone, otp: otp.trim() },
      });
      if (data.isNewUser) {
        setSignupToken(data.signupToken);
        setStep('signup');
      } else {
        loginWithToken(data.token, data.user);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteSignup = async (e) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Please enter your name (at least 2 letters).');
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest('/auth/complete-signup', {
        method: 'POST',
        body: { signupToken, role, name: name.trim() },
      });
      loginWithToken(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        padding: '24px 16px 40px',
        maxWidth: 560,
        margin: '0 auto',
      }}
      className="stack-lg"
    >
      {/* Hero Banner */}
      <div className="hero-card stack-sm" style={{ textAlign: 'center', alignItems: 'center' }}>
        <div
          className="brand-logo"
          style={{
            width: 56,
            height: 56,
            fontSize: '1.6rem',
            background: 'rgba(255,255,255,0.18)',
            border: '2px solid rgba(255,255,255,0.35)',
          }}
        >
          R
        </div>
        <h1 style={{ fontSize: '1.85rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
          Rozgar
        </h1>
        <p className="muted" style={{ fontSize: '0.96rem', maxWidth: 400 }}>
          Find local work near you or hire trusted workers nearby. Phone number only — no email, no resume.
        </p>
      </div>

      {/* Auth Card */}
      <div className="card stack-md">
        <div className="step-pills">
          <div className={`step-pill ${step === 'phone' ? 'active' : ''}`}>1. Mobile</div>
          <div className={`step-pill ${step === 'otp' ? 'active' : ''}`}>2. OTP</div>
          <div className={`step-pill ${step === 'signup' ? 'active' : ''}`}>3. Account</div>
        </div>

        {step === 'phone' && (
          <form className="stack-md" onSubmit={handleSendOtp}>
            <div className="input-group">
              <label className="input-label" htmlFor="phone-input">
                Enter 10-Digit Mobile Number
              </label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span
                  style={{
                    minHeight: 48,
                    padding: '0 14px',
                    borderRadius: 12,
                    border: '1.5px solid var(--border)',
                    background: 'var(--surface-alt)',
                    display: 'grid',
                    placeItems: 'center',
                    fontWeight: 700,
                  }}
                >
                  +91
                </span>
                <input
                  id="phone-input"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  className="input"
                  placeholder="9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  required
                />
              </div>
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
              <Phone size={18} />
              {loading ? 'Sending OTP...' : 'Send OTP'}
            </button>

            <div className="divider" />

            <div className="stack-sm">
              <span className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                Quick Test Numbers (Seeded in Backend):
              </span>
              <div className="row-wrap">
                {[
                  { label: 'Worker: Ramesh', phone: '9123456780' },
                  { label: 'Worker: Suresh', phone: '9123456781' },
                  { label: 'New Worker: Anita', phone: '9123456782' },
                  { label: 'Recruiter: Rajesh', phone: '9876543210' },
                ].map((acc) => (
                  <button
                    key={acc.phone}
                    type="button"
                    className={`chip ${phone === acc.phone ? 'active' : ''}`}
                    style={{ minHeight: 32, padding: '4px 10px', fontSize: '0.76rem' }}
                    onClick={() => setPhone(acc.phone)}
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          </form>
        )}

        {step === 'otp' && (
          <form className="stack-md" onSubmit={handleVerifyOtp}>
            <div className="alert alert-info">
              <ShieldCheck size={18} />
              <div>
                <div>{otpMessage || `OTP sent to +91 ${phone}.`}</div>
                {devOtpHint && (
                  <div style={{ marginTop: 4 }}>
                    OTP Code: <strong>{devOtpHint}</strong>
                  </div>
                )}
              </div>
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="otp-input">
                Enter 6-digit OTP
              </label>
              <input
                id="otp-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                className="input"
                placeholder="123456"
                style={{
                  letterSpacing: '0.32em',
                  fontSize: '1.25rem',
                  fontWeight: 800,
                  textAlign: 'center',
                }}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                required
              />
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
              {loading ? 'Verifying...' : 'Verify & Login'}
            </button>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={loading || resendTimer > 0}
                onClick={handleSendOtp}
              >
                {resendTimer > 0 ? `Resend (${resendTimer}s)` : 'Resend OTP'}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setStep('phone');
                  setOtp('');
                  setError('');
                }}
              >
                Change Number
              </button>
            </div>
          </form>
        )}

        {step === 'signup' && (
          <form className="stack-md" onSubmit={handleCompleteSignup}>
            <div className="input-group">
              <span className="input-label">Choose Your Role (One-time setup)</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button
                  type="button"
                  className="card stack-sm"
                  style={{
                    alignItems: 'center',
                    textAlign: 'center',
                    border:
                      role === 'worker'
                        ? '2px solid var(--primary)'
                        : '1.5px solid var(--border)',
                    background: role === 'worker' ? 'var(--primary-soft)' : 'var(--surface)',
                  }}
                  onClick={() => setRole('worker')}
                >
                  <HardHat size={28} color="var(--primary)" />
                  <strong>Worker</strong>
                  <span className="muted" style={{ fontSize: '0.78rem' }}>
                    Find jobs near me
                  </span>
                </button>

                <button
                  type="button"
                  className="card stack-sm"
                  style={{
                    alignItems: 'center',
                    textAlign: 'center',
                    border:
                      role === 'recruiter'
                        ? '2px solid var(--accent)'
                        : '1.5px solid var(--border)',
                    background: role === 'recruiter' ? 'var(--accent-soft)' : 'var(--surface)',
                  }}
                  onClick={() => setRole('recruiter')}
                >
                  <Briefcase size={28} color="var(--accent)" />
                  <strong>Recruiter</strong>
                  <span className="muted" style={{ fontSize: '0.78rem' }}>
                    Hire local workers
                  </span>
                </button>
              </div>
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="name-input">
                Your Full Name
              </label>
              <input
                id="name-input"
                type="text"
                className="input"
                placeholder="e.g. Ramesh Kumar"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
              {loading ? 'Creating account...' : 'Start Using Rozgar'}
            </button>
          </form>
        )}
      </div>

      {/* Live Preview of Backend-Saved Jobs */}
      {previewJobs.length > 0 && (
        <div className="stack-sm">
          <div className="row-between">
            <h2 style={{ fontSize: '1.02rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={17} color="var(--primary)" /> Live Jobs Saved on Rozgar
            </h2>
            <span className="badge badge-primary">{previewJobs.length} Open</span>
          </div>

          {previewJobs.slice(0, 4).map((job) => (
            <div key={job._id} className="card job-card stack-sm" style={{ padding: 14 }}>
              <div className="row-between">
                <strong style={{ fontSize: '1rem' }}>{job.typeOfWork}</strong>
                <span className="wage-pill" style={{ fontSize: '0.88rem', padding: '3px 10px' }}>
                  {formatWage(job.wageAmount, job.wageUnit)}
                </span>
              </div>
              <div className="muted" style={{ fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                <MapPin size={13} /> {job.address}
              </div>
              <div className="row-between" style={{ fontSize: '0.8rem' }}>
                <span className="muted" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={13} /> {job.timing} • {job.duration}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontWeight: 600 }}>{job.recruiter?.name}</span>
                  <RatingBadge
                    averageRating={job.recruiter?.averageRating}
                    ratingCount={job.recruiter?.ratingCount}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
