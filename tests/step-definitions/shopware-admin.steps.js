'use strict';

// Administration step definitions: the dashboard's greeting, the main navigation (what a role sees), the lists of
// products, orders, customers and promotions (search, what they show, how many, open, delete), creating a product and
// a promotion through their forms, the form's refusal of a product without a name, the status of an order, a
// customer's details, and the "Access denied" page of a role.
//
// The administration is a single-page application: a page is a route after "#" in /admin, and a list loads its rows
// from the Admin API after the page shows. The steps wait for the rows (the list's skeleton gone) and for the
// requests to come back, never on the clock.

const { When, Then } = require('@cucumber/cucumber');
const h = require('./shopware-helpers');

// The lists the steps open, by the name a person reads in the main navigation, and their routes.
const LISTS = {
  products: '/sw/product/index',
  orders: '/sw/order/index',
  customers: '/sw/customer/index',
  promotions: '/sw/promotion/v2/index',
  categories: '/sw/category/index',
  manufacturers: '/sw/manufacturer/index',
  properties: '/sw/property/index',
};

const ROWS = '.sw-data-grid__body .sw-data-grid__row';

/** The route of a list by its name, or a friendly error. */
function listRoute(name) {
  const route = LISTS[String(name).toLowerCase()];
  if (!route) throw h.friendly({ message: `The steps know no administration list "${name}".`, hint: `Name one of: ${Object.keys(LISTS).map((k) => `"${k[0].toUpperCase()}${k.slice(1)}"`).join(', ')}.` });
  return route;
}

/** Wait until the list on the page has loaded: its rows have text, or it says it is empty. */
async function listLoaded(page) {
  await h.until(async () => {
    if (await page.locator('.sw-empty-state, .mt-empty-state').first().isVisible().catch(() => false)) return 'empty';
    const texts = await page.locator(ROWS).allInnerTexts().catch(() => []);
    return texts.length && texts.every((t) => t.trim()) ? 'rows' : '';
  }, h.WAIT.page);
  await h.settle(page);
}

/** The rows of the list on the page, as texts. */
async function rows(page) {
  return (await page.locator(ROWS).allInnerTexts().catch(() => [])).map((t) => t.replace(/\s+/g, ' ').trim());
}

/** The row of the list on the page whose first link (its name or number) is this text. */
function row(page, name) {
  return page.locator(ROWS).filter({ has: page.getByRole('link', { name, exact: true }) }).first();
}

/** The value an option field (a select of the administration) shows: its placeholder is the chosen option. */
async function selectValue(field) {
  return ((await field.getAttribute('placeholder').catch(() => '')) || '').trim();
}

/** Choose an option of a select of the administration: open it with a click and pick the option in its popover. */
async function choose(page, field, option) {
  await field.click();
  const options = page.locator('.mt-select-result-list-popover-wrapper li, .sw-select-result-list-popover-wrapper li');
  await options.first().waitFor({ state: 'visible', timeout: h.WAIT.element });
  const pick = options.filter({ hasText: new RegExp(`^\\s*${option.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first();
  if (!(await pick.count())) {
    const all = (await options.allInnerTexts()).map((t) => t.trim());
    await page.keyboard.press('Escape');
    throw h.failure(page, `The field offers no option "${option}".`, { found: all.join(', '), hint: 'It offers the options listed above.' });
  }
  if (/\bis--disabled\b/.test((await pick.getAttribute('class')) || '')) {
    await page.keyboard.press('Escape');
    throw h.failure(page, `The option "${option}" cannot be chosen now.`, { hint: 'A status moves only along its transitions: an order "Open" goes to "In Progress" or "Cancelled" first.' });
  }
  await pick.click();
}

/** Click the smart bar's "Save" and wait for the Admin API's answer. */
async function save(page) {
  const response = await h.clickAndAwait(page, page.getByRole('button', { name: 'Save', exact: true }), (m, u) => m !== 'GET' && /\/api\/(_action\/sync|promotion|product|customer|order)/.test(u), h.WAIT.element);
  return response;
}

/** Open the form of a new product, and wait until it is ready: the shop has reserved the new product's number. */
async function newProductForm(page, world) {
  await h.goAdmin(page, world, '/sw/product/create/base');
  const number = page.getByRole('textbox', { name: 'Product number', exact: true });
  await number.waitFor({ state: 'visible', timeout: h.WAIT.page });
  const ready = await h.until(async () => (await number.inputValue().catch(() => '')).trim(), h.WAIT.page);
  if (!ready) throw h.failure(page, 'The form of a new product did not get its product number.', { hint: 'The shop reserves the number when the form opens; read the shop\'s log.' });
  await h.settle(page);
}

/**
 * The dashboard greets the logged-in account by its first name ("Hello, Ada.", "Howdy, Eddie!"; the greeting itself
 * changes from one visit to the next).
 *
 * Example #1: Then the dashboard should greet "Ada"
 * Example #2: Then the dashboard should greet "Eddie"
 * Example #3: And the dashboard should greet "Ada"
 * Example #4: Then the dashboard should greet "Eddie"
 * Example #5: And the dashboard should greet "Ada"
 *
 * Fails with: The dashboard does not greet "Eddie": it says "Hello, Ada.".
 * Hint: The dashboard greets the first name of the account that is logged in.
 */
Then(/^the dashboard should greet "([^"]*)"$/, async function (name) {
  if (!/#\/sw\/dashboard/.test(this.page.url())) await h.goAdmin(this.page, this, '/sw/dashboard/index');
  const heading = this.page.locator('.sw-dashboard-index__welcome-title, main h1').first();
  const ok = await h.until(async () => new RegExp(`\\b${name}\\b`).test(await h.text(heading)), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The dashboard does not greet "${name}": it says "${await h.text(heading)}".`, { hint: 'The dashboard greets the first name of the account that is logged in.' });
});

/**
 * Open a list of the administration: Products, Orders, Customers, Promotions, Categories, Manufacturers or Properties.
 *
 * Example #1: When I open the "Products" list of the administration
 * Example #2: When I open the "Orders" list of the administration
 * Example #3: When we open the "Customers" list of the administration
 * Example #4: And I open the "Promotions" list of the administration
 * Example #5: When open the "Manufacturers" list of the administration
 *
 */
When(/^(I |we )*open the "([^"]*)" list of the administration$/, async function (pronounCase, name) {
  await h.goAdmin(this.page, this, listRoute(name));
  if (!/#\/sw\/privilege\/error/.test(this.page.url())) await listLoaded(this.page);
});

/**
 * The main navigation of the administration offers (or, with "not", does not offer) an entry: what the role of the
 * account may reach.
 *
 * Example #1: Then the administration menu should offer "Products"
 * Example #2: Then the administration menu should not offer "Orders"
 * Example #3: And the administration menu should offer "Customers"
 * Example #4: Then the administration menu should not offer "Customers"
 * Example #5: And the administration menu should offer "Settings"
 *
 * Fails with: The administration menu offers "Orders".
 * Hint: The role of the account decides the entries; the menu lists them above.
 */
Then(/^the administration menu should( not)? offer "([^"]*)"$/, async function (not, entry) {
  if (!this.page.url().startsWith(h.url(this, '/admin'))) await h.goAdmin(this.page, this, '/sw/dashboard/index');
  const nav = this.page.getByRole('navigation', { name: 'Main navigation' });
  const read = async () => (await nav.locator('.sw-admin-menu__navigation-list-item > .sw-admin-menu__navigation-link, .sw-admin-menu__navigation-list-item > a, .sw-admin-menu__navigation-list-item > button, .sw-admin-menu__navigation-link')
    .evaluateAll((es) => es.map((e) => (e.querySelector('.sw-admin-menu__navigation-link-label') || e).innerText.trim()).filter(Boolean)).catch(() => []));
  const ok = await h.until(async () => ((await read()).includes(entry) === !not ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The administration menu ${not ? 'offers' : 'does not offer'} "${entry}".`, { found: [...new Set(await read())].join(', '), hint: 'The role of the account decides the entries; the menu lists them above.' });
});

/**
 * Search the list on the page with its search box (the administration's own search, which filters the list).
 *
 * Example #1: When I search the administration list for "Variant"
 * Example #2: When I search the administration list for "SWDEMO10001"
 * Example #3: When we search the administration list for "Casey"
 * Example #4: And I search the administration list for "nothing-like-this"
 * Example #5: When search the administration list for "Main product"
 *
 */
When(/^(I |we )*search the administration list for "([^"]*)"$/, async function (pronounCase, words) {
  const box = this.page.locator('.sw-search-bar__input, input[type="search"]').first();
  // On a list, the search bar filters the list as the words are typed: the list's address takes them as its "term"
  // and the list is asked for again. Enter is not pressed: it opens the first entry of the bar's own panel
  // ("Frequently used"), which may be another module. A list still drawing its page may draw the bar again and
  // empty it, so the words are typed again until the address holds them.
  const term = (u) => new URL(String(u).replace('#', '')).searchParams.get('term');
  const filtered = await h.until(async () => {
    if ((await box.inputValue().catch(() => '')) !== words) await box.fill(words).catch(() => {});
    await this.page.waitForURL((u) => term(u) === words, { timeout: 3000 }).catch(() => {});
    return term(this.page.url()) === words ? 'yes' : '';
  }, h.WAIT.page);
  if (!filtered) throw h.failure(this.page, `The list did not take the search "${words}".`, { found: `the search box holds "${await box.inputValue().catch(() => '')}"`, hint: 'Open the list first; the search bar of a list filters that list.' });
  // The bar also opens its own panel under it, over the list: closed, as a person would.
  await box.press('Escape').catch(() => {});
  await box.blur().catch(() => {});
  await this.page.locator('.sw-search-bar__results').waitFor({ state: 'hidden', timeout: h.WAIT.element }).catch(() => {});
  await listLoaded(this.page);
});

/**
 * The list on the page shows (or, with "not", does not show) a row with this text (a name, a number, an address).
 *
 * Example #1: Then the administration list should show "Variant product"
 * Example #2: Then the administration list should not show "Main product"
 * Example #3: And the administration list should show "customer@example.com"
 * Example #4: Then the administration list should show "Test desk lamp"
 * Example #5: Then the administration list should not show "Test desk lamp"
 *
 * Fails with: The administration list does not show "Garden chair".
 * Hint: The list shows the rows above; a search left in the box narrows it.
 */
Then(/^the administration list should( not)? show "([^"]*)"$/, async function (not, value) {
  const ok = await h.until(async () => ((await rows(this.page)).some((r) => h.holds(r, value)) === !not ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The administration list ${not ? 'still shows' : 'does not show'} "${value}".`, { found: (await rows(this.page)).slice(0, 10).join(' | ') || 'no row', hint: 'The list shows the rows above; a search left in the box narrows it.' });
});

/**
 * The header of the list on the page counts this many items ("Products (6)").
 *
 * Example #1: Then the administration list should count 6 items
 * Example #2: Then the administration list should count 1 item
 * Example #3: And the administration list should count 3 items
 * Example #4: Then the administration list should count 0 items
 * Example #5: Then the administration list should count 2 items
 *
 * Fails with: The administration list counts 6 items, not 7.
 * Hint: The header counts what the list holds with its search and filters.
 */
Then(/^the administration list should count (\d+) items?$/, async function (count) {
  const read = async () => {
    const m = (await h.text(this.page.locator('.smart-bar__header').first())).match(/\((\d+)\)/);
    return m ? Number(m[1]) : -1;
  };
  const ok = await h.until(async () => ((await read()) === Number(count) ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The administration list counts ${await read()} items, not ${count}.`, { found: await h.text(this.page.locator('.smart-bar__header').first()), hint: 'The header counts what the list holds with its search and filters.' });
});

/**
 * Open an item of the list on the page by the link of its row (its name or number).
 *
 * Example #1: When I open "Variant product" from the administration list
 * Example #2: When I open "Casey Customer" from the administration list
 * Example #3: When we open "Main product" from the administration list
 * Example #4: And I open "Test desk lamp" from the administration list
 * Example #5: When open "Customer, Casey" from the administration list
 *
 * Fails with: The administration list has no row "Garden chair" to open.
 * Hint: The list shows the rows above; the link of a row is its name or number.
 */
When(/^(I |we )*open "([^"]*)" from the administration list$/, async function (pronounCase, name) {
  const link = this.page.locator(ROWS).getByRole('link', { name, exact: true }).first();
  if (!(await link.isVisible().catch(() => false))) {
    throw h.failure(this.page, `The administration list has no row "${name}" to open.`, { found: (await rows(this.page)).slice(0, 10).join(' | ') || 'no row', hint: 'The list shows the rows above; the link of a row is its name or number.' });
  }
  await link.click();
  await this.page.waitForURL(/\/detail\//, { timeout: h.WAIT.page });
  await h.adminReady(this.page);
});

/**
 * Delete an item of the list on the page with its row's actions menu ("Delete") and confirm the warning.
 *
 * Example #1: When I delete "Test desk lamp" from the administration list
 * Example #2: When we delete "Test desk lamp" from the administration list
 * Example #3: And I delete "Test ten off" from the administration list
 * Example #4: When delete "Test desk lamp" from the administration list
 * Example #5: When I delete "Test ten off" from the administration list
 *
 * Fails with: The administration list has no row "Garden chair" to delete.
 * Hint: The list shows the rows above.
 */
When(/^(I |we )*delete "([^"]*)" from the administration list$/, async function (pronounCase, name) {
  const target = row(this.page, name);
  if (!(await target.isVisible().catch(() => false))) {
    throw h.failure(this.page, `The administration list has no row "${name}" to delete.`, { found: (await rows(this.page)).slice(0, 10).join(' | ') || 'no row', hint: 'The list shows the rows above.' });
  }
  await target.getByRole('button', { name: 'Open actions menu' }).click();
  const menu = this.page.locator('.sw-context-menu').last();
  await menu.waitFor({ state: 'visible', timeout: h.WAIT.element });
  await menu.getByText('Delete', { exact: true }).click();
  const dialog = this.page.getByRole('dialog', { name: 'Warning' });
  await dialog.waitFor({ state: 'visible', timeout: h.WAIT.element });
  await h.clickAndAwait(this.page, dialog.getByRole('button', { name: 'Delete', exact: true }), (m) => m === 'DELETE' || m === 'POST');
  await dialog.waitFor({ state: 'hidden', timeout: h.WAIT.element }).catch(() => {});
  await listLoaded(this.page);
});

/**
 * Create a product with the form of the administration: its name, its gross price (the shop's standard tax rate), and
 * its stock; the shop numbers it. The form saves, and the product's page opens. The product is removed at the end of
 * the scenario; its name must start with "Test ", so a run never takes a product of the shop for its own.
 *
 * Example #1: When I create the product "Test desk lamp" priced "19.99" with 10 in stock
 * Example #2: When we create the product "Test garden chair" priced "49.00" with 3 in stock
 * Example #3: And I create the product "Test lamp" priced "5" with 1 in stock
 * Example #4: When create the product "Test desk lamp" priced "19.99" with 0 in stock
 * Example #5: When I create the product "Test shelf" priced "120.50" with 25 in stock
 *
 * Fails with: The product "Test desk lamp" was not saved: Please fill in all required fields.
 * Hint: The notification and the messages under the fields say what is missing.
 */
When(/^(I |we )*create the product "([^"]*)" priced "([^"]*)" with (\d+) in stock$/, async function (pronounCase, name, price, stock) {
  if (!/^Test /.test(name)) throw h.friendly({ message: `The product "${name}" does not start with "Test ".`, hint: 'A product a scenario makes is named "Test …", so the clean-up after it removes it and nothing else.' });
  this.swProducts.add(name);
  const page = this.page;
  await newProductForm(page, this);
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
  // The gross price field's accessible name runs on into the labels of the other price fields: its own label starts it.
  const gross = page.getByRole('textbox', { name: /^Price \(gross\)\*/ });
  await gross.fill(price);
  await gross.press('Tab');
  // The form works out the net price with the shop (a request) after the gross price is left: a save before it has
  // the net price is refused, and its error stays on the field after the price comes in.
  const net = page.getByRole('textbox', { name: /^Price \(net\)\*/ });
  await h.until(async () => (await net.inputValue().catch(() => '')).trim(), h.WAIT.request);
  await page.getByRole('textbox', { name: 'Stock', exact: true }).fill(String(stock));
  await h.settle(page);
  await save(page);
  await page.waitForURL(/#\/sw\/product\/detail\//, { timeout: h.WAIT.element }).catch(() => {});
  if (!/#\/sw\/product\/detail\//.test(page.url())) {
    const notes = await h.adminNotes(page);
    const errors = await page.locator('main .mt-field__error, main .sw-field__error').allInnerTexts().catch(() => []);
    throw h.failure(page, `The product "${name}" was not saved${notes.length ? `: ${notes.join(' ')}` : '.'}`, { found: errors.join(' | '), hint: 'The notification and the messages under the fields say what is missing.' });
  }
  await h.adminReady(page);
});

/**
 * Open the form of a new product and save it with nothing filled in. The form refuses it.
 *
 * Example #1: When I save a new product without a name
 * Example #2: When we save a new product without a name
 * Example #3: And I save a new product without a name
 * Example #4: When save a new product without a name
 * Example #5: When I save a new product without a name
 *
 */
When(/^(I |we )*save a new product without a name$/, async function (pronounCase) {
  await newProductForm(this.page, this);
  await this.page.getByRole('button', { name: 'Save', exact: true }).click();
  await h.settle(this.page);
});

/**
 * The administration shows a notification with this message ("Please fill in all required fields.").
 *
 * Example #1: Then the administration should notify "Please fill in all required fields."
 * Example #2: Then the administration should notify "required fields"
 * Example #3: And the administration should notify "Please fill in all required fields."
 * Example #4: Then the administration should notify "Please fill in"
 * Example #5: Then the administration should notify "all required fields"
 *
 * Fails with: The administration shows no notification "Saved.".
 * Hint: A notification shows for a few seconds; the ones on the page are listed above.
 */
Then(/^the administration should notify "([^"]*)"$/, async function (message) {
  const read = async () => h.adminNotes(this.page);
  const ok = await h.until(async () => ((await read()).some((t) => h.holds(t, message)) ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The administration shows no notification "${message}".`, { found: (await read()).join(' | ') || 'no notification', hint: 'A notification shows for a few seconds; the ones on the page are listed above.' });
});

/**
 * A field of the administration's form on the page shows an error under it, by the field's label.
 *
 * Example #1: Then the administration field "Name" should show the error "This field must not be empty."
 * Example #2: And the administration field "Name" should show the error "must not be empty"
 * Example #3: Then the administration field "Name" should show the error "This field must not be empty."
 * Example #4: Then the administration field "Price (gross)" should show the error "must not be empty"
 * Example #5: And the administration field "Price (net)" should show the error "This field must not be empty."
 *
 * Fails with: The administration field "Name" shows no error "This field must not be empty.".
 * Hint: A field shows its error after a save that it stopped.
 */
Then(/^the administration field "([^"]*)" should show the error "([^"]*)"$/, async function (label, message) {
  const read = async () => this.page.evaluate((want) => {
    const out = [];
    for (const e of document.querySelectorAll('main .mt-field__error, main .sw-field__error')) {
      let box = e.parentElement;
      while (box && !box.querySelector('label')) box = box.parentElement;
      const l = box ? box.querySelector('label').innerText.replace(/\*\s*$/, '').trim() : '';
      out.push({ label: l, error: e.innerText.trim() });
    }
    return out.filter((o) => o.label === want);
  }, label).catch(() => []);
  const ok = await h.until(async () => ((await read()).some((o) => h.holds(o.error, message)) ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The administration field "${label}" shows no error "${message}".`, { found: (await read()).map((o) => o.error).join(' | ') || 'no error under it', hint: 'A field shows its error after a save that it stopped.' });
});

/**
 * Create a promotion with the forms of the administration: active, for the storefront, with a fixed code and a
 * percentage off the cart. The promotion is removed at the end of the scenario; its name must start with "Test ".
 *
 * Example #1: When I create the promotion "Test ten off" with the code "TESTTEN" for 10 percent off
 * Example #2: When we create the promotion "Test half off" with the code "TESTHALF" for 50 percent off
 * Example #3: And I create the promotion "Test ten off" with the code "TESTTEN" for 10 percent off
 * Example #4: When create the promotion "Test five off" with the code "TESTFIVE" for 5 percent off
 * Example #5: When I create the promotion "Test quarter off" with the code "TESTQUARTER" for 25 percent off
 *
 * Fails with: The promotion "Test ten off" was not saved.
 * Hint: The notification and the messages under the fields say what is missing.
 */
When(/^(I |we )*create the promotion "([^"]*)" with the code "([^"]*)" for (\d+(?:\.\d+)?) percent off$/, async function (pronounCase, name, code, percent) {
  if (!/^Test /.test(name)) throw h.friendly({ message: `The promotion "${name}" does not start with "Test ".`, hint: 'A promotion a scenario makes is named "Test …", so the clean-up after it removes it and nothing else.' });
  this.swPromotions.add(name);
  const page = this.page;
  await h.goAdmin(page, this, '/sw/promotion/v2/create/base');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
  await page.getByRole('checkbox', { name: 'Active', exact: true }).check();
  await save(page);
  await page.waitForURL(/#\/sw\/promotion\/v2\/detail\//, { timeout: h.WAIT.page }).catch(() => {});
  if (!/\/detail\//.test(page.url())) throw h.failure(page, `The promotion "${name}" was not saved.`, { found: (await h.adminNotes(page)).join(' | '), hint: 'The notification and the messages under the fields say what is missing.' });
  await h.adminReady(page);
  await choose(page, page.getByRole('textbox', { name: 'Code options', exact: true }), 'Fixed promotion code');
  await page.getByRole('textbox', { name: 'Promotion code', exact: true }).fill(code);
  await page.getByRole('tab', { name: 'Conditions', exact: true }).click();
  await h.settle(page);
  await choose(page, page.getByRole('combobox', { name: 'Sales Channels', exact: true }), 'Storefront');
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Discounts', exact: true }).click();
  await h.settle(page);
  await page.getByRole('button', { name: 'Add discount', exact: true }).click();
  const value = page.getByRole('textbox', { name: 'Value*', exact: true }).last();
  await value.waitFor({ state: 'visible', timeout: h.WAIT.element });
  await value.fill(String(percent));
  await value.press('Tab');
  const response = await save(page);
  if (!response || response.status() >= 400) {
    throw h.failure(page, `The promotion "${name}" was not saved with its code and discount.`, { found: (await h.adminNotes(page)).join(' | '), hint: 'The notification and the messages under the fields say what is missing.' });
  }
});

/**
 * Open the order placed in the scenario in the administration (its detail page, by the id the shop gave it).
 *
 * Example #1: When I open the placed order in the administration
 * Example #2: When we open the placed order in the administration
 * Example #3: And I open the placed order in the administration
 * Example #4: When open the placed order in the administration
 * Example #5: Then I open the placed order in the administration
 *
 * Fails with: The scenario placed no order to open.
 * Hint: Place one first ("When I submit the order", then "Then the order should be placed").
 */
When(/^(I |we )*open the placed order in the administration$/, async function (pronounCase) {
  const id = [...this.swOrders].pop();
  if (!id) throw h.friendly({ message: 'The scenario placed no order to open.', hint: 'Place one first ("When I submit the order", then "Then the order should be placed").' });
  await h.goAdmin(this.page, this, `/sw/order/detail/${id}/general`);
  await this.page.getByRole('textbox', { name: 'Order status', exact: true }).waitFor({ state: 'visible', timeout: h.WAIT.page });
  await h.settle(this.page);
});

/**
 * Change a status of the order on the page (its order, payment or delivery status) and confirm the dialog "Change
 * status" without an email to the customer.
 *
 * Example #1: When I change the order status to "In Progress"
 * Example #2: When I change the payment status to "Paid"
 * Example #3: When we change the delivery status to "Shipped"
 * Example #4: And I change the order status to "Cancelled"
 * Example #5: When change the payment status to "Cancelled"
 *
 * Fails with: The option "Done" cannot be chosen now.
 * Hint: A status moves only along its transitions: an order "Open" goes to "In Progress" or "Cancelled" first.
 */
When(/^(I |we )*change the (order|payment|delivery) status to "([^"]*)"$/, async function (pronounCase, kind, status) {
  const label = `${kind[0].toUpperCase()}${kind.slice(1)} status`;
  const field = this.page.getByRole('textbox', { name: label, exact: true });
  if (!(await field.isVisible().catch(() => false))) throw h.failure(this.page, `The page has no "${label}": it is not an order's page.`, { hint: 'Open the order first ("When I open the placed order in the administration").' });
  await choose(this.page, field, status);
  const dialog = this.page.getByRole('dialog', { name: 'Change status' });
  await dialog.waitFor({ state: 'visible', timeout: h.WAIT.element });
  const mail = dialog.getByRole('checkbox', { name: 'Send email to customer' });
  if (await mail.isChecked().catch(() => false)) await mail.uncheck();
  await h.clickAndAwait(this.page, dialog.getByRole('button', { name: 'Update status', exact: true }), (m, u) => m === 'POST' && /\/state\//.test(u));
  await dialog.waitFor({ state: 'hidden', timeout: h.WAIT.element }).catch(() => {});
});

/**
 * A status of the order on the page.
 *
 * Example #1: Then the order status should be "In Progress"
 * Example #2: Then the payment status should be "Paid"
 * Example #3: And the delivery status should be "Open"
 * Example #4: Then the order status should be "Open"
 * Example #5: Then the payment status should be "Open"
 *
 * Fails with: The order status is "Open", not "In Progress".
 * Hint: A status changes through the dialog "Change status".
 */
Then(/^the (order|payment|delivery) status should be "([^"]*)"$/, async function (kind, status) {
  const label = `${kind[0].toUpperCase()}${kind.slice(1)} status`;
  const field = this.page.getByRole('textbox', { name: label, exact: true });
  const ok = await h.until(async () => ((await selectValue(field)) === status ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The ${kind} status is ${(await selectValue(field)) ? `"${await selectValue(field)}"` : 'not shown'}, not "${status}".`, { hint: 'A status changes through the dialog "Change status".' });
});

/**
 * A detail of the customer on the page (the account's terms: Customer number, Customer group, Account status, …).
 *
 * Example #1: Then the customer detail "Customer number" should be "WS-10001"
 * Example #2: Then the customer detail "Customer group" should be "Standard customer group"
 * Example #3: And the customer detail "Account status" should be "Active"
 * Example #4: Then the customer detail "Language" should be "English"
 * Example #5: Then the customer detail "Sales Channel" should be "Storefront"
 *
 * Fails with: The customer detail "Customer number" is "SW10001", not "WS-10001".
 * Hint: The customer's page shows its details under "Account".
 */
Then(/^the customer detail "([^"]*)" should be "([^"]*)"$/, async function (term, value) {
  const read = async () => this.page.locator('main').getByRole('term').filter({ hasText: new RegExp(`^\\s*${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first()
    .evaluate((e) => {
      let d = e.nextElementSibling;
      while (d && d.tagName !== 'DD') d = d.nextElementSibling;
      return d ? d.innerText.replace(/\s+/g, ' ').trim() : '';
    }).catch(() => null);
  const ok = await h.until(async () => ((await read()) === value ? 'yes' : ''), h.WAIT.element);
  if (!ok) {
    const now = await read();
    throw h.failure(this.page, now === null ? `The customer's page shows no detail "${term}".` : `The customer detail "${term}" is "${now}", not "${value}".`, { hint: 'The customer\'s page shows its details under "Account".' });
  }
});

/**
 * Open a page of the administration by its route (after "#" in /admin), as a person who types the address would.
 *
 * Example #1: When I go to the administration page "/sw/order/index"
 * Example #2: When I go to the administration page "/sw/customer/index"
 * Example #3: When we go to the administration page "/sw/settings/index"
 * Example #4: And I go to the administration page "/sw/product/index"
 * Example #5: When go to the administration page "/sw/promotion/v2/index"
 *
 */
When(/^(I |we )*go to the administration page "([^"]*)"$/, async function (pronounCase, route) {
  await h.goAdmin(this.page, this, route);
});

/**
 * The administration shows its "Access denied" page: the role of the account may not open the page asked for.
 *
 * Example #1: Then the administration should deny access
 * Example #2: And the administration should deny access
 * Example #3: Then the administration should deny access
 * Example #4: And the administration should deny access
 * Example #5: Then the administration should deny access
 *
 * Fails with: The administration did not deny access: it shows "Orders (1)".
 * Hint: An account whose role may open the page gets it; check the role in worldParameters.users.
 */
Then(/^the administration should deny access$/, async function () {
  const ok = await h.until(async () => /#\/sw\/privilege\/error/.test(this.page.url()) && /access denied/i.test(await h.text(this.page.locator('main h1, .sw-privilege-error h1, h1').first())), h.WAIT.page);
  if (!ok) throw h.failure(this.page, `The administration did not deny access: it shows "${await h.text(this.page.locator('.smart-bar__header, main h1').first())}".`, { hint: 'An account whose role may open the page gets it; check the role in worldParameters.users.' });
});
