import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const pricesFile = new URL('prices.json', root);
const tariffLabels = {
  infant: 'До 1 года',
  preschool: 'От 1 года до 6 лет',
  school: 'От 7 до 14 лет',
  teen: 'От 15 до 16 лет'
};
const tariffIds = Object.keys(tariffLabels);
const maxVisits = 10;
const priceMarker = '/*__TARIFF_AMOUNTS__*/';

function validatePrices(prices) {
  if (!prices || typeof prices !== 'object' || Array.isArray(prices)
      || Object.keys(prices).length !== tariffIds.length
      || !tariffIds.every(id => Object.hasOwn(prices, id))) {
    throw new Error('В prices.json должны быть ровно четыре тарифа: infant, preschool, school и teen.');
  }

  for (const id of tariffIds) {
    const price = prices[id];
    if (!Number.isSafeInteger(price) || price <= 0 || !Number.isSafeInteger(price * maxVisits)) {
      throw new Error(`«${tariffLabels[id]}»: укажите положительную целую сумму в рублях в допустимом диапазоне.`);
    }
  }
}

function readInputPrices(values) {
  if (values.length !== tariffIds.length) {
    throw new Error('Укажите четыре суммы в порядке возрастных категорий.');
  }

  return Object.fromEntries(tariffIds.map((id, index) => {
    const value = values[index];
    if (!/^[1-9][0-9]*$/.test(value)) {
      throw new Error(`«${tariffLabels[id]}»: введите целое число больше нуля, только цифрами.`);
    }
    return [id, Number(value)];
  }));
}

function copyAssets(source, destination) {
  mkdirSync(destination, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const name = encodeURIComponent(entry.name);
    if (entry.isDirectory()) {
      copyAssets(new URL(name + '/', source), new URL(name + '/', destination));
    } else {
      writeFileSync(new URL(name, destination), readFileSync(new URL(name, source)));
    }
  }
}

try {
  const [command, ...values] = process.argv.slice(2);
  if (command !== undefined && command !== '--update') {
    throw new Error('Допустимые команды: node scripts/build.mjs или node scripts/build.mjs --update <4 суммы>.');
  }

  const prices = command === '--update'
    ? readInputPrices(values)
    : JSON.parse(readFileSync(pricesFile, 'utf8'));
  validatePrices(prices);

  const template = readFileSync(new URL('index.template.html', root), 'utf8');
  if (template.split(priceMarker).length !== 2) {
    throw new Error('В шаблоне должна быть ровно одна точка подстановки тарифов.');
  }

  const output = new URL('dist/', root);
  mkdirSync(output, { recursive: true });
  copyAssets(new URL('assets/', root), new URL('assets/', output));
  writeFileSync(new URL('index.html', output), template.replace(priceMarker, JSON.stringify(prices)));
  if (command === '--update') {
    writeFileSync(pricesFile, JSON.stringify(prices, null, 2) + '\n');
  }
  console.log('Сборка готова: dist/index.html');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
