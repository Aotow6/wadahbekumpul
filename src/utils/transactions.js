import { getTodayDate } from './dates';

export const TRANSACTIONS_KEY = 'wadah.transactions';

const today = getTodayDate();

export const initialTransactions = [
  { id: 'T-0092', date: today, time: '14.28', staff: 'Rani', items: '2× Kopi Susu Gula Aren, 1× Roti Bakar', method: 'QRIS', total: 62000, status: 'Berhasil' },
  { id: 'T-0091', date: today, time: '14.11', staff: 'Bagas', items: '1× Matcha Latte', method: 'Tunai', total: 24000, status: 'Berhasil' },
  { id: 'T-0090', date: today, time: '13.47', staff: 'Rani', items: '1× Americano, 1× Kentang Goreng', method: 'QRIS', total: 32000, status: 'Berhasil' },
  { id: 'T-0089', date: today, time: '13.20', staff: 'Nadine', items: '3× Teh Lemon', method: 'Tunai', total: 42000, status: 'Dibatalkan' },
  { id: 'T-0088', date: today, time: '12.55', staff: 'Bagas', items: '1× Cokelat Dingin, 1× Pisang Goreng Keju', method: 'QRIS', total: 35000, status: 'Berhasil' },
  { id: 'T-0087', date: today, time: '12.30', staff: 'Rani', items: '2× Latte', method: 'Tunai', total: 44000, status: 'Dibatalkan' },
];

export function readTransactions() {
  const savedTransactions = localStorage.getItem(TRANSACTIONS_KEY);
  return savedTransactions === null ? initialTransactions : JSON.parse(savedTransactions);
}

export function saveTransactions(transactions) {
  localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(transactions));
}

export function createTransaction({ staff, lines, method, total }) {
  const transactions = readTransactions();
  const latestId = transactions.reduce((maxId, transaction) => Math.max(maxId, Number(transaction.id.replace('T-', '')) || 0), 0);
  const now = new Date();
  const date = getTodayDate();
  const time = `${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}`;
  const items = lines.map((line) => {
    const modifiers = line.modifiers.map((modifier) => `${modifier.label}${modifier.quantity > 1 ? ` ×${modifier.quantity}` : ''}`).join(', ');
    return `${line.qty}× ${line.name}${modifiers ? ` (${modifiers})` : ''}`;
  }).join(', ');
  const transaction = {
    id: `T-${String(latestId + 1).padStart(4, '0')}`,
    date,
    time,
    staff,
    items,
    lineItems: lines,
    method,
    total,
    status: 'Berhasil',
  };
  const updatedTransactions = [transaction, ...transactions];
  saveTransactions(updatedTransactions);
  return transaction;
}
