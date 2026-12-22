const configuredHost = process.env.REACT_APP_API_HOST?.trim();

export const apiBaseUrl = configuredHost
  ? `http://${configuredHost}`
  : window.location.origin;
