const configuredHost = process.env.REACT_APP_API_HOST?.trim();

function resolveApiBaseUrl(host) {
  if (!host) {
    return window.location.origin;
  }
  if (/^https?:\/\//i.test(host)) {
    return host.replace(/\/+$/, '');
  }
  return `${window.location.protocol}//${host.replace(/\/+$/, '')}`;
}

export const apiBaseUrl = resolveApiBaseUrl(configuredHost);
