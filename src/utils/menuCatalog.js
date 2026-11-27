export const MENU_ITEMS_KEY = 'wadah.menuItems';

export const initialMenuItems = [
  { id: 1, name: 'Kopi Susu Gula Aren', price: 20000, category: 'Kopi', hpp: 7650 },
  { id: 2, name: 'Americano', price: 16000, category: 'Kopi', hpp: 4100 },
  { id: 3, name: 'Latte', price: 22000, category: 'Kopi', hpp: 8900 },
  { id: 4, name: 'Matcha Latte', price: 24000, category: 'Non-kopi', hpp: 10200 },
  { id: 5, name: 'Cokelat Dingin', price: 20000, category: 'Non-kopi', hpp: 8400 },
  { id: 6, name: 'Teh Lemon', price: 14000, category: 'Non-kopi', hpp: 3300 },
  { id: 7, name: 'Roti Bakar Cokelat', price: 18000, category: 'Makanan', hpp: null },
  { id: 8, name: 'Kentang Goreng', price: 16000, category: 'Makanan', hpp: null },
  { id: 9, name: 'Pisang Goreng Keju', price: 15000, category: 'Makanan', hpp: null },
];

export function readMenuItems() {
  const savedItems = localStorage.getItem(MENU_ITEMS_KEY);
  return savedItems === null ? initialMenuItems : JSON.parse(savedItems);
}

export function saveMenuItems(items) {
  localStorage.setItem(MENU_ITEMS_KEY, JSON.stringify(items));
}
