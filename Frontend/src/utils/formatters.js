export function formatPay(amountMinor, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(Number(amountMinor) / 100);
}

export function formatDuration(duration) {
  const units = { HOUR: 'hour', DAY: 'day' };
  const unit = units[duration.unit] || duration.unit.toLowerCase();
  return `${duration.value} ${unit}${duration.value === 1 ? '' : 's'}`;
}

export function formatWorkMode(workMode) {
  return workMode === 'ON_SITE' ? 'On-site' : 'Remote';
}

export function formatTimestamp(value, options = {}) {
  return new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    ...options,
  });
}

export function formatMessageTime(value) {
  return new Date(value).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDate(value) {
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
