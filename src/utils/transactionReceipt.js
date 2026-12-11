export function mapTransactionReceipt(transaction) {
  const items = transaction.items.map((item) => {
    const quantity = Number(item.qty);
    const addons = item.addons.map((addon) => ({
      label: addon.name,
      quantity: Number(addon.qty) / quantity,
    }));
    const addonUnitPrice = item.addons.reduce(
      (sum, addon) => sum + (Number(addon.unit_price) * Number(addon.qty)) / quantity,
      0,
    );
    const modifiers = item.note ? [...addons, { label: item.note, quantity: 1 }] : addons;
    const unitPrice = Number(item.unit_price) + addonUnitPrice;

    return {
      name: item.menu_name,
      qty: quantity,
      modifiers,
      unitPrice,
      total: unitPrice * quantity,
    };
  });

  return {
    code: transaction.code,
    occurredAt: transaction.occurred_at,
    staff: transaction.staff_name,
    paymentMethod: transaction.payment_method,
    status: transaction.status === 'BATAL' ? 'Dibatalkan' : 'Berhasil',
    items,
    total: Number(transaction.total_amount),
  };
}
