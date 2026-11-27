export const PLAYBOX_PRICE_KEY = 'wadah.playbox.pricePerHour';
export const PLAYBOX_RENTALS_KEY = 'wadah.playbox.rentals';
export const DEFAULT_PLAYBOX_PRICE = 10000;

const today = new Date();
const todayDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

export const initialRentals = [
  { id: 'S-024', time: '14.05', date: todayDate, duration: 2, pricePerHour: DEFAULT_PLAYBOX_PRICE, method: 'QRIS', staff: 'Rani', status: 'Selesai' },
  { id: 'S-023', time: '13.10', date: todayDate, duration: 1, pricePerHour: DEFAULT_PLAYBOX_PRICE, method: 'Tunai', staff: 'Bagas', status: 'Selesai' },
  { id: 'S-022', time: '12.30', date: todayDate, duration: 3, pricePerHour: DEFAULT_PLAYBOX_PRICE, method: 'QRIS', staff: 'Rani', status: 'Berjalan' },
  { id: 'S-021', time: '11.15', date: todayDate, duration: 2, pricePerHour: DEFAULT_PLAYBOX_PRICE, method: 'Tunai', staff: 'Bagas', status: 'Selesai' },
].map((rental) => ({ ...rental, total: rental.duration * rental.pricePerHour }));

export function readPlayboxPrice() {
  const savedPrice = Number(localStorage.getItem(PLAYBOX_PRICE_KEY));
  return Number.isSafeInteger(savedPrice) && savedPrice > 0 ? savedPrice : DEFAULT_PLAYBOX_PRICE;
}

export function readPlayboxRentals() {
  const savedRentals = localStorage.getItem(PLAYBOX_RENTALS_KEY);
  return savedRentals === null ? initialRentals : JSON.parse(savedRentals);
}

export function savePlayboxRentals(rentals) {
  localStorage.setItem(PLAYBOX_RENTALS_KEY, JSON.stringify(rentals));
}

export function createPlayboxRental({ duration, method, staff, pricePerHour, status = 'Berjalan' }) {
  const rentals = readPlayboxRentals();
  const latestId = rentals.reduce((maxId, rental) => Math.max(maxId, Number(rental.id.replace('S-', '')) || 0), 0);
  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const rental = {
    id: `S-${String(latestId + 1).padStart(3, '0')}`,
    time: `${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}`,
    date,
    duration,
    pricePerHour,
    total: duration * pricePerHour,
    method,
    staff,
    status,
  };
  const updatedRentals = [rental, ...rentals];
  savePlayboxRentals(updatedRentals);
  return updatedRentals;
}
