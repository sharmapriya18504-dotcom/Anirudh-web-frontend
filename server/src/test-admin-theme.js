import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && process.env[match[1]] == null) process.env[match[1]] = match[2].replace(/^"|"$/g, '');
  }
}
loadEnv('.env');
loadEnv('server/.env');

const base = 'http://127.0.0.1:3023';
const profile = path.join(os.tmpdir(), 'ak-admin-theme-profile');
fs.rmSync(profile, { recursive: true, force: true });
const report = {};

function launch() {
  return puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    userDataDir: profile,
    defaultViewport: { width: 1280, height: 800 },
    args: ['--no-sandbox', '--disable-gpu'],
  });
}

async function sample(page) {
  return page.evaluate(() => {
    const css = (selector) => {
      const node = document.querySelector(selector);
      return node ? getComputedStyle(node) : null;
    };
    const root = css('.admin-root');
    const card = css('.admin-card, .admin-login');
    const side = css('.admin-side');
    const input = css('input:not([type="checkbox"])');
    const stat = css('.admin-stat strong');
    const button = css('.btn-orange');
    const empty = css('.admin-empty');
    const modal = css('.admin-modal');
    const sw = document.querySelector('.admin-theme-switch');
    return {
      attr: document.documentElement.getAttribute('data-admin-theme'),
      rootAttr: document.querySelector('.admin-root')?.getAttribute('data-admin-theme') || '',
      stored: localStorage.getItem('ak_admin_theme'),
      publicStored: localStorage.getItem('theme'),
      publicAttr: document.documentElement.getAttribute('data-theme'),
      switchText: sw ? sw.getAttribute('aria-label') || '' : '',
      switchHeight: sw ? Math.round(sw.getBoundingClientRect().height) : 0,
      root: root?.backgroundColor || '',
      text: root?.color || '',
      card: card?.backgroundColor || '',
      side: side?.backgroundColor || '',
      inputBg: input?.backgroundColor || '',
      inputColor: input?.color || '',
      stat: stat?.color || '',
      button: button?.backgroundColor || '',
      buttonText: button?.color || '',
      empty: empty?.color || '',
      modal: modal?.backgroundColor || '',
      modalText: modal?.color || '',
    };
  });
}

async function openAdmin(page) {
  await page.goto(`${base}/admin`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.admin-theme-switch');
}

async function signIn(page) {
  await openAdmin(page);
  if (await page.$('.admin-heading')) return;
  await page.click('input[autocomplete="username"]', { clickCount: 3 });
  await page.type('input[autocomplete="username"]', process.env.ADMIN_EMAIL);
  await page.click('input[type="password"]', { clickCount: 3 });
  await page.type('input[type="password"]', process.env.ADMIN_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForSelector('.admin-heading');
}

async function clickNav(page, name) {
  await page.evaluate((label) => {
    const button = [...document.querySelectorAll('.admin-side button')].find((item) => item.textContent.trim() === label);
    button.click();
  }, name);
  await page.waitForFunction((label) => document.querySelector('.admin-heading')?.textContent === label, {}, name);
}

let browser;
try {
  browser = await launch();
  let page = await browser.newPage();
  await openAdmin(page);
  report.firstVisit = await sample(page);
  const publicBefore = report.firstVisit.publicStored;
  await page.click('.admin-theme-switch');
  await page.waitForFunction(() => document.documentElement.getAttribute('data-admin-theme') === 'light');
  report.selectedLight = await sample(page);
  report.publicUnchangedOnToggle = report.selectedLight.publicStored === publicBefore;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.admin-theme-switch');
  report.afterRefresh = await sample(page);

  await signIn(page);
  await clickNav(page, 'Services');
  await page.waitForSelector('.admin-table tbody tr');
  report.afterNavigate = await sample(page);
  report.serviceRows = await page.$$eval('.admin-table tbody tr', (rows) => rows.length);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Add').click());
  await page.waitForSelector('form.admin-form input');
  report.lightForm = await sample(page);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Cancel').click());
  await page.waitForFunction(() => !document.querySelector('form.admin-form'));
  await page.evaluate(() => [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Delete').click());
  await page.waitForSelector('.admin-modal');
  report.modal = await sample(page);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Cancel').click());
  await page.waitForFunction(() => !document.querySelector('.admin-modal'));
  report.rowsAfterCancel = await page.$$eval('.admin-table tbody tr', (rows) => rows.length);

  await page.setViewport({ width: 390, height: 844 });
  report.mobileLight = await page.evaluate(() => {
    const menu = getComputedStyle(document.querySelector('.admin-menu'));
    const side = getComputedStyle(document.querySelector('.admin-side'));
    const sw = document.querySelector('.admin-theme-switch').getBoundingClientRect();
    return {
      attr: document.documentElement.getAttribute('data-admin-theme'),
      menu: menu.display,
      side: side.display,
      switchHeight: Math.round(sw.height),
      root: getComputedStyle(document.querySelector('.admin-root')).backgroundColor,
      card: getComputedStyle(document.querySelector('.admin-card')).backgroundColor,
    };
  });
  await browser.close();
  browser = null;

  browser = await launch();
  page = await browser.newPage();
  await signIn(page);
  report.reopenedLight = await sample(page);

  await page.click('.admin-theme-switch');
  await page.waitForFunction(() => document.documentElement.getAttribute('data-admin-theme') === 'dark');
  report.selectedDark = await sample(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.admin-heading');
  report.darkAfterRefresh = await sample(page);
  await clickNav(page, 'Blog');
  report.darkAfterNavigate = await sample(page);
  await clickNav(page, 'Dashboard');
  await page.waitForSelector('.admin-stat strong');
  await page.setViewport({ width: 390, height: 844 });
  report.mobileDark = await page.evaluate(() => ({
    attr: document.documentElement.getAttribute('data-admin-theme'),
    menu: getComputedStyle(document.querySelector('.admin-menu')).display,
    side: getComputedStyle(document.querySelector('.admin-side')).display,
    root: getComputedStyle(document.querySelector('.admin-root')).backgroundColor,
    card: getComputedStyle(document.querySelector('.admin-card')).backgroundColor,
    stat: getComputedStyle(document.querySelector('.admin-stat strong') || document.body).color,
  }));
  await browser.close();
  browser = null;

  browser = await launch();
  page = await browser.newPage();
  await signIn(page);
  await page.waitForSelector('.admin-chart');
  report.reopenedDark = await sample(page);
  report.dashboardCharts = await page.evaluate(() => ({
    charts: document.querySelectorAll('.admin-chart').length,
    doughnut: Boolean(document.querySelector('.admin-doughnut svg')),
    bars: document.querySelectorAll('.admin-bars').length,
    line: Boolean(document.querySelector('.admin-line')),
    empty: document.body.innerText.includes('No data available yet'),
    untracked: document.body.innerText.includes('Visitor counts are not tracked.'),
    icon: Boolean(document.querySelector('.admin-theme-switch svg')),
  }));
  const labels = await page.$$eval('.admin-side .admin-nav button', (buttons) => buttons.map((button) => button.textContent.trim()));
  report.themeOnPages = [];
  for (const label of labels) {
    await clickNav(page, label);
    report.themeOnPages.push(await page.evaluate(() => {
      const sw = document.querySelector('.admin-theme-switch');
      return {
        page: document.querySelector('.admin-heading')?.textContent || '',
        switchPresent: Boolean(sw),
        label: sw?.getAttribute('aria-label') || '',
        stored: localStorage.getItem('ak_admin_theme'),
        attr: document.documentElement.getAttribute('data-admin-theme'),
      };
    }));
  }
  await page.goto(`${base}/admin?reset=not-a-token`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.admin-theme-switch');
  report.resetPageSwitch = await page.evaluate(() => ({
    present: Boolean(document.querySelector('.admin-theme-switch svg')),
    label: document.querySelector('.admin-theme-switch')?.getAttribute('aria-label') || '',
    heading: document.querySelector('h1')?.textContent || '',
  }));
  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  report.publicHome = await page.evaluate(() => ({
    adminAttr: document.documentElement.getAttribute('data-admin-theme'),
    publicAttr: document.documentElement.getAttribute('data-theme'),
    hasAdmin: Boolean(document.querySelector('.admin-root')),
  }));
} catch (error) {
  report.error = error.stack || error.message;
} finally {
  if (browser) await browser.close().catch(() => {});
  fs.rmSync(profile, { recursive: true, force: true });
}

console.log(JSON.stringify(report, null, 2));
