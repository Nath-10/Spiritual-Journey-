export const money = (n, cur = 'ETB') => `${Number(n || 0).toLocaleString('en-US')} ${cur}`;
export const dateLong = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '');
export const dateTime = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
export const methodLabel = (m) => {
  if (m === 'telebirr') return 'Telebirr';
  if (m === 'cbebirr') return 'CBE Birr';
  if (m === 'chapa') return 'Chapa (Telebirr / CBE / Card)';
  if (m === 'manual') return 'Bank Transfer (Manual)';
  return m || '—';
};
