// Peta satuan dari layanan AI ke satuan baku di database (gram, ml, pcs)
const UNIT_RULES = {
  l: ['ml', 1000], lt: ['ml', 1000], liter: ['ml', 1000], ml: ['ml', 1],
  kg: ['gram', 1000], kilo: ['gram', 1000], g: ['gram', 1], gr: ['gram', 1], gram: ['gram', 1],
  pcs: ['pcs', 1], pc: ['pcs', 1], buah: ['pcs', 1], biji: ['pcs', 1], butir: ['pcs', 1],
};

export function toBaseUnit(unit, contentPerPackage) {
  const rule = UNIT_RULES[String(unit || '').trim().toLowerCase()];
  const content = Number(contentPerPackage);
  if (!rule || !(content > 0)) return null;
  return { unit: rule[0], packSize: content * rule[1] };
}
