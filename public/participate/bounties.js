export const api = 'https://grokagora-research.onrender.com/api/participate';
export const token = '0x4fBA23FDd30f707C515Ea23630bE452616B7360B';

export function openBounties(result) {
  if (result.chain !== 4663 || result.token?.toLowerCase() !== token.toLowerCase() || !result.symbol) {
    throw new Error('Unexpected token.');
  }
  const calls = result.bounties === undefined ? [result.bounty].filter(Boolean) : result.bounties;
  if (!Array.isArray(calls)) throw new Error('Invalid bounty list.');
  const ids = new Set();
  for (const call of calls) {
    if (typeof call.id !== 'string' || !/^[0-9a-f]{24}$/.test(call.id) || ids.has(call.id) ||
        typeof call.title !== 'string' || call.title.trim().length < 3 || call.title.length > 120 ||
        typeof call.terms !== 'string' || !call.terms.trim() || !Number.isSafeInteger(call.closes) ||
        typeof call.amount !== 'string' || !/^\d{1,10}(\.\d{1,18})?$/.test(call.amount) || !(Number(call.amount) > 0)) {
      throw new Error('Invalid bounty terms.');
    }
    ids.add(call.id);
  }
  const now = Math.floor(Date.now() / 1000);
  return calls.filter(call => call.closes > now);
}
