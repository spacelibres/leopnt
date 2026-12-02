import type { OrbitRecord } from '@/lib/starlink';

export const ATLAS_OVERVIEW_EVENT = 'leopnt:atlas-overview';

export type OrbitGroup = {
  id: string;
  label: string;
  count: number;
  records: OrbitRecord[];
  color: string;
};

// Inclination is normalized to degrees by both catalog parsers. Every upper
// bound is exclusive except for the last bin, which includes 180 degrees.
const bands = [
  { id: 'i0', label: '0°–35°', upper: 35, color: '#e28fd1' },
  { id: 'i35', label: '35°–50°', upper: 50, color: '#ab96ed' },
  { id: 'i50', label: '50°–53.1°', upper: 53.1, color: '#94d9c2' },
  { id: 'i53', label: '53.1°–60°', upper: 60, color: '#e7c795' },
  { id: 'i60', label: '60°–90°', upper: 90, color: '#8ec7e3' },
  { id: 'i90', label: '90°–180°', upper: Infinity, color: '#d49eb5' },
];

export function buildOrbitGroups(records: OrbitRecord[]): OrbitGroup[] {
  const groups: OrbitGroup[] = bands.map(({ id, label, color }) => ({
    id, label, color, count: 0, records: [],
  }));

  for (const record of records) {
    const index = bands.findIndex(band => record.inclination < band.upper);
    if (index < 0) continue;
    groups[index].records.push(record);
    groups[index].count++;
  }

  return groups.filter(group => group.count > 0);
}
