import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  HardHat,
  MapPin,
  Mic,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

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

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    const cleaned = phone.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      setError('Enter a valid 10-digit Indian mobile number starting with 6–9.');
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
      setOtpMessage(data.message || `OTP sent to +91 ${cleaned}.`);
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
      setError('Please enter the 6-digit verification code.');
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

  const stepIndex = step === 'phone' ? 0 : step === 'otp' ? 1 : 2;

  return (
    <div className="auth-page">
      <div className="auth-layout">
        <section className="auth-story" aria-label="About Rozgar">
          <div className="auth-story-brand">
            <div className="brand-mark">R</div>
            <div>
              <div className="brand-name">Rozgar</div>
              <div className="brand-tag">Local work. Real opportunity.</div>
            </div>
          </div>

          <div className="auth-story-copy">
            <span className="auth-story-kicker">
              <span className="auth-story-kicker-dot" />
              A more human way to work
            </span>
            <h2>Good work should be <em>closer.</em></h2>
            <p>
              Find opportunities nearby, keep every application in view, and
              build trust through the work you do.
            </p>

            <div className="auth-story-features">
              <div className="auth-story-feature">
                <span className="auth-story-feature-icon"><MapPin size={17} /></span>
                <span><strong>Local opportunities</strong><small>Work matched to your area</small></span>
              </div>
              <div className="auth-story-feature">
                <span className="auth-story-feature-icon"><ShieldCheck size={17} /></span>
                <span><strong>Trust that travels</strong><small>Ratings after work is complete</small></span>
              </div>
              <div className="auth-story-feature">
                <span className="auth-story-feature-icon"><Mic size={17} /></span>
                <span><strong>Help when you need it</strong><small>Ask Rozgar about your work</small></span>
              </div>
            </div>

            <div className="auth-story-footer">
              <span>Made for people, not paperwork.</span>
              <span>India <span aria-hidden="true">·</span> Local hiring</span>
            </div>
          </div>
          <div className="auth-story-orbit auth-story-orbit-one" />
          <div className="auth-story-orbit auth-story-orbit-two" />
        </section>

        <div className="auth-card stack-lg">
          <div className="auth-mobile-brand">
            <div className="brand-mark">R</div>
            <span className="brand-name">Rozgar</span>
          </div>
          <div className="stack-xs">
            <span className="auth-card-kicker">Welcome to Rozgar</span>
            <h1 className="page-title">
              {step === 'phone'
                ? 'Sign in with your phone'
                : step === 'otp'
                  ? 'Enter verification code'
                  : 'Complete your account'}
            </h1>
            <p className="muted">
              {step === 'phone'
                ? 'No email required. Add an optional resume and professional links to your profile.'
                : step === 'otp'
                  ? `We sent a 6-digit code to +91 ${phone}.`
                  : 'Choose how you want to use Rozgar.'}
            </p>
          </div>

          <div className="step-bar" aria-label={`Step ${stepIndex + 1} of 3`}>
            {['1. Mobile', '2. Verify', '3. Account'].map((label, idx) => (
              <div
                key={label}
                className={`step-item ${
                  idx === stepIndex ? 'active' : idx < stepIndex ? 'done' : ''
                }`}
              >
                <div className="step-track" />
                <span>{label}</span>
              </div>
            ))}
          </div>

          {step === 'phone' && (
          <form className="stack-md" onSubmit={handleSendOtp}>
            <div className="input-group">
              <label className="input-label" htmlFor="phone-input">
                Mobile Number
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <div
                  style={{
                    minHeight: 44,
                    padding: '0 14px',
                    borderRadius: 12,
                    border: '1px solid var(--border-strong)',
                    background: 'var(--surface-subtle)',
                    display: 'grid',
                    placeItems: 'center',
                    fontWeight: 600,
                    fontSize: '0.92rem',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  +91
                </div>
                <input
                  id="phone-input"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  className="input tabular"
                  placeholder="98765 43210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  required
                />
              </div>
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
              <span>{loading ? 'Sending OTP...' : 'Continue'}</span>
              <ArrowRight size={17} />
            </button>

            <details style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
              <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
                Use a demo test number
              </summary>
              <div className="row-wrap" style={{ marginTop: 10 }}>
                {[
                  { label: 'Worker (Ramesh)', phone: '9123456780' },
                  { label: 'Worker (Suresh)', phone: '9123456781' },
                  { label: 'New Worker (Anita)', phone: '9123456782' },
                  { label: 'Recruiter (Rajesh)', phone: '9876543210' },
                ].map((acc) => (
                  <button
                    key={acc.phone}
                    type="button"
                    className={`chip ${phone === acc.phone ? 'active' : ''}`}
                    onClick={() => setPhone(acc.phone)}
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </details>
          </form>
          )}

          {step === 'otp' && (
          <form className="stack-md" onSubmit={handleVerifyOtp}>
            {devOtpHint ? (
              <div className="alert alert-info">
                <ShieldCheck size={18} />
                <div>
                  <div>{otpMessage}</div>
                  <div style={{ marginTop: 3 }}>
                    Demo OTP: <strong className="tabular">{devOtpHint}</strong>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="input-group">
              <label className="input-label" htmlFor="otp-input">
                6-Digit OTP
              </label>
              <input
                id="otp-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                className="input tabular"
                placeholder="••••••"
                style={{
                  letterSpacing: '0.35em',
                  fontSize: '1.2rem',
                  fontWeight: 700,
                  textAlign: 'center',
                }}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                required
              />
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
              {loading ? 'Verifying...' : 'Verify & Sign In'}
            </button>

            <div className="grid-2" style={{ gap: 10 }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={loading || resendTimer > 0}
                onClick={handleSendOtp}
              >
                {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setStep('phone');
                  setOtp('');
                  setError('');
                }}
              >
                Change number
              </button>
            </div>
          </form>
          )}

          {step === 'signup' && (
          <form className="stack-md" onSubmit={handleCompleteSignup}>
            <div className="input-group">
              <span className="input-label">Select your role</span>
              <div className="grid-2" style={{ gap: 10 }}>
                <button
                  type="button"
                  className="card stack-xs"
                  style={{
                    alignItems: 'flex-start',
                    textAlign: 'left',
                    padding: 14,
                    borderColor: role === 'worker' ? 'var(--brand)' : 'var(--border)',
                    background: role === 'worker' ? 'var(--brand-tint)' : 'var(--surface)',
                  }}
                  onClick={() => setRole('worker')}
                >
                  <HardHat size={22} color="var(--brand)" />
                  <strong style={{ fontSize: '0.95rem' }}>Worker / Student</strong>
                  <span className="caption">Find nearby jobs & earn</span>
                </button>

                <button
                  type="button"
                  className="card stack-xs"
                  style={{
                    alignItems: 'flex-start',
                    textAlign: 'left',
                    padding: 14,
                    borderColor: role === 'recruiter' ? 'var(--accent)' : 'var(--border)',
                    background: role === 'recruiter' ? 'var(--accent-tint)' : 'var(--surface)',
                  }}
                  onClick={() => setRole('recruiter')}
                >
                  <Briefcase size={22} color="var(--accent)" />
                  <strong style={{ fontSize: '0.95rem' }}>Recruiter</strong>
                  <span className="caption">Post work & hire locally</span>
                </button>
              </div>
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="name-input">
                Full Name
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
              {loading ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
          )}
        </div>
      </div>
    </div>
  );
}
