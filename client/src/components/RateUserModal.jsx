import { useState } from 'react';
import { Star, X } from 'lucide-react';
import { apiRequest } from '../api/client';

export function RateUserModal({ jobId, targetName, onClose, onRated }) {
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const data = await apiRequest('/ratings', {
        method: 'POST',
        body: { jobId, stars, comment },
      });
      onRated(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card stack-md">
        <div className="row-between">
          <h3>Rate {targetName}</h3>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form className="stack-md" onSubmit={handleSubmit}>
          <div className="input-group">
            <span className="input-label">Tap Stars (1 to 5)</span>
            <div className="row-wrap">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  className="star-btn"
                  onClick={() => setStars(num)}
                  aria-label={`${num} stars`}
                >
                  <Star
                    size={32}
                    fill={num <= stars ? '#f59e0b' : 'none'}
                    stroke={num <= stars ? '#d97706' : '#9ca3af'}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="rating-comment">
              Short comment (optional)
            </label>
            <textarea
              id="rating-comment"
              className="textarea"
              maxLength={300}
              placeholder="e.g. Came on time, did neat work, paid fairly..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <div className="row-between">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : 'Submit Rating'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
