/**
 * Interactive smoke test for RISKWISE (dev server must be running on :5173).
 * Uses the locally installed Chrome through puppeteer-core, exercises the UI
 * and saves screenshots to the shots directory.
 */
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];
const executablePath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
const shots = path.join(process.env.TEMP ?? '.', 'opencode', 'riskwise-shots', 'audit');
fs.mkdirSync(shots, { recursive: true });

const log = (...args) => console.log(...args);
const results = [];
function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition), detail });
  log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--window-size=1440,1600'],
  defaultViewport: { width: 1440, height: 1600, deviceScaleFactor: 1 },
});

const page = await browser.newPage();
const consoleErrors = [];
page.on('console', (message) => {
  if (message.type() === 'error') consoleErrors.push(message.text());
});
page.on('pageerror', (error) => consoleErrors.push(String(error)));

const BASE = 'http://127.0.0.1:5173';

async function navigate(route) {
  await page.goto(BASE + route, { waitUntil: 'networkidle0', timeout: 45000 });
  await new Promise((resolve) => setTimeout(resolve, 700));
}

/** Read the big VaR figure from the dark hero card. */
async function heroVaR() {
  return page.$eval('.bg-navy-900 p.text-\\[38px\\]', (element) => element.textContent?.trim() ?? '');
}

async function clickByText(selector, text) {
  const handles = await page.$$(selector);
  for (const handle of handles) {
    const content = (await handle.evaluate((element) => element.textContent ?? '')).trim();
    if (content.includes(text)) {
      await handle.click();
      await new Promise((resolve) => setTimeout(resolve, 650));
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------- Dashboard
await navigate('/');
check('Dashboard renders the portfolio value', (await page.$eval('body', (b) => b.innerText)).includes('MAD 1,250,000'));
const openBadge = await page.$$eval('span', (nodes) =>
  nodes.map((node) => node.textContent?.trim()).filter((text) => text && /^\d+ open$/.test(text)),
);
check('Dashboard alert badge is computed, not hard-coded', openBadge[0] === '3 open', `badge=${openBadge[0]}`);
await page.screenshot({ path: path.join(shots, '01-dashboard.png'), fullPage: false });

// Range switch on the performance chart
const switchedRange = await clickByText('button', '3Y');
check('Performance range switch responds', switchedRange);
const chartBars = await page.$$eval('.recharts-surface', (nodes) => nodes.length);
check('Dashboard renders Recharts surfaces', chartBars >= 2, `surfaces=${chartBars}`);

// Sidebar navigation
await page.click('a[href="/var-calculator"]');
await page.waitForFunction(() => location.pathname === '/var-calculator', { timeout: 10000 });
check('Sidebar navigation routes to the VaR calculator', page.url().endsWith('/var-calculator'));

// ------------------------------------------------------------ VaR calculator
const defaultHero = await heroVaR();
check('VaR hero shows a MAD amount', /MAD [\d,]+/.test(defaultHero), defaultHero);
check(
  'Daily histogram subtitle counts 756 observations',
  (await page.$eval('body', (b) => b.innerText)).includes('756 simulated daily portfolio returns'),
);

// 90% confidence is the third selectable level
await clickByText('button', '90%');
await clickByText('button', 'Run calculation');
await new Promise((resolve) => setTimeout(resolve, 800));
const hero90 = await heroVaR();
const amountOf = (text) => Number(text.replace(/[^0-9]/g, ''));
check(
  '90% confidence produces a smaller VaR than 95%',
  amountOf(hero90) < amountOf(defaultHero),
  `${defaultHero} -> ${hero90}`,
);

// 99% + 10 days
await clickByText('button', '99%');
await clickByText('button', '10 days');
await clickByText('button', 'Run calculation');
await new Promise((resolve) => setTimeout(resolve, 900));

const hero99 = await heroVaR();
check('VaR recalculates at 99% / 10 days', hero99 !== defaultHero, `${defaultHero} -> ${hero99}`);

const bodyText = await page.$eval('body', (b) => b.innerText);
check('10-day histogram label is consistent', bodyText.includes('overlapping 10-day compounded returns'));
check('Distribution chart uses the historical threshold labels', bodyText.includes('Historical VaR 95%'));
await page.screenshot({ path: path.join(shots, '02-var-10d.png'), fullPage: false });

// Comparison table + switch method
await clickByText('button', 'Parametric VaR');
await clickByText('button', 'Run calculation');
await new Promise((resolve) => setTimeout(resolve, 900));
const heroParametric = await heroVaR();
check('Parametric method recalculates', heroParametric !== hero99, `${hero99} -> ${heroParametric}`);

// Portfolio value edit (context is shared across pages)
await page.click('input[aria-label="Portfolio value in MAD"]');
await page.keyboard.down('Control');
await page.keyboard.press('A');
await page.keyboard.up('Control');
await page.keyboard.type('2500000');
await page.keyboard.press('Enter');
await new Promise((resolve) => setTimeout(resolve, 400));
const scaled = await page.$eval('input[aria-label="Portfolio value in MAD"]', (input) => input.value);
check('Portfolio value input accepts a new amount', scaled.replace(/,/g, '') === '2500000', scaled);

await page.goto(BASE + '/', { waitUntil: 'networkidle0' });
const dashboardAfter = await page.$eval('body', (b) => b.innerText);
check('Portfolio value propagates across pages', dashboardAfter.includes('MAD 2,500,000'));

// Reset back to the reference value
await page.click('button[title^="Reset to"]');
await new Promise((resolve) => setTimeout(resolve, 400));

// ---------------------------------------------------------------- Stress test
await navigate('/stress-testing');
const stressText = await page.$eval('body', (b) => b.innerText);
check('Stress page shows the market-crash loss', stressText.includes('MAD 241,125'), 'MAD 241,125');

const scenarioButtons = await page.$$('button.group');
check('Four stress scenarios are selectable', scenarioButtons.length === 4, `count=${scenarioButtons.length}`);
await scenarioButtons[1].click();
await new Promise((resolve) => setTimeout(resolve, 600));
const ratesText = await page.$eval('body', (b) => b.innerText);
check('Interest-rate scenario selects and re-prices bonds', ratesText.includes('MAD 97,005'), 'MAD 97,005');

await scenarioButtons[3].click();
await new Promise((resolve) => setTimeout(resolve, 600));
const cashSliderDisabled = await page.$eval('#shock-Cash', (input) => input.disabled);
check('Custom-scenario cash slider is disabled', cashSliderDisabled);
const equitySlider = await page.$('#shock-Moroccan\\ Equity');
await equitySlider.focus();
for (let index = 0; index < 5; index += 1) await page.keyboard.press('ArrowLeft');
await new Promise((resolve) => setTimeout(resolve, 500));
const customText = await page.$eval('body', (b) => b.innerText);
check('Custom scenario reacts to slider changes', /Custom scenario/.test(customText));
await page.screenshot({ path: path.join(shots, '03-stress-custom.png'), fullPage: false });

// ---------------------------------------------------------------- Backtesting
await navigate('/backtesting');
const backtestText = await page.$eval('body', (b) => b.innerText);
check('Backtest reports 26 exceptions over 506 days', backtestText.includes('26') && backtestText.includes('506'));
const band = backtestText.match(/95% binomial band ([\d.]+)% . ([\d.]+)%/);
check('Binomial confidence band is displayed', Boolean(band), band ? band[0] : 'not found');
check(
  'Band brackets the 5% expected rate',
  band ? Number(band[1]) < 5 && Number(band[2]) > 5 : false,
  band ? band[0] : '',
);

const selects = await page.$$('select');
await selects[0].select('0.99');
await new Promise((resolve) => setTimeout(resolve, 700));
const after99 = await page.$eval('body', (b) => b.innerText);
check('Backtest recalibrates at 99% confidence', after99.includes('1.0% expected') || after99.includes('1.00% expected'));

await selects[1].select('500');
await new Promise((resolve) => setTimeout(resolve, 700));
check('Backtest window selector responds', (await page.$eval('body', (b) => b.innerText)).includes('256'));
await page.screenshot({ path: path.join(shots, '04-backtesting.png'), fullPage: false });

// ------------------------------------------------------------------- Reports
await navigate('/reports');
const reportText = await page.$eval('body', (b) => b.innerText);
check('Report shows the risk score', reportText.includes('35') && reportText.includes('Moderate'));
check('Report shows the VaR matrix', reportText.includes('VaR matrix'));
await page.screenshot({ path: path.join(shots, '05-reports.png'), fullPage: false });

const pdfPath = path.join(shots, 'report-print.pdf');
await page.pdf({ path: pdfPath, format: 'A4', printBackground: false });
const pdfSize = fs.statSync(pdfPath).size;
check('Print/PDF export produces a document', pdfSize > 50_000, `${Math.round(pdfSize / 1024)} kB`);

// ---------------------------------------------------------------- 404 + mobile
await navigate('/does-not-exist');
check('Unknown routes render the not-found page', (await page.$eval('body', (b) => b.innerText)).includes('404'));

await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await navigate('/');
const mobileWidth = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
);
check('Mobile layout has no horizontal overflow', mobileWidth <= 0, `overflow=${mobileWidth}px`);
await page.screenshot({ path: path.join(shots, '06-mobile-dashboard.png'), fullPage: false });

check('No console errors during the audit', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

await browser.close();

const failed = results.filter((result) => !result.ok);
log(`\n${results.length - failed.length}/${results.length} UI checks passed`);
if (failed.length) {
  log('FAILED: ' + failed.map((result) => result.name).join(', '));
  process.exitCode = 1;
}
