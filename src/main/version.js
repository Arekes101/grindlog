/** Returns 1 if version a is newer than b, -1 if it is older and 0 if they are equal. */
function compareVersions(a, b) {
  const parts = (version) =>
    String(version || '')
      .replace(/^v/i, '')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const [left, right] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] || 0) - (right[i] || 0);
    if (difference) return Math.sign(difference);
  }
  return 0;
}

module.exports = { compareVersions };
