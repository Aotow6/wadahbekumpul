function buildSet(data, startAt = 2) {
  const keys = Object.keys(data);
  return {
    sql: keys.map((k, i) => `${k} = $${i + startAt}`).join(', '),
    values: keys.map((k) => data[k]),
  };
}

module.exports = { buildSet };
