import jwt from 'jsonwebtoken';

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not defined in environment variables.');
  }
  return secret;
};

/**
 * Sign a session JWT tied to the user's id, phone, and role.
 */
export function signAuthToken(user) {
  return jwt.sign(
    {
      userId: user._id.toString(),
      phone: user.phone,
      role: user.role,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

/**
 * Sign a short-lived token proving OTP verification for a new user completing signup.
 */
export function signSignupToken(phone) {
  return jwt.sign(
    { phone, purpose: 'complete_signup' },
    getJwtSecret(),
    { expiresIn: '15m' }
  );
}

export function verifySignupToken(token) {
  const payload = jwt.verify(token, getJwtSecret());
  if (payload.purpose !== 'complete_signup' || !payload.phone) {
    throw new Error('Invalid signup token');
  }
  return payload.phone;
}

/**
 * Express middleware: verifies Bearer JWT and populates req.user.
 */
export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication token missing.' });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (!decoded.userId || !decoded.phone || !decoded.role) {
      return res.status(401).json({ error: 'Invalid session token.' });
    }
    req.user = {
      userId: decoded.userId,
      phone: decoded.phone,
      role: decoded.role,
    };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
  }
}

/**
 * Role-based access control middleware.
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. This action is only allowed for ${allowedRoles.join(' or ')} accounts.`,
      });
    }
    next();
  };
}
