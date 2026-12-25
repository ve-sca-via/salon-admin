/**
 * Responsive check: opens every admin screen (and its dialogs) on phone, tablet
 * and desktop sizes and fails if anything leaves the display.
 *
 *   npm run test:responsive                      all screens, all sizes
 *   npm run test:responsive -- --only=users,salons
 *   npm run test:responsive -- --sizes=360,1280
 *   npm run test:responsive -- --shots=DIR       also save a screenshot of each
 *
 * The API is mocked (fixtures.mjs) and every other request is blocked, so this
 * never touches a real backend. Rules it enforces: docs/RESPONSIVE_GUIDE.md.
 */
import { mkdirSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { build, preview } from 'vite';
import { mockResponse } from './fixtures.mjs';

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
const only = arg('only')?.split(',');
const shots = arg('shots');
const wantedSizes = arg('sizes')?.split(',');

const SIZES = [
  { name: '320', width: 320, height: 568 }, // smallest phone still in use
  { name: '360', width: 360, height: 740 }, // most budget Android phones
  { name: '390', width: 390, height: 844 }, // iPhone 12-16
  { name: '430', width: 430, height: 932 }, // large phones
  { name: 'landscape', width: 844, height: 390 },
  { name: '768', width: 768, height: 1024 }, // small tablet
  { name: '1024', width: 1024, height: 768, desktop: true }, // first desktop size
  { name: '1280', width: 1280, height: 800, desktop: true },
  { name: '1440', width: 1440, height: 900, desktop: true },
].filter((s) => !wantedSizes || wantedSizes.includes(s.name));

const click = (role, name, nth = 0) => (page) => page.getByRole(role, { name }).nth(nth).click();
const button = (name, nth) => click('button', name, nth);
// Clicked in its corner, which is padding: the middle of a row may be a link.
const row = (nth = 0) => (page) => page.locator('tbody tr[tabindex]').nth(nth).click({ position: { x: 4, y: 4 } });
const menu = (label, nth = 0) => async (page) => {
  await page.getByTitle('More actions').nth(nth).click();
  if (label) await page.getByRole('menuitem', { name: label }).first().click();
};
/** Run several steps in a row, e.g. open a dialog and then its confirmation. */
const steps = (...actions) => async (page) => {
  for (const action of actions) await action(page);
};

/**
 * `content` is the first piece of real information on the screen. On phones it
 * must start within the first 60% of the display, not below a wall of cards.
 */
const SCREENS = [
  { name: 'login', path: '/login', signedOut: true },
  { name: 'dashboard', path: '/', content: 'main li', mobileOnly: ['drawer'], open: {
    drawer: button('Open menu'), account: button(/Priyanka/) } },
  { name: 'activity', path: '/activity', content: 'main li' },
  { name: 'pending-salons', path: '/pending-salons', content: 'tbody tr', open: {
    review: row(),
    reject: steps(row(), button('Reject')),
    approve: steps(row(), button(/^Approve/)) } },
  { name: 'salons', path: '/salons', content: 'tbody tr', open: {
    menu: menu(), confirm: menu(/Deactivate/), reminder: steps(
      (page) => page.getByTitle('More actions').nth(1).click(),
      click('menuitem', /Payment Reminder/),
    ) } },
  { name: 'salon-detail', path: '/salons/salon-0', content: 'main h1', open: { menu: menu() } },
  { name: 'users', path: '/users', content: 'tbody tr', open: {
    edit: menu('Edit'), create: button(/^Create/), menu: menu(), delete: menu('Delete', 1) } },
  { name: 'rm-management', path: '/rm-management', content: 'tbody tr', open: {
    edit: menu('Edit'), move: menu('Move salons') } },
  { name: 'rm-detail', path: '/rm-management/rm-0', content: 'main h1' },
  { name: 'appointments', path: '/appointments', content: 'tbody tr', open: {
    view: row(),
    'wrong-dates': async (page) => {
      await page.getByLabel('From').fill('2026-12-20');
      await page.getByLabel('To', { exact: true }).fill('2026-12-01');
    } } },
  { name: 'career-applications', path: '/career-applications', content: 'tbody tr', open: {
    view: row(), update: menu('Update status') } },
  { name: 'partner-requests', path: '/partner-requests', content: 'tbody tr', open: {
    view: row(), update: menu('Update status') } },
  { name: 'services', path: '/services', content: 'tbody tr', open: {
    subcategories: button(/Subcategories/), create: button(/Add Category/), menu: menu(), confirm: menu('Delete') } },
  { name: 'products', path: '/products', content: 'tbody tr', open: {
    create: button(/Add Product/), edit: row(), stock: button(/in stock/),
    menu: menu(), confirm: menu('Deactivate') } },
  { name: 'product-orders', path: '/product-orders', content: 'tbody tr', open: {
    view: row(), shipped: row(1), refund: row(3),
    cancel: steps(
      row(),
      (page) => page.getByLabel('Update Order Status').selectOption('cancelled'),
      button('Update Status'),
    ),
    delivered: steps(
      row(1),
      (page) => page.getByLabel('Update Order Status').selectOption('delivered'),
      button('Update Status'),
    ) } },
  { name: 'coupons', path: '/coupons', content: 'tbody tr', open: { create: button(/Add Coupon/), edit: row(), menu: menu(), confirm: menu('Deactivate') } },
  { name: 'banners', path: '/banners', content: 'main li', open: {
    create: button(/Add Banner/), 'edit-shop': button('Edit', 1), delete: menu('Delete') } },
  { name: 'shop', path: '/shop', content: 'main li', open: {
    create: button(/Add Category/), edit: button('Edit', 1), menu: menu() } },
  { name: 'shop-collections', path: '/shop?tab=collections', content: 'main li', open: {
    create: button(/Add Collection/), edit: button('Edit'), menu: menu() } },
  { name: 'notifications', path: '/notifications', content: '[data-testid=campaign-row]', open: {
    create: button(/New notification/), test: button('Test'), schedule: menu('Schedule') } },
  { name: 'blog', path: '/blog', content: 'tbody tr', open: { menu: menu(), confirm: menu('Archive') } },
  { name: 'blog-new', path: '/blog/new', content: 'main input' },
  { name: 'blog-editor', path: '/blog/post-1/edit', open: { preview: click('tab', 'Preview'), seo: click('tab', /SEO/) } },
  { name: 'system-config', path: '/system-config', content: 'main h3', open: {
    menu: menu(), edit: button('Edit'), create: button(/Add setting/), delete: menu('Delete'),
    confirm: steps(button('Edit'), (page) => page.getByLabel('Value *').fill('12'), button('Save Changes')) } },
  { name: 'feature-flags', path: '/feature-flags', content: 'main h3', open: { confirm: button('Disabled') } },
  { name: 'not-found', path: '/nope' },
].filter((s) => !only || only.includes(s.name));

/** Runs in the page. Returns a list of problems. */
const inspect = ({ desktop, content }) => {
  const problems = [];
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const label = (el) => {
    const text = (el.innerText || el.value || el.title || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return `<${el.tagName.toLowerCase()}> "${text}"`;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && el.checkVisibility({ visibilityProperty: true, opacityProperty: false });
  };
  const scrollsX = (el) => /auto|scroll/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth;
  const inScroller = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) if (scrollsX(p)) return true;
    return false;
  };

  if (document.documentElement.scrollWidth > vw) {
    problems.push(`page scrolls sideways (${document.documentElement.scrollWidth}px wide on ${vw}px)`);
  }

  const reported = [];
  const under = (el) => reported.some((r) => r.contains(el));
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    if (!visible(el) || under(el) || el.closest('.sr-only, .Toastify, option, [data-decorative]')) continue;
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);

    if ((r.right > vw + 1 || r.left < -1) && !inScroller(el)) {
      problems.push(`leaves the display: ${label(el)} (${Math.round(r.left)}..${Math.round(r.right)} of ${vw})`);
      reported.push(el);
      continue;
    }
    // Text cut off with no ellipsis and no way to scroll to it.
    if (/hidden|clip/.test(style.overflowX) && style.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 2
      && !/INPUT|SELECT|TEXTAREA/.test(el.tagName)) {
      problems.push(`cut off: ${label(el)} (${el.scrollWidth} in ${el.clientWidth})`);
      reported.push(el);
      continue;
    }
    // Content spilling out of its own box and over its neighbours.
    if (style.overflowX === 'visible' && style.display !== 'inline' && el.clientWidth > 0
      && el.scrollWidth > el.clientWidth + 4 && !inScroller(el)) {
      problems.push(`spills out of its box: ${label(el)} (${el.scrollWidth} in ${el.clientWidth})`);
      reported.push(el);
      continue;
    }
    if (desktop) continue;
    if (el.tagName === 'BUTTON' && (r.height < 32 || r.width < 28)) {
      problems.push(`too small to tap: ${label(el)} ${el.title} (${Math.round(r.width)}x${Math.round(r.height)})`);
    }
    if (/INPUT|SELECT|TEXTAREA/.test(el.tagName) && !/checkbox|radio|file/.test(el.type) && parseFloat(style.fontSize) < 16) {
      problems.push(`iPhone will zoom in on focus (font under 16px): ${label(el)} ${el.placeholder || ''}`);
    }
    if (el.tagName === 'TABLE' || el.tagName === 'UL' || el.tagName === 'DIV') {
      if (scrollsX(el) && !el.closest('[data-scroll-x]')) problems.push(`sideways scrolling area: ${label(el)}`);
    }
  }

  // A list must show the record, its status and its actions without sideways scrolling.
  if (desktop) {
    for (const table of document.querySelectorAll('main table')) {
      const heads = [...table.querySelectorAll(':scope > thead th')];
      const actions = heads.find((th) => th.innerText.trim().toLowerCase() === 'actions');
      if (!actions) continue;
      const { left, right } = actions.getBoundingClientRect();
      if (right > vw + 1) problems.push('table actions are out of view');
      for (const th of [heads[0], ...heads.filter((h) => /status/i.test(h.innerText))]) {
        const r = th.getBoundingClientRect();
        if (r.right > left + 1) problems.push(`table column "${th.innerText}" is ${Math.round(r.right - left)}px behind the actions`);
      }
    }
  }

  // A dialog must fit the display, with its title and buttons reachable.
  for (const dialog of document.querySelectorAll('[role=dialog]')) {
    const r = dialog.getBoundingClientRect();
    if (r.top < -1 || r.bottom > vh + 1) problems.push(`dialog is taller than the display (${Math.round(r.top)}..${Math.round(r.bottom)} of ${vh})`);
  }

  if (content && !desktop && vh > vw) {
    const el = [...document.querySelectorAll(content)].find(visible);
    if (!el) problems.push('main content not found');
    else {
      const start = Math.round((el.getBoundingClientRect().top / vh) * 100);
      if (start > 60) problems.push(`main content starts ${start}% down the display (limit 60%)`);
    }
  }
  return problems;
};

const jwt = (() => {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const iat = Math.floor(Date.now() / 1000);
  return `${enc({ alg: 'none' })}.${enc({ sub: 'me', iat, exp: iat + 86_400 })}.x`;
})();

// The real production build, kept out of dist/.
const outDir = 'node_modules/.cache/responsive-build';
await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } });
const server = await preview({ logLevel: 'error', build: { outDir }, preview: { port: 5199, strictPort: false } });
const origin = `http://localhost:${server.httpServer.address().port}`;
const browser = await chromium.launch();
if (shots) mkdirSync(shots, { recursive: true });

const newContext = async (size, screen) => {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    isMobile: !size.desktop,
    hasTouch: !size.desktop,
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    reducedMotion: 'reduce',
  });
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin || url.protocol === 'data:' || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return route.continue();
    if (!url.pathname.startsWith('/api/')) return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const json = mockResponse(url.pathname);
    if (json === undefined) unmocked.add(url.pathname);
    return route.fulfill({ status: json === undefined ? 404 : 200, headers, json: json ?? { detail: 'not mocked' } });
  });
  if (!screen.signedOut) {
    await context.addInitScript((token) => {
      localStorage.setItem('access_token', token);
      localStorage.setItem('refresh_token', token);
      localStorage.setItem('lastActivityAt', String(Date.now()));
    }, jwt);
  }
  return context;
};

const unmocked = new Set();
const failures = [];
let checked = 0;

/** One screen on every size of a group: opened once, then measured at each size. */
const runOne = async ({ sizes, screen }) => {
  const context = await newContext(sizes[0], screen);
  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  page.on('pageerror', (e) => failures.push(`${screen.name} @${sizes[0].name}: script error: ${e.message}`));

  const load = async () => {
    await page.setViewportSize(sizes[0]);
    await page.goto(origin + screen.path);
    if (screen.content) await page.locator(screen.content).first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    // Late data still loading behind the first content.
    await page.waitForFunction(() => !document.querySelector('.animate-pulse, .animate-spin'));
  };
  const check = async (state, content) => {
    for (const size of sizes) {
      await page.setViewportSize(size);
      await page.waitForTimeout(200);
      const problems = await page.evaluate(inspect, { desktop: Boolean(size.desktop), content });
      checked += 1;
      const where = `${screen.name}${state ? `/${state}` : ''} @${size.name}`;
      for (const problem of new Set(problems)) failures.push(`${where}: ${problem}`);
      if (shots) {
        await page.screenshot({ path: join(shots, `${screen.name}${state ? `-${state}` : ''}@${size.name}.png`), fullPage: !state });
      }
    }
  };

  try {
    await load();
    await check('', screen.content);
    for (const [state, open] of Object.entries(screen.open || {})) {
      if (sizes[0].desktop && screen.mobileOnly?.includes(state)) continue;
      try {
        await load();
        await open(page);
        await check(state);
      } catch (e) {
        failures.push(`${screen.name}/${state} @${sizes[0].name}: could not open: ${e.message.split('\n')[0]}`);
      }
    }
  } catch (e) {
    failures.push(`${screen.name} @${sizes[0].name}: did not load: ${e.message.split('\n')[0]}`);
  } finally {
    await context.close();
  }
};

const groups = [SIZES.filter((s) => !s.desktop), SIZES.filter((s) => s.desktop)].filter((g) => g.length);
const queue = SCREENS.flatMap((screen) => groups.map((sizes) => ({ sizes, screen })));
const workers = Math.max(2, Math.min(8, Math.floor(cpus().length * 0.65)));
await Promise.all(Array.from({ length: workers }, async () => {
  while (queue.length) await runOne(queue.shift());
}));

/** The phone menu must open, and get out of the way by every route. */
const checkDrawer = async () => {
  const context = await newContext({ width: 360, height: 740 }, {});
  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  const drawer = page.locator('#admin-sidebar');
  const open = async () => {
    await page.getByRole('button', { name: 'Open menu' }).click();
    await drawer.waitFor({ state: 'visible' });
  };
  const closed = () => drawer.waitFor({ state: 'hidden' });
  try {
    await page.goto(origin);
    await closed();
    await open();
    await page.keyboard.press('Escape');
    await closed();
    await open();
    await page.getByRole('button', { name: 'Close menu' }).click();
    await closed();
    await open();
    await page.touchscreen.tap(340, 500); // the dimmed page beside the drawer
    await closed();
    await open();
    await drawer.getByRole('link', { name: 'Users' }).click();
    await page.waitForURL('**/users');
    await closed();
    if (await page.evaluate(() => document.body.style.overflow === 'hidden')) failures.push('drawer: page stays locked after closing');
  } catch (e) {
    failures.push(`drawer: ${e.message.split('\n')[0]}`);
  } finally {
    await context.close();
  }
};
await checkDrawer();

/** Focus around a row menu. jsdom has no real Tab order, so this needs a browser. */
const checkMenuKeyboard = async () => {
  const context = await newContext({ width: 1280, height: 800, desktop: true }, {});
  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  const focusedName = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent);
  try {
    await page.goto(`${origin}/users`);
    const trigger = page.getByTitle('More actions').first();
    await trigger.waitFor();
    const name = await trigger.getAttribute('aria-label');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('menu').waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('menu').waitFor({ state: 'hidden' });
    if ((await focusedName()) !== name) failures.push('menu: Escape does not return focus to the ⋮ button');
    await page.keyboard.press('Enter');
    await page.getByRole('menu').waitFor();
    await page.keyboard.press('Tab');
    await page.getByRole('menu').waitFor({ state: 'hidden' });
    const next = await focusedName();
    if (!next || next === name || (await page.evaluate(() => document.activeElement === document.body))) {
      failures.push(`menu: Tab does not move on from the ⋮ button (focus on "${next}")`);
    }
  } catch (e) {
    failures.push(`menu: ${e.message.split('\n')[0]}`);
  } finally {
    await context.close();
  }
};

/** Scrolled down a long post, its save buttons stay in view and cover nothing. */
const checkEditorBar = async (size) => {
  const context = await newContext(size, {});
  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  try {
    await page.goto(`${origin}/blog/post-1/edit`);
    const publish = page.getByRole('button', { name: 'Publish now' });
    await publish.waitFor();
    const toolbar = page.getByTitle('Heading 2');
    // Far enough for the toolbar to stick, with the article still on screen.
    await toolbar.evaluate((el) => {
      const scroller = window.innerWidth >= 1024 ? document.querySelector('main') : window;
      scroller.scrollBy(0, el.getBoundingClientRect().top - 40);
    });
    await page.waitForTimeout(200);
    const covered = (locator) => locator.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    });
    if (await covered(publish)) failures.push(`blog editor @${size.name}: Publish is not visible after scrolling`);
    // On desktop the toolbar scrolls away with the article.
    if (!size.desktop && (await covered(toolbar))) failures.push(`blog editor @${size.name}: the toolbar is covered after scrolling`);
    if (shots) await page.screenshot({ path: join(shots, `blog-editor-scrolled@${size.name}.png`) });
    // The end of the page is not hidden behind the phone bar.
    await page.evaluate(() => (window.innerWidth >= 1024 ? document.querySelector('main') : window).scrollTo(0, 1e6));
    await page.waitForTimeout(200);
    const overlap = await page.evaluate(() => {
      const bar = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Publish now').parentElement;
      const r = bar.getBoundingClientRect();
      const last = [...document.querySelectorAll('main button, main input, main textarea')].filter((el) => !bar.contains(el)).at(-1);
      return getComputedStyle(bar).position === 'fixed' && last.getBoundingClientRect().bottom > r.top;
    });
    if (overlap) failures.push(`blog editor @${size.name}: the bottom bar covers the end of the page`);
  } catch (e) {
    failures.push(`blog editor bar @${size.name}: ${e.message.split('\n')[0]}`);
  } finally {
    await context.close();
  }
};
await checkMenuKeyboard();
await checkEditorBar({ name: '360', width: 360, height: 740 });
await checkEditorBar({ name: '1280', width: 1280, height: 800, desktop: true });

await browser.close();
await server.close();

if (unmocked.size) console.log(`Not mocked (add to fixtures.mjs): ${[...unmocked].join(', ')}`);
if (failures.length) {
  console.log(failures.sort().join('\n'));
  console.log(`\n${failures.length} problems in ${checked} views`);
  process.exit(1);
}
console.log(`OK: ${checked} views, nothing leaves the display`);
process.exit(0);
