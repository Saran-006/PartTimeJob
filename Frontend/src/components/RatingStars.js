export default function RatingStars({ value = 0, onChange, disabled = false }) {
  const roundedValue = Math.round(value);

  if (!onChange) {
    return (
      <span className="rating-stars" role="img" aria-label={`${Number(value).toFixed(1)} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((star) => (
          <span className={star <= roundedValue ? 'is-filled' : ''} key={star} aria-hidden="true">
            {star <= roundedValue ? '★' : '☆'}
          </span>
        ))}
      </span>
    );
  }

  return (
    <span className="rating-stars rating-stars--interactive" role="group" aria-label="Choose a star rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          aria-label={`Rate ${star} star${star === 1 ? '' : 's'}`}
          aria-pressed={value === star}
          className={star <= value ? 'is-filled' : ''}
          disabled={disabled}
          key={star}
          onClick={() => onChange(star)}
          type="button"
        >
          {star <= value ? '★' : '☆'}
        </button>
      ))}
    </span>
  );
}
