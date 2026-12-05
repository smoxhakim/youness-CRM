export function StatusBadge({ status }: { status: 'ACTIVE' | 'INACTIVE' }) {
  return (
    <span className={status === 'ACTIVE' ? 'pill-ok' : 'pill-mut'}>
      {status === 'ACTIVE' ? 'Active' : 'Inactive'}
    </span>
  );
}
