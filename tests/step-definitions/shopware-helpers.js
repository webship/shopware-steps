'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions, only two hooks. Before a scenario it sets up what the steps note;
// after it, it removes what the scenario made in the shop: the orders it placed (and the guest customers they made),
// the products and the promotions it created, and the items left in a customer's cart. It holds what the steps share,
// and what a project can require for steps of its own: the settings (worldParameters), the users registry, signing in
// to the storefront and to the administration with a session kept per account, the waits on the shop's own signals,
// the shop's own Admin API (for the clean-up only), the mail catcher, and the masking of every secret.
//
// The shop has two faces. The storefront renders its pages on the server and updates parts of them with fetch requests
// (the listing, the off-canvas cart, the search suggestions); while it updates a part, that part carries the class
// `has-element-loader`. The administration is a single-page application: it talks to the Admin API with XHR requests
// and shows a loader while it waits. A step waits for the page's load, for the requests to come back (webship-js's
// settle) and for the loaders to go, never on the clock.

const { Before, After } = require('@cucumber/cucumber');
const webship = require('webship-js/tests/step-definitions/webship');

// The scenario that runs now: a failure's whole text is masked.
let current = null;

// The budgets of the waits (milliseconds): each is a ceiling, not a pause.
// The step timeout is webship-js's (45 s): a step's waits stay well within it.
const WAIT = { element: 10000, request: 20000, page: 30000, mail: 30000 };

// The sessions of the accounts, by handle, for the run: an account goes through the login form once, and its
// session's cookies (and, for the administration, its local storage) are put back after that.
const sessions = new Map();

// The Admin API token of the manager, for the run (it lives ten minutes; taken again when it is older than five).
let apiToken = null;

/** webship-js's failure, its whole message masked. */
function failure(page, message, options) {
  const e = webship.failure(page, message, options);
  if (current && e && e.message) e.message = hide(current, e.message);
  if (current && e && e.stack) e.stack = hide(current, e.stack);
  return e;
}

/** webship-js's friendly error (a mistake in the feature or the configuration), its whole message masked. */
function friendly(options) {
  const e = webship.friendly(options);
  if (current && e && e.message) e.message = hide(current, e.message);
  if (current && e && e.stack) e.stack = hide(current, e.stack);
  return e;
}

/** Every secret taken out of a text: the passwords of the registry and the tokens of the API. */
function hide(world, text) {
  let out = String(text === undefined || text === null ? '' : text);
  for (const s of (world && world.swSecrets) || []) if (s && s.length >= 6) out = out.split(s).join('…');
  return out.replace(/eyJ[\w-]+\.eyJ[\w-]+\.[\w/+=-]+/g, '…');
}

/** The shop's address, the launch URL of cucumber.js, without a trailing slash. */
function base(world) {
  const url = (world.parameters && world.parameters.launchUrl) || '';
  if (!url) throw friendly({ message: 'No launch URL is set, so the shop has no address.', hint: 'Set worldParameters.launchUrl in cucumber.js, or LAUNCH_URL in the environment.' });
  return String(url).replace(/\/+$/, '');
}

/** An address of the shop: a path (with a leading slash) on the launch URL. */
function url(world, path) {
  return `${base(world)}${path && path.startsWith('/') ? path : `/${path || ''}`}`;
}

/**
 * The settings of the pack in worldParameters: `manager` (the handle of the users registry whose administration account
 * removes what a scenario made, "administrator" by default) and `mailUrl` (the address of the mail catcher's web
 * interface, Mailpit's, by default the shop's host on port 8026, where DDEV serves it).
 */
function settings(world) {
  const p = world.parameters || {};
  const host = new URL(base(world));
  return {
    manager: p.manager || 'administrator',
    mailUrl: String(p.mailUrl || `https://${host.hostname}:8026`).replace(/\/+$/, ''),
  };
}

/**
 * An account of the users registry (worldParameters.users) by its handle; its password is noted as a secret. An account
 * has `username` and `password`, and `area`: "administration" (an account of the administration, signed in with its
 * user name) or "storefront" (a customer account, signed in with its email address as the username).
 */
function resolveUser(world, handle) {
  const users = (world.parameters && world.parameters.users) || {};
  const user = users[handle];
  if (!user) {
    throw friendly({ message: `The users registry has no account "${handle}".`, hint: `Add it to worldParameters.users in cucumber.js; it has ${Object.keys(users).map((u) => `"${u}"`).join(', ') || 'none'}.` });
  }
  if (!user.username || !user.password) throw friendly({ message: `The account "${handle}" of the users registry has no username or password.`, hint: 'Give it both in worldParameters.users.' });
  if (!['administration', 'storefront'].includes(user.area)) throw friendly({ message: `The account "${handle}" of the users registry has no area.`, hint: 'Give it area: "administration" (an account of the administration) or area: "storefront" (a customer account).' });
  if (!world.swSecrets.includes(user.password)) world.swSecrets.push(user.password);
  return user;
}

/** Wait until fn() gives a truthy value (polled every 100 ms within the budget); returns the last value. */
async function until(fn, budget = WAIT.element) {
  const end = Date.now() + budget;
  let value;
  for (;;) {
    try { value = await fn(); } catch (e) { value = undefined; }
    if (value || Date.now() > end) return value;
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** A page's or an element's text, its whitespace folded. */
async function text(locator) {
  return (await locator.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
}

/** Whether a text holds another, letter case and white space ignored. */
function holds(haystack, needle) {
  const fold = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  return fold(haystack).includes(fold(needle));
}

/**
 * Wait until the page has loaded, its requests have come back (webship-js's settle), and no part of it shows the
 * shop's loaders: the storefront's `has-element-loader` and the administration's loader.
 */
async function settle(page, budget = WAIT.page) {
  await page.waitForLoadState('load', { timeout: budget }).catch(() => {});
  await webship.smartSettle(page, Math.min(budget, 5000)).catch(() => {});
  const quiet = await until(() => page.evaluate(() => !document.querySelector(
    '.has-element-loader, .element-loader-backdrop, .sw-loader, .mt-loader, .sw-data-grid-skeleton, .sw-skeleton',
  )).catch(() => true), budget);
  if (!quiet) throw failure(page, 'A part of the page kept loading.', { hint: 'Open the page in a browser and look at what keeps loading.' });
}

/** Open an address of the shop and wait until its page has settled; returns the response. */
async function go(page, address) {
  let response = null;
  for (let i = 0; ; i += 1) {
    try {
      response = await page.goto(address, { waitUntil: 'domcontentloaded', timeout: WAIT.page });
      break;
    } catch (e) {
      // A redirect of the shop's own (after a login) cuts the first navigation short.
      if (i >= 2 || !/ERR_ABORTED|interrupted|ERR_NETWORK_CHANGED/i.test(e.message)) throw e;
    }
  }
  await settle(page);
  return response;
}

/**
 * Click something that sends a form or follows a link, and wait until the browser has gone to the next page (its main
 * frame navigated) and that page has settled.
 */
async function clickAndSettle(page, locator) {
  await Promise.all([
    page.waitForEvent('framenavigated', { predicate: (f) => f === page.mainFrame(), timeout: WAIT.page }).catch(() => {}),
    locator.click(),
  ]);
  await settle(page);
}

/**
 * Click something and wait for the response of the request it sends (a request whose method and address match), then
 * for the page to settle. Returns the response, or null when no such request went out within the budget.
 */
async function clickAndAwait(page, locator, match, budget = WAIT.request) {
  const [response] = await Promise.all([
    page.waitForResponse((r) => match(r.request().method(), r.url()), { timeout: budget }).catch(() => null),
    locator.click(),
  ]);
  await settle(page);
  return response;
}

/** The hostname of the shop, for its cookies. */
function host(world) {
  return new URL(base(world)).hostname;
}

/** The cookies of the shop in the browser. */
async function shopCookies(world) {
  const h = host(world);
  return (await world.page.context().cookies()).filter((c) => h.endsWith(c.domain.replace(/^\./, '')));
}

/** Forget the browser's sessions, the storefront's and the administration's: a visitor. */
async function dropSession(world) {
  const context = world.page.context();
  await context.clearCookies({ domain: host(world) }).catch(async () => {
    const keep = (await context.cookies()).filter((c) => !host(world).endsWith(c.domain.replace(/^\./, '')));
    await context.clearCookies();
    if (keep.length) await context.addCookies(keep);
  });
  world.swSignedIn = { storefront: '', administration: '' };
}

/** The visible messages (alerts) of the storefront, as texts. */
async function storefrontAlerts(page) {
  return page.evaluate(() => [...document.querySelectorAll('[role="alert"], .alert')]
    .filter((e) => e.offsetParent !== null || e.getClientRects().length)
    .map((e) => e.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean)).catch(() => []);
}

/** The customer the storefront page is signed in as ("Casey Customer" from "Hello, Casey Customer"), or ''. */
async function storefrontCustomer(page, world) {
  const r = await page.context().request.get(url(world, '/account'), { maxRedirects: 0, failOnStatusCode: false }).catch(() => null);
  if (!r || r.status() !== 200) return '';
  const html = await r.text();
  const said = html.match(/account-welcome[\s\S]*?<h1[^>]*>([\s\S]*?)<\/h1>/i) || html.match(/Hello,\s*([^<]+)</i);
  const email = html.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/);
  return { name: said ? said[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '?', email: email ? email[0] : '' };
}

/** Fill in the storefront's login form with an email address and a password, and send it. It asserts nothing. */
async function submitStorefrontLogin(page, world, email, password) {
  await go(page, url(world, '/account/login'));
  const form = page.locator('form.login-form');
  await form.waitFor({ state: 'visible', timeout: WAIT.element }).catch(() => {
    throw failure(page, 'The account page shows no login form.', { hint: 'Sign out first ("Given I am not logged in"); a signed-in customer gets the account overview instead.' });
  });
  await form.locator('#loginMail').fill(email);
  await form.locator('#loginPassword').fill(password);
  await clickAndSettle(page, form.locator('button[type="submit"]').first());
}

/** Whether the administration has a session in this browser (its bearer token cookie). */
async function adminToken(world) {
  const c = (await shopCookies(world)).find((x) => x.name === 'bearerAuth');
  if (!c) return '';
  try { return JSON.parse(decodeURIComponent(c.value)).access || ''; } catch (e) { return ''; }
}

/** The administration's account this browser is logged in as (its user name), asked from the Admin API, or ''. */
async function adminUser(world) {
  const token = await adminToken(world);
  if (!token) return '';
  const r = await world.page.context().request.get(url(world, '/api/_info/me'), { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, failOnStatusCode: false }).catch(() => null);
  if (!r || r.status() !== 200) return '';
  const me = await r.json().catch(() => ({}));
  return (me.data && (me.data.username || (me.data.attributes && me.data.attributes.username))) || '';
}

/** Wait until the administration has started: its login form or its main navigation is on the page. */
async function adminReady(page) {
  const ready = await until(async () => {
    if (await page.locator('.sw-login-login, .sw-login__content').first().isVisible().catch(() => false)) return 'login';
    if (await page.getByRole('navigation', { name: 'Main navigation' }).isVisible().catch(() => false)) return 'app';
    return '';
  }, WAIT.page);
  if (!ready) throw failure(page, 'The administration did not start.', { hint: 'Open /admin in a browser; its scripts may have failed to load.' });
  await settle(page);
  return ready;
}

/** Open a route of the administration ("/sw/product/index") and wait until it has settled. */
async function goAdmin(page, world, route) {
  const r = String(route || '/sw/dashboard/index').replace(/^#?\/?/, '/');
  if (page.url().startsWith(url(world, '/admin'))) {
    await page.evaluate((hash) => { window.location.hash = hash; }, `#${r}`);
    await page.waitForURL((u) => String(u).includes(`#${r.split('?')[0]}`) || /#\/sw\/privilege\/error|#\/login/.test(String(u)), { timeout: WAIT.page }).catch(() => {});
  } else {
    await go(page, url(world, `/admin#${r}`));
  }
  const state = await adminReady(page);
  // While it boots, the administration may still move to a route of its own (the one a session last stood on):
  // then the route is asked for again, once the application is ready to follow it.
  const there = () => String(page.url()).includes(`#${r.split('?')[0]}`) || /#\/sw\/privilege\/error|#\/login/.test(String(page.url()));
  if (state !== 'login' && !there()) {
    await page.evaluate((hash) => { window.location.hash = hash; }, `#${r}`);
    await page.waitForURL(() => there(), { timeout: WAIT.page }).catch(() => {});
    await adminReady(page);
  }
}

/** Fill in the administration's login form with a user name and a password, and send it. It asserts nothing. */
async function submitAdminLogin(page, world, username, password) {
  await go(page, url(world, '/admin'));
  if ((await adminReady(page)) !== 'login') {
    throw failure(page, 'The administration shows no login form.', { hint: 'Log out first ("Given I am not logged in"); a logged-in browser goes to the dashboard.' });
  }
  await page.getByRole('textbox', { name: 'Username', exact: true }).fill(username);
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(password);
  await clickAndAwait(page, page.getByRole('button', { name: 'Log in', exact: true }), (m, u) => m === 'POST' && u.includes('/api/oauth/token'));
  await until(async () => /#\/sw\//.test(page.url()) || (await page.locator('.sw-login__error-banner').isVisible().catch(() => false)), WAIT.page);
  if (/#\/sw\//.test(page.url())) await adminReady(page);
}

/** The administration's login refusal on the page, or ''. */
async function adminLoginError(page) {
  return text(page.locator('.sw-login__error-banner').first());
}

/**
 * Sign in with an account of the users registry: a customer account in the storefront, an administration account in
 * the administration. The first time in a run through the form, after that by putting its session back. Either way the
 * shop must then know the session as that account's.
 */
async function signInAs(world, handle) {
  const page = world.page;
  const user = resolveUser(world, handle);
  const area = user.area;
  const check = async () => (area === 'storefront'
    ? ((await storefrontCustomer(page, world)).email || '').toLowerCase() === user.username.toLowerCase()
    : (await adminUser(world)) === user.username);
  if (world.swSignedIn[area] === handle && (await check())) return;
  await dropSession(world);
  const kept = sessions.get(handle);
  if (kept) {
    await page.context().addCookies(kept);
    if (await check()) {
      world.swSignedIn[area] = handle;
      return;
    }
    sessions.delete(handle);
    await dropSession(world);
  }
  if (area === 'storefront') {
    await submitStorefrontLogin(page, world, user.username, user.password);
  } else {
    await submitAdminLogin(page, world, user.username, user.password);
  }
  if (!(await until(check, WAIT.element))) {
    const said = area === 'storefront' ? (await storefrontAlerts(page)).join(' ') : await adminLoginError(page);
    throw failure(page, `The "${handle}" user could not sign in to the ${area}${said ? `: ${said}` : '.'}`, { hint: `Check its username and password in worldParameters.users; the build of the shop makes the account "${user.username}".` });
  }
  sessions.set(handle, await shopCookies(world));
  world.swSignedIn[area] = handle;
}

/**
 * The Admin API of the shop, as the manager (worldParameters.manager, an administration account that may do
 * everything), through the browser context's request client (it takes the shop's certificate as the browser does).
 * For the clean-up and for reading what the pages do not show; no step makes anything through it.
 */
async function api(world, method, path, body) {
  const request = world.page.context().request;
  if (!apiToken || Date.now() - apiToken.at > 5 * 60 * 1000) {
    const manager = resolveUser(world, settings(world).manager);
    if (manager.area !== 'administration') throw friendly({ message: `The manager "${settings(world).manager}" is not an account of the administration.`, hint: 'Set worldParameters.manager to the handle of an administration account that may do everything.' });
    const r = await request.post(url(world, '/api/oauth/token'), { data: { grant_type: 'password', client_id: 'administration', scope: 'write', username: manager.username, password: manager.password }, failOnStatusCode: false });
    if (r.status() !== 200) throw failure(world.page, `The manager could not use the shop's Admin API (${r.status()}).`, { hint: 'Check the password of the manager in worldParameters.users.' });
    apiToken = { token: (await r.json()).access_token, at: Date.now() };
  }
  const r = await request.fetch(url(world, path), { method, data: body, headers: { Authorization: `Bearer ${apiToken.token}`, Accept: 'application/json', 'Content-Type': 'application/json' }, failOnStatusCode: false });
  const out = r.status() === 204 ? {} : await r.json().catch(() => ({}));
  if (r.status() >= 400) throw failure(world.page, `The shop's Admin API refused ${method} ${path} (${r.status()}): ${(out.errors && out.errors[0] && out.errors[0].detail) || ''}`, { hint: 'Read the shop\'s log.' });
  return out;
}

/** The ids of the entities of a kind that match the filters, through the Admin API. */
async function apiIds(world, entity, filter) {
  const r = await api(world, 'POST', `/api/search-ids/${entity}`, { filter, limit: 500 });
  return r.data || [];
}

/** Delete entities of a kind by id, through the Admin API's sync endpoint. */
async function apiDelete(world, entity, ids) {
  if (!ids.length) return;
  await api(world, 'POST', '/api/_action/sync', [{ action: 'delete', entity, payload: ids.map((id) => ({ id })) }]);
}

/** The messages of the mail catcher sent to an address, newest first: [{ id, subject, to }]. */
async function mails(world, address) {
  const { mailUrl } = settings(world);
  const r = await world.page.context().request.get(`${mailUrl}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}&limit=50`, { failOnStatusCode: false }).catch(() => null);
  if (!r || r.status() !== 200) {
    throw failure(world.page, `The mail catcher did not answer at ${mailUrl}.`, { hint: 'Set worldParameters.mailUrl (MAIL_URL) to the address of its web interface; DDEV serves Mailpit on port 8026 of the project\'s host.' });
  }
  const out = await r.json();
  return (out.messages || []).map((m) => ({ id: m.ID, subject: m.Subject, to: (m.To || []).map((t) => t.Address), created: m.Created }));
}

/** Delete messages of the mail catcher by id. */
async function deleteMails(world, ids) {
  if (!ids.length) return;
  const { mailUrl } = settings(world);
  await world.page.context().request.delete(`${mailUrl}/api/v1/messages`, { data: { IDs: ids }, failOnStatusCode: false }).catch(() => {});
}

/** Empty the storefront cart of the browser's session: every item is removed on the cart page. */
async function emptyCart(world, page = world.page) {
  await go(page, url(world, '/checkout/cart'));
  for (let i = 0; i < 20; i += 1) {
    const remove = page.locator('main .line-item .line-item-remove-button, main button[aria-label^="Remove "]').first();
    if (!(await remove.isVisible().catch(() => false))) break;
    await clickAndSettle(page, remove);
  }
}

Before(async function () {
  current = this;
  this.swSecrets = [];
  this.swSignedIn = { storefront: '', administration: '' };
  // What the scenario made, removed after it: the orders it placed (by id), the guest customers it made (by email
  // address), the products and promotions it created (by name), and the mails sent to the addresses it used.
  this.swOrders = new Set();
  this.swGuests = new Set();
  this.swProducts = new Set();
  this.swPromotions = new Set();
  this.swMailTo = new Set();
  this.swCartUsed = false;
  // The administration opens an order on a version of its own (a draft it merges on save): one left unsaved stays in
  // the shop after the order is deleted, so each is noted and deleted after the scenario.
  this.swVersions = [];
  if (this.page) {
    this.page.on('response', async (r) => {
      const m = r.url().match(/\/api\/_action\/version\/order\/([0-9a-f]{32})/);
      if (!m || r.request().method() !== 'POST') return;
      const body = await r.json().catch(() => ({}));
      if (body.versionId) this.swVersions.push({ id: m[1], version: body.versionId });
    });
  }
  // The administration's notifications show for a few seconds only: each page notes every one it shows.
  if (this.page && !this.page.swNotesNoted) {
    this.page.swNotesNoted = true;
    await this.page.addInitScript(() => {
      window.swNotes = [];
      const note = () => document.querySelectorAll('.sw-notifications__message').forEach((e) => {
        const t = e.innerText.replace(/\s+/g, ' ').trim();
        if (t && !window.swNotes.includes(t)) window.swNotes.push(t);
      });
      const start = () => new MutationObserver(note).observe(document.documentElement, { childList: true, subtree: true });
      if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start);
    }).catch(() => {});
  }
});

/** The notifications the administration showed on this page since it loaded (they show for a few seconds only). */
async function adminNotes(page) {
  const kept = await page.evaluate(() => window.swNotes || []).catch(() => []);
  const now = (await page.locator('.sw-notifications__message').allInnerTexts().catch(() => [])).map((t) => t.replace(/\s+/g, ' ').trim());
  return [...new Set([...kept, ...now])].filter(Boolean);
}

After(async function () {
  if (!this.page) return;
  // A customer's cart lives on in the shop: the next scenario of that account would find its items.
  if (this.swCartUsed && this.swSignedIn && this.swSignedIn.storefront) await emptyCart(this).catch(() => {});
  const made = this.swOrders.size || this.swVersions.length || this.swGuests.size || this.swProducts.size || this.swPromotions.size;
  if (made) {
    for (const email of this.swGuests) {
      const orders = await apiIds(this, 'order', [{ type: 'equals', field: 'orderCustomer.email', value: email }]);
      orders.forEach((id) => this.swOrders.add(id));
    }
    for (const v of this.swVersions) await api(this, 'POST', `/api/_action/version/${v.version}/order/${v.id}`).catch(() => {});
    await apiDelete(this, 'order', [...this.swOrders]);
    for (const email of this.swGuests) {
      await apiDelete(this, 'customer', await apiIds(this, 'customer', [{ type: 'equals', field: 'email', value: email }, { type: 'equals', field: 'guest', value: true }]));
    }
    for (const name of this.swProducts) await apiDelete(this, 'product', await apiIds(this, 'product', [{ type: 'equals', field: 'name', value: name }]));
    for (const name of this.swPromotions) await apiDelete(this, 'promotion', await apiIds(this, 'promotion', [{ type: 'equals', field: 'name', value: name }]));
  }
  for (const address of this.swMailTo) {
    await deleteMails(this, (await mails(this, address).catch(() => [])).map((m) => m.id));
  }
});

module.exports = {
  WAIT, failure, friendly, hide, base, url, settings, resolveUser, until, text, holds, settle, go, clickAndSettle,
  clickAndAwait, shopCookies, dropSession, storefrontAlerts, storefrontCustomer, submitStorefrontLogin, adminToken,
  adminUser, adminReady, goAdmin, submitAdminLogin, adminLoginError, signInAs, api, apiIds, apiDelete, mails,
  deleteMails, emptyCart, adminNotes,
};
