export type EntityStatus = 'active' | 'available' | 'unavailable';

export function entityStatusVariant(status: EntityStatus): 'success' | 'muted' | 'danger' {
  if (status === 'active') {
    return 'success';
  }
  if (status === 'unavailable') {
    return 'danger';
  }
  return 'muted';
}
