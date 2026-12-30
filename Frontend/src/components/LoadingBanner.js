export default function LoadingBanner({ children }) {
  return (
    <p className="loading-banner" role="status" aria-live="polite">
      {children}
    </p>
  );
}
