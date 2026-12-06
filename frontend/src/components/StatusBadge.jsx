const LABELS = {
  successful: 'Paid',
  pending: 'Awaiting payment',
  initiated: 'Payment started',
  manual_pending: 'Receipt pending',
  manual_rejected: 'Receipt rejected',
  failed: 'Failed',
  cancelled: 'Cancelled',
  confirmed: 'Confirmed',
  expired: 'Expired',
};
export default function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{LABELS[status] || status}</span>;
}
