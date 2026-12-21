// FTS-022: extract reviewed results, never derive expectations from production.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const seeds = [17, 421, 2026];

function order(n, seed) {
  const ids = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i; i--) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const j = Math.floor((i + 1) * seed / 4294967296);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

if (require.main === module) {
  const input = fs.readFileSync(process.argv[2]);
  assert.equal(require('node:crypto').createHash('sha256').update(input).digest('hex'),
    '14a73ebc4a13d95e661e44b4640507e432c4266ff29cc3a32e7732a20289c106');
  const rows = input.toString().trim().split('\n').slice(1).map(line => line.split(','));
  const fixtures = [];
  for (let i = 0; i < rows.length; i += 21) {
    const group = rows.slice(i, i + 21);
    const tie = group.find(r => r[1] === 'Tie');
    // Lossless for these comparisons: verify seed symmetry and paired FIFO equality first.
    for (const seed of seeds) {
      for (const policy of ['Tie', 'ALG-01']) {
        const r = group.find(v => +v[2] === seed && v[1] === policy);
        assert.equal(r[0], tie[0]);
        assert.deepEqual(r.slice(3, 19), tie.slice(3, 19));
        assert.equal(r[26], order(+r[4], seed).join('|'));
        if (policy === 'Tie') assert.deepEqual(r.slice(19, 26), tie.slice(19, 26));
      }
    }
    fixtures.push([tie[0], ...tie.slice(3, 7).map(Number), tie[23], tie[24].split('|').map(Number),
      tie[25].split('|').map(Number), tie.slice(9, 19).map(Number), tie[19], +tie[20], +tie[21]]);
  }
  assert.equal(fixtures.length, 403);
  fs.writeFileSync(path.join(__dirname, 'rotation-reference.json'),
    '[\n' + fixtures.map(f => JSON.stringify(f)).join(',\n') + '\n]\n');
}
module.exports = { seeds, order };
