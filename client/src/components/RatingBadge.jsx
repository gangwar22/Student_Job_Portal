import { Star } from 'lucide-react';

export function RatingBadge({ averageRating = 0, ratingCount = 0 }) {
  if (!ratingCount || ratingCount === 0) {
    return <span className="badge badge-primary">New</span>;
  }

  return (
    <span className="badge badge-warning" title={`${ratingCount} ratings`}>
      <Star size={13} fill="#b45309" stroke="#b45309" />
      {Number(averageRating).toFixed(1)} ({ratingCount})
    </span>
  );
}
