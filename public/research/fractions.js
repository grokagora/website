const parameter = document.querySelector('#parameter');
const equation = document.querySelector('#identity');
const sum = document.querySelector('#numerators');

function showIdentity() {
  const t = parameter.valueAsNumber;
  const p = 15 * t + 7;
  const a = 2 * t + 1;
  document.querySelector('#term').textContent = t;
  equation.textContent = `4/${p} = 1/${4 * p} + 1/${4 * p * a} + 1/${2 * a}`;
  sum.textContent = `With ${4 * p * a} as the common denominator, the numerators add up to ${a} + 1 + ${2 * p} = ${16 * a}.`;
}

parameter.addEventListener('input', showIdentity);
showIdentity();
