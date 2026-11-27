export const STAFF_KEY = 'wadah.staff';

export const initialStaff = [
  { id: 1, name: 'Rani', role: 'Staff / kasir', shift: 'Pagi', time: '09.00–16.00', tx: 214, status: 'AKTIF', initial: 'R' },
  { id: 2, name: 'Bagas', role: 'Staff / kasir', shift: 'Sore', time: '15.00–22.00', tx: 187, status: 'AKTIF', initial: 'B' },
  { id: 3, name: 'Nadine', role: 'Staff / kasir', shift: 'Sore', time: '15.00–22.00', tx: 163, status: 'AKTIF', initial: 'N' },
  { id: 4, name: 'Kevin', role: 'Staff / kasir', shift: 'Cadangan', time: 'bila dibutuhkan', tx: 21, status: 'AKTIF', initial: 'K' },
  { id: 5, name: 'Dimas', role: 'Staff / kasir', shift: 'Pagi', time: '09.00–16.00', tx: 96, status: 'NONAKTIF', initial: 'D' },
];

export function readStaff() {
  const savedStaff = localStorage.getItem(STAFF_KEY);
  return savedStaff === null ? initialStaff : JSON.parse(savedStaff);
}

export function saveStaff(staff) {
  localStorage.setItem(STAFF_KEY, JSON.stringify(staff));
}
