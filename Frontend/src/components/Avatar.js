export default function Avatar({ name, initials, size = 'normal' }) {
  const letters = initials || name?.split(' ').map((part) => part[0]).join('').slice(0, 2);

  return (
    <span className={`avatar avatar--${size}`} aria-label={name}>
      {letters}
    </span>
  );
}
