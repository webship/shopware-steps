'use strict';

// Catalogue step definitions in the storefront: the main navigation and the category listing, the listing's filters
// (a property, the manufacturer, the price, free shipping) and its sorting, search and its suggestions, the product
// page with its variants and quantity, and the 404 page.
//
// The listing changes without leaving the page: a filter or a sort sends a request for the listing and marks it with
// `has-element-loader` until the answer is in; the steps wait for that request and that mark.

const { When, Then } = require('@cucumber/cucumber');
const h = require('./shopware-helpers');

/** The names of the products the listing on the page shows, in order. */
async function listing(page) {
  return (await page.locator('.cms-element-product-listing .product-box .product-name, .product-box .product-name').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
}

/** Wait for the listing's request after an action, and for the listing to settle. */
async function afterListingChange(page, action) {
  await Promise.all([
    page.waitForResponse((r) => /\/widgets\/(cms\/navigation|search)/.test(r.url()), { timeout: h.WAIT.request }).catch(() => null),
    action(),
  ]);
  await h.settle(page);
}

/** The filter panel of the listing on the page. */
async function filterPanel(page) {
  const panel = page.getByRole('region', { name: 'Filter products' });
  if (!(await panel.isVisible().catch(() => false))) {
    throw h.failure(page, 'The page shows no filter panel.', { hint: 'Open a category ("When I open the category "Clothing" from the main navigation") or search the shop first.' });
  }
  return panel;
}

/**
 * Open a category of the shop with its link in the storefront's main navigation.
 *
 * Example #1: When I open the category "Clothing" from the main navigation
 * Example #2: When I open the category "Free time & electronics" from the main navigation
 * Example #3: When we open the category "Clothing" from the main navigation
 * Example #4: And I open the category "Home" from the main navigation
 * Example #5: When open the category "Clothing" from the main navigation
 *
 * Fails with: The main navigation has no category "Shoes".
 * Hint: The main navigation shows the categories of the first level of the storefront's navigation.
 */
When(/^(I |we )*open the category "([^"]*)" from the main navigation$/, async function (pronounCase, name) {
  if (!this.page.url().startsWith(h.base(this)) || this.page.url().startsWith(h.url(this, '/admin'))) await h.go(this.page, h.url(this, '/'));
  const nav = this.page.getByRole('navigation', { name: 'Main navigation' });
  const link = nav.getByRole('link', { name, exact: true });
  if (!(await link.count())) {
    const all = await nav.getByRole('link').allInnerTexts().catch(() => []);
    throw h.failure(this.page, `The main navigation has no category "${name}".`, { found: all.map((t) => t.trim()).join(', '), hint: 'The main navigation shows the categories of the first level of the storefront\'s navigation.' });
  }
  await h.clickAndSettle(this.page, link.first());
});

/**
 * The listing on the page shows this many products.
 *
 * Example #1: Then the listing should show 3 products
 * Example #2: Then the listing should show 1 product
 * Example #3: And the listing should show 0 products
 * Example #4: Then the listing should show 5 products
 * Example #5: Then the listing should show 2 products
 *
 * Fails with: The listing shows 3 products, not 4.
 * Hint: The products it shows are listed above; a filter left on narrows the listing.
 */
Then(/^the listing should show (\d+) products?$/, async function (count) {
  const want = Number(count);
  const shown = await h.until(async () => ((await listing(this.page)).length === want ? 'yes' : ''), h.WAIT.element);
  if (!shown) {
    const names = await listing(this.page);
    throw h.failure(this.page, `The listing shows ${names.length} product${names.length === 1 ? '' : 's'}, not ${want}.`, { found: names.join(', ') || 'none', hint: 'The products it shows are listed above; a filter left on narrows the listing.' });
  }
});

/**
 * The listing on the page shows (or, with "not", does not show) a product, by its name.
 *
 * Example #1: Then the listing should show the product "Variant product"
 * Example #2: Then the listing should not show the product "Main product"
 * Example #3: And the listing should show the product "Main product with properties"
 * Example #4: Then the listing should not show the product "Variant product"
 * Example #5: Then the listing should show the product "Main product, free shipping with highlighting"
 *
 * Fails with: The listing does not show the product "Main product".
 * Hint: The products it shows are listed above.
 */
Then(/^the listing should( not)? show the product "([^"]*)"$/, async function (not, name) {
  const ok = await h.until(async () => ((await listing(this.page)).includes(name) === !not ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The listing ${not ? 'still shows' : 'does not show'} the product "${name}".`, { found: (await listing(this.page)).join(', ') || 'none', hint: 'The products it shows are listed above.' });
});

/**
 * The products of the listing on the page, in their order, are these (one name a row, the first row the first
 * product).
 *
 * Example #1: Then the listing should show the products in this order:
 * Example #2: And the listing should show the products in this order:
 * Example #3: Then the listing should show the products in this order:
 * Example #4: And the listing should show the products in this order:
 * Example #5: Then the listing should show the products in this order:
 *
 * Fails with: The listing shows the products in another order.
 * Hint: The order it shows is listed above; the sorting of the listing decides it.
 */
Then(/^the listing should show the products in this order:$/, async function (table) {
  const want = table.raw().map((r) => r[0].trim());
  const ok = await h.until(async () => (JSON.stringify(await listing(this.page)) === JSON.stringify(want) ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, 'The listing shows the products in another order.', { found: (await listing(this.page)).join(' | '), hint: 'The order it shows is listed above; the sorting of the listing decides it.' });
});

/**
 * Filter the listing on the page by an option of a property (Colour, Size, …) or of the manufacturer: open the filter
 * of that name in the filter panel and tick the option.
 *
 * Example #1: When I filter the listing by "Blue" of "Colour"
 * Example #2: When I filter the listing by "XL" of "Size"
 * Example #3: When we filter the listing by "Cotton" of "Material"
 * Example #4: And I filter the listing by "Red" of "Colour"
 * Example #5: When I filter the listing by "Men" of "Target group"
 *
 * Fails with: The filter "Colour" has no option "Green".
 * Hint: The options it has are listed above.
 */
When(/^(I |we )*filter the listing by "([^"]*)" of "([^"]*)"$/, async function (pronounCase, option, filter) {
  const panel = await filterPanel(this.page);
  const toggle = panel.getByRole('button', { name: `Filter by ${filter}`, exact: true });
  if (!(await toggle.count())) {
    const all = await panel.getByRole('button').evaluateAll((es) => es.map((e) => (e.getAttribute('aria-label') || '').replace(/^Filter by /, '')).filter(Boolean));
    throw h.failure(this.page, `The filter panel has no filter "${filter}".`, { found: all.join(', '), hint: 'The filters it has are listed above.' });
  }
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  const item = toggle.locator('xpath=..');
  const box = item.locator('.filter-multi-select-dropdown').getByRole('checkbox', { name: option, exact: true });
  await box.first().waitFor({ state: 'attached', timeout: h.WAIT.element }).catch(() => {});
  if (!(await box.count())) {
    const all = await item.locator('.filter-multi-select-checkbox').evaluateAll((es) => es.map((e) => e.getAttribute('data-label')));
    throw h.failure(this.page, `The filter "${filter}" has no option "${option}".`, { found: all.join(', '), hint: 'The options it has are listed above.' });
  }
  await afterListingChange(this.page, () => box.first().check());
  await this.page.keyboard.press('Escape').catch(() => {});
});

/**
 * Filter the listing on the page by a price range: the "Price" filter's minimum and maximum (in the shop's currency).
 *
 * Example #1: When I filter the listing by a price from "19" to "19.99"
 * Example #2: When I filter the listing by a price from "20" to "500"
 * Example #3: When we filter the listing by a price from "0" to "10"
 * Example #4: And I filter the listing by a price from "100" to "1000"
 * Example #5: When I filter the listing by a price from "19.99" to "20"
 *
 */
When(/^(I |we )*filter the listing by a price from "([^"]*)" to "([^"]*)"$/, async function (pronounCase, min, max) {
  const panel = await filterPanel(this.page);
  const toggle = panel.getByRole('button', { name: 'Filter by price', exact: true });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  const minField = panel.getByRole('spinbutton', { name: /^Minimum/ });
  const maxField = panel.getByRole('spinbutton', { name: /^Maximum/ });
  await minField.fill(min);
  await afterListingChange(this.page, async () => {
    await maxField.fill(max);
    await maxField.press('Tab');
  });
  await this.page.keyboard.press('Escape').catch(() => {});
});

/**
 * Turn the "Free shipping" filter of the listing on.
 *
 * Example #1: When I show only the products with free shipping
 * Example #2: When we show only the products with free shipping
 * Example #3: And I show only the products with free shipping
 * Example #4: When show only the products with free shipping
 * Example #5: When I show only the products with free shipping
 *
 */
When(/^(I |we )*show only the products with free shipping$/, async function (pronounCase) {
  const panel = await filterPanel(this.page);
  await afterListingChange(this.page, () => panel.getByRole('checkbox', { name: 'Add filter: Free shipping', exact: true }).check());
});

/**
 * The listing on the page has these filters on: the labels of the active filters, in order, separated by commas (or,
 * with "no", none).
 *
 * Example #1: Then the active filters should be "Blue"
 * Example #2: Then the active filters should be "Blue, XL"
 * Example #3: Then there should be no active filters
 * Example #4: And the active filters should be "Red"
 * Example #5: And there should be no active filters
 *
 * Fails with: The active filters are "Blue", not "Red".
 * Hint: A filter stays on until it is removed or the filters are reset.
 */
Then(/^(?:the active filters should be "([^"]*)"|there should be no active filters)$/, async function (labels) {
  const read = async () => (await this.page.locator('.filter-panel-active-container').getByRole('button', { name: /^Remove filter: / })
    .evaluateAll((es) => es.map((e) => e.getAttribute('aria-label').replace(/^Remove filter:\s*/, '').trim())).catch(() => []));
  const want = labels ? labels.split(',').map((s) => s.trim()) : [];
  const ok = await h.until(async () => (JSON.stringify(await read()) === JSON.stringify(want) ? 'yes' : ''), h.WAIT.element);
  if (!ok) {
    const now = await read();
    throw h.failure(this.page, `The active filters are ${now.length ? `"${now.join(', ')}"` : 'none'}, not ${want.length ? `"${want.join(', ')}"` : 'none'}.`, { hint: 'A filter stays on until it is removed or the filters are reset.' });
  }
});

/**
 * Take one active filter off the listing (its label's ×), or all of them ("Reset all").
 *
 * Example #1: When I remove the active filter "Blue"
 * Example #2: When I reset all filters
 * Example #3: And we remove the active filter "XL"
 * Example #4: When I reset all filters
 * Example #5: And I remove the active filter "Red"
 *
 * Fails with: The listing has no active filter "Green".
 * Hint: Read the active filters with "Then the active filters should be "…"".
 */
When(/^(I |we )*(?:remove the active filter "([^"]*)"|reset all filters)$/, async function (pronounCase, label) {
  const box = this.page.locator('.filter-panel-active-container');
  const target = label
    ? box.getByRole('button', { name: `Remove filter: ${label}`, exact: true })
    : box.getByRole('button', { name: 'Reset all filters', exact: true });
  if (!(await target.isVisible().catch(() => false))) {
    throw h.failure(this.page, label ? `The listing has no active filter "${label}".` : 'The listing has no filter to reset.', { hint: 'Read the active filters with "Then the active filters should be "…"".' });
  }
  await afterListingChange(this.page, () => target.click());
});

/**
 * Sort the listing on the page with its "Sorting" list: Name A-Z, Name Z-A, Price ascending, Price descending,
 * Topseller (and Top results on the search page).
 *
 * Example #1: When I sort the listing by "Price descending"
 * Example #2: When I sort the listing by "Name Z-A"
 * Example #3: When we sort the listing by "Price ascending"
 * Example #4: And I sort the listing by "Name A-Z"
 * Example #5: When I sort the listing by "Topseller"
 *
 * Fails with: The listing has no sorting "Newest".
 * Hint: The sortings it offers are listed above.
 */
When(/^(I |we )*sort the listing by "([^"]*)"$/, async function (pronounCase, label) {
  const select = this.page.getByRole('combobox', { name: 'Sorting', exact: true });
  const options = await select.locator('option').allInnerTexts().catch(() => []);
  if (!options.map((o) => o.trim()).includes(label)) {
    throw h.failure(this.page, `The listing has no sorting "${label}".`, { found: options.map((o) => o.trim()).join(', ') || 'no sorting list on the page', hint: 'The sortings it offers are listed above.' });
  }
  await afterListingChange(this.page, () => select.selectOption({ label }));
});

/**
 * Search the shop with the search box of the header: type the words and press Enter; the search page opens.
 *
 * Example #1: When I search the shop for "main product"
 * Example #2: When I search the shop for "variant"
 * Example #3: When we search the shop for "SWDEMO10005"
 * Example #4: And I search the shop for "nothing-like-this"
 * Example #5: When search the shop for "properties"
 *
 */
When(/^(I |we )*search the shop for "([^"]*)"$/, async function (pronounCase, words) {
  if (!this.page.url().startsWith(h.base(this)) || this.page.url().startsWith(h.url(this, '/admin'))) await h.go(this.page, h.url(this, '/'));
  const box = this.page.getByRole('searchbox', { name: 'Enter search term...' });
  await box.fill(words);
  await Promise.all([
    this.page.waitForURL(/\/search\?/, { timeout: h.WAIT.page }),
    box.press('Enter'),
  ]);
  await h.settle(this.page);
});

/**
 * Type words in the search box of the header and wait for its suggestions (the shop suggests from the third letter).
 *
 * Example #1: When I type "main prod" in the search box
 * Example #2: When I type "variant" in the search box
 * Example #3: When we type "properties" in the search box
 * Example #4: And I type "nothing-like-this" in the search box
 * Example #5: When type "SWDEMO" in the search box
 *
 */
When(/^(I |we )*type "([^"]*)" in the search box$/, async function (pronounCase, words) {
  if (!this.page.url().startsWith(h.base(this)) || this.page.url().startsWith(h.url(this, '/admin'))) await h.go(this.page, h.url(this, '/'));
  const box = this.page.getByRole('searchbox', { name: 'Enter search term...' });
  await box.fill('');
  await Promise.all([
    this.page.waitForResponse((r) => /\/suggest\?/.test(r.url()), { timeout: h.WAIT.request }).catch(() => null),
    box.pressSequentially(words, { delay: 30 }),
  ]);
  await h.settle(this.page);
});

/**
 * The search box's suggestions include (or, with "not", do not include) a product, by its name.
 *
 * Example #1: Then the search suggestions should include "Main product"
 * Example #2: Then the search suggestions should not include "Variant product"
 * Example #3: And the search suggestions should include "Main product with properties"
 * Example #4: Then the search suggestions should include "Variant product"
 * Example #5: Then the search suggestions should not include "Main product"
 *
 * Fails with: The search suggestions do not include "Variant product".
 * Hint: The suggestions are listed above; type at least three letters.
 */
Then(/^the search suggestions should( not)? include "([^"]*)"$/, async function (not, name) {
  const read = async () => (await this.page.locator('#search-suggest-listbox .search-suggest-product-name').allInnerTexts()).map((t) => t.trim());
  const ok = await h.until(async () => ((await read()).includes(name) === !not ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The search suggestions ${not ? 'still include' : 'do not include'} "${name}".`, { found: (await read()).join(', ') || 'no suggestion', hint: 'The suggestions are listed above; type at least three letters.' });
});

/**
 * The search page says how many products the search found ("5 products found for …").
 *
 * Example #1: Then the search should find 5 products
 * Example #2: Then the search should find 1 product
 * Example #3: And the search should find 0 products
 * Example #4: Then the search should find 2 products
 * Example #5: Then the search should find 3 products
 *
 * Fails with: The search found 1 product, not 2.
 * Hint: The heading of the search page says what it found.
 */
Then(/^the search should find (\d+) products?$/, async function (count) {
  const read = async () => {
    const heading = await h.text(this.page.locator('main h1').first());
    // "5 products found for …", "One product found for …", "0 products found for …".
    const m = heading.match(/^(\d+|no|one)\s+products?\s+found/i);
    if (m) return /^\d+$/.test(m[1]) ? Number(m[1]) : (/one/i.test(m[1]) ? 1 : 0);
    return /no products? found|not find any/i.test(heading) || /no products? found|not find any/i.test(await h.text(this.page.locator('main'))) ? 0 : -1;
  };
  const ok = await h.until(async () => ((await read()) === Number(count) ? 'yes' : ''), h.WAIT.element);
  if (!ok) {
    const n = await read();
    throw h.failure(this.page, n < 0 ? 'The page is not a search page.' : `The search found ${n} product${n === 1 ? '' : 's'}, not ${count}.`, { found: await h.text(this.page.locator('main h1').first()), hint: 'The heading of the search page says what it found.' });
  }
});

/**
 * Open the page of a product: its link on the page when the page shows one, otherwise found through the shop's search.
 *
 * Example #1: When I open the product "Variant product"
 * Example #2: When I open the product "Main product"
 * Example #3: When we open the product "Main product with properties"
 * Example #4: And I open the product "Main product, free shipping with highlighting"
 * Example #5: When open the product "Main product with advanced prices"
 *
 * Fails with: The shop has no product "Garden chair" to open.
 * Hint: The search found the products listed above; give the product's name as the shop shows it.
 */
When(/^(I |we )*open the product "([^"]*)"$/, async function (pronounCase, name) {
  const link = () => this.page.locator('.product-box a.product-name, .search-suggest-product-link').filter({ hasText: new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first();
  if (!(await link().isVisible().catch(() => false))) {
    await h.go(this.page, h.url(this, `/search?search=${encodeURIComponent(name)}`));
  }
  if (!(await link().isVisible().catch(() => false))) {
    throw h.failure(this.page, `The shop has no product "${name}" to open.`, { found: (await listing(this.page)).join(', ') || 'no product found', hint: 'The search found the products listed above; give the product\'s name as the shop shows it.' });
  }
  await h.clickAndSettle(this.page, link());
});

/**
 * The product page shows this product: its heading is the name.
 *
 * Example #1: Then I should be on the product page of "Variant product"
 * Example #2: Then I should be on the product page of "Main product"
 * Example #3: And we should be on the product page of "Main product with properties"
 * Example #4: Then I should be on the product page of "Main product with advanced prices"
 * Example #5: Then should be on the product page of "Variant product"
 *
 * Fails with: The page is not the product page of "Main product".
 * Hint: A product page has the product's name as its heading and an "Add to shopping cart" button.
 */
Then(/^(I |we )*should be on the product page of "([^"]*)"$/, async function (pronounCase, name) {
  const ok = await h.until(async () => (await h.text(this.page.locator('.product-detail-name, main h1').first())) === name && (await this.page.locator('.product-detail-buy, .buy-widget').count()) > 0, h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The page is not the product page of "${name}".`, { found: await h.text(this.page.locator('main h1').first()), hint: 'A product page has the product\'s name as its heading and an "Add to shopping cart" button.' });
});

/**
 * Choose an option of a variant group on the product page ("Select Colour", "Select Size"): the shop switches to the
 * variant and loads its page.
 *
 * Example #1: When I choose "Red" as the "Colour"
 * Example #2: When I choose "XL" as the "Size"
 * Example #3: When we choose "White" as the "Colour"
 * Example #4: And I choose "M" as the "Size"
 * Example #5: When choose "Blue" as the "Colour"
 *
 * Fails with: The product has no option "Green" for "Colour".
 * Hint: The options it has are listed above.
 */
When(/^(I |we )*choose "([^"]*)" as the "([^"]*)"$/, async function (pronounCase, option, group) {
  const fieldset = this.page.getByRole('group', { name: `Select ${group}`, exact: true });
  if (!(await fieldset.count())) {
    const groups = await this.page.locator('.product-detail-configurator-group-title').allInnerTexts();
    throw h.failure(this.page, `The product has no variant group "${group}".`, { found: groups.map((g) => g.replace(/^Select\s*/, '').trim()).join(', ') || 'no variants', hint: 'The groups it has are listed above.' });
  }
  const radio = fieldset.getByRole('radio', { name: option, exact: true });
  if (!(await radio.count())) {
    const all = await fieldset.getByRole('radio').evaluateAll((es) => es.map((e) => (document.getElementById(e.getAttribute('aria-labelledby')) || e).innerText || e.value));
    throw h.failure(this.page, `The product has no option "${option}" for "${group}".`, { found: all.map((a) => String(a).trim()).join(', '), hint: 'The options it has are listed above.' });
  }
  if (await radio.isChecked()) return;
  const id = await radio.getAttribute('id');
  // The option's input is hidden behind its label (an image or a text): a person clicks the label.
  await Promise.all([
    this.page.waitForResponse((r) => /\/detail\/[0-9a-f]+\/switch/.test(r.url()), { timeout: h.WAIT.request }).catch(() => null),
    this.page.locator(`label[for="${id}"]`).click(),
  ]);
  await this.page.waitForLoadState('load').catch(() => {});
  await h.until(async () => this.page.getByRole('group', { name: `Select ${group}`, exact: true }).getByRole('radio', { name: option, exact: true }).isChecked(), h.WAIT.page);
  await h.settle(this.page);
});

/**
 * The option of a variant group chosen on the product page.
 *
 * Example #1: Then the chosen "Colour" should be "Red"
 * Example #2: Then the chosen "Size" should be "M"
 * Example #3: And the chosen "Colour" should be "Blue"
 * Example #4: Then the chosen "Size" should be "XL"
 * Example #5: Then the chosen "Colour" should be "White"
 *
 * Fails with: The chosen "Colour" is "Blue", not "Red".
 * Hint: The shop opens a variant with its own options chosen.
 */
Then(/^the chosen "([^"]*)" should be "([^"]*)"$/, async function (group, option) {
  const fieldset = this.page.getByRole('group', { name: `Select ${group}`, exact: true });
  const read = async () => fieldset.locator('input:checked').evaluate((e) => ((document.getElementById(e.getAttribute('aria-labelledby')) || {}).innerText || '').trim()).catch(() => '');
  const ok = await h.until(async () => ((await read()) === option ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The chosen "${group}" is ${(await read()) ? `"${await read()}"` : 'nothing'}, not "${option}".`, { hint: 'The shop opens a variant with its own options chosen.' });
});

/**
 * The product number the product page shows ("Product number: SWDEMO10005.3"); a variant has its own.
 *
 * Example #1: Then the product number should be "SWDEMO10005.3"
 * Example #2: Then the product number should be "SWDEMO10001"
 * Example #3: And the product number should be "SWDEMO10005.1"
 * Example #4: Then the product number should be "SWDEMO10007.2"
 * Example #5: Then the product number should be "SWDEMO10002"
 *
 * Fails with: The product number is "SWDEMO10005.1", not "SWDEMO10005.3".
 * Hint: The number belongs to the variant chosen.
 */
Then(/^the product number should be "([^"]*)"$/, async function (number) {
  const read = async () => (await h.text(this.page.locator('.product-detail-ordernumber').first())).replace(/^Product number:\s*/i, '');
  const ok = await h.until(async () => ((await read()) === number ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The product number is "${await read()}", not "${number}".`, { hint: 'The number belongs to the variant chosen.' });
});

/**
 * The price the product page shows, as the shop writes it ("€19.99").
 *
 * Example #1: Then the product price should be "€19.99"
 * Example #2: Then the product price should be "€495.95"
 * Example #3: And the product price should be "€20.00"
 * Example #4: Then the product price should be "€19.99"
 * Example #5: Then the product price should be "€495.95"
 *
 * Fails with: The product price is "€19.99", not "€20.00".
 * Hint: A list or graduated price shows beside the price; this step reads the price itself.
 */
Then(/^the product price should be "([^"]*)"$/, async function (price) {
  const read = async () => (await h.text(this.page.locator('.product-detail-price').first())).replace(/\*$/, '').trim();
  const ok = await h.until(async () => (h.holds(await read(), price) ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The product price is "${await read()}", not "${price}".`, { hint: 'A list or graduated price shows beside the price; this step reads the price itself.' });
});

/**
 * Open a page of the storefront that does not exist, and read the shop's own "Page not found" page, with its status.
 *
 * Example #1: Then the path "/no-such-page" should show the page not found page
 * Example #2: Then the path "/Clothing/Nothing-here/" should show the page not found page
 * Example #3: And the path "/detail/0000" should show the page not found page
 * Example #4: Then the path "/a/b/c" should show the page not found page
 * Example #5: Then the path "/missing" should show the page not found page
 *
 * Fails with: The path "/" answered 200, not 404.
 * Hint: A path of the shop answers 404 with its own "Page not found" page; a debug page means the shop runs in dev mode.
 */
Then(/^the path "([^"]*)" should show the page not found page$/, async function (path) {
  const response = await h.go(this.page, h.url(this, path));
  const status = response ? response.status() : 0;
  if (status !== 404) throw h.failure(this.page, `The path "${path}" answered ${status}, not 404.`, { hint: 'A path of the shop answers 404 with its own "Page not found" page.' });
  const heading = await h.text(this.page.locator('main h1').first());
  if (heading !== 'Page not found') {
    throw h.failure(this.page, `The path "${path}" answered 404 without the shop's "Page not found" page.`, { found: heading || await h.text(this.page.locator('h1').first()), hint: 'A debug page means the shop runs in dev mode (APP_ENV=dev); a live shop runs with APP_ENV=prod.' });
  }
});
