export default function Avatar({ name, initials, size = 'normal' }) {
  const letters = initials || name?.trim().split(/\s+/).filter(Boolean).map((part) => part[0]).join('').slice(0, 2) || 'PT';

  return (
    <span className={`avatar avatar--${size}`} aria-label={name || 'PartTimeJobs profile'}>
      {letters}
    </span>
  );
}
