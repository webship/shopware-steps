'use strict';

// Cart step definitions in the storefront: adding a product (with a quantity) from its page or from a listing, the
// off-canvas cart that opens then, the cart page, the quantity of an item, removing an item, a promotion code, the
// cart's messages and its total, and emptying the cart.
//
// The same steps work in the off-canvas cart while it is open and on the cart and checkout pages otherwise: their items
// carry the same names ("Quantity of <product>", "Remove <product> from shopping cart"). A change of the cart sends a
// request, marks the item with `has-element-loader`, and reloads the cart; the steps wait for those.

const { Given, When, Then } = require('@cucumber/cucumber');
const h = require('./shopware-helpers');

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The cart on the page: the off-canvas cart while it is open, else the page's main content (the cart or checkout page). */
async function cartArea(page) {
  const offcanvas = page.locator('.offcanvas.cart-offcanvas.show');
  if (await offcanvas.isVisible().catch(() => false)) return offcanvas;
  return page.locator('main');
}

/** The items of the cart on the page: [{ name, quantity }] (a promotion has no quantity). */
async function items(page) {
  const area = await cartArea(page);
  return area.locator('.line-item').evaluateAll((es) => es.map((e) => {
    const q = e.querySelector('input[type="number"], .js-quantity-selector, input[name="quantity"], select.js-quantity-select');
    const remove = e.querySelector('button[aria-label^="Remove "]');
    const label = remove ? remove.getAttribute('aria-label').replace(/^Remove\s+/, '').replace(/\s+from shopping cart$/, '') : '';
    const name = label || ((e.querySelector('.line-item-label') || {}).innerText || '').trim();
    return { name, quantity: q ? Number(q.value) : null, promotion: /\bline-item-(promotion|discount)\b/.test(e.className) || !q };
  })).catch(() => []);
}

/** The cart's own sentence about itself ("Shopping cart contains 2 items. The cart total value is €446.35."). */
async function summary(page) {
  const area = await cartArea(page);
  const said = await area.locator('[role="status"], [role="alert"]').filter({ hasText: 'The cart total value is' }).first().innerText().catch(() => '');
  if (said) return said.replace(/\s+/g, ' ').trim();
  return (await page.locator('a[href$="/checkout/cart"]').filter({ hasText: 'The cart total value is' }).first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
}

/** Wait for a change of the cart: its request, the reload of the off-canvas cart or of the page, and the loaders. */
async function afterCartChange(page, action) {
  await Promise.all([
    page.waitForResponse((r) => /\/checkout\/(line-item|promotion|cart|offcanvas)/.test(r.url()) && r.request().method() !== 'GET', { timeout: h.WAIT.request }).catch(() => null),
    action(),
  ]);
  await page.waitForResponse((r) => /\/checkout\/offcanvas|\/checkout\/cart|\/widgets\/checkout\/info/.test(r.url()), { timeout: 3000 }).catch(() => null);
  await h.settle(page);
}

/**
 * Add the product of the product page to the cart with its "Add to shopping cart" button, after setting the quantity
 * when the step gives one. The off-canvas cart opens.
 *
 * Example #1: When I add the product to the cart
 * Example #2: When I add 2 of the product to the cart
 * Example #3: When we add the product to the cart
 * Example #4: And I add 3 of the product to the cart
 * Example #5: When add the product to the cart
 *
 * Fails with: The page has no "Add to shopping cart" button: it is not a product page, or the product cannot be bought.
 * Hint: Open a product first ("When I open the product "Main product"").
 */
When(/^(I |we )*add (?:(\d+) of )?the product to the cart$/, async function (pronounCase, quantity) {
  const buy = this.page.locator('.product-detail-buy, .buy-widget').first();
  const button = buy.getByRole('button', { name: 'Add to shopping cart', exact: true });
  if (!(await button.isVisible().catch(() => false))) {
    throw h.failure(this.page, 'The page has no "Add to shopping cart" button: it is not a product page, or the product cannot be bought.', { hint: 'Open a product first ("When I open the product "Main product"").' });
  }
  if (quantity) {
    const field = buy.getByRole('spinbutton', { name: 'Quantity', exact: true });
    if (await field.count()) await field.fill(String(quantity));
    else await buy.locator('select.js-quantity-select, select[name*="quantity"]').selectOption(String(quantity));
  }
  this.swCartUsed = true;
  await afterCartChange(this.page, () => button.click());
  await this.page.locator('.offcanvas.cart-offcanvas.show').waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {});
  await h.settle(this.page);
});

/**
 * Add a product of the listing on the page to the cart with the "Add to shopping cart" button of its box. The
 * off-canvas cart opens.
 *
 * Example #1: When I add "Main product" to the cart from the listing
 * Example #2: When we add "Main product with properties" to the cart from the listing
 * Example #3: And I add "Main product, free shipping with highlighting" to the cart from the listing
 * Example #4: When add "Main product" to the cart from the listing
 * Example #5: When I add "Main product with advanced prices" to the cart from the listing
 *
 * Fails with: The listing has no product "Garden chair" with an "Add to shopping cart" button.
 * Hint: A product with variants is added from its own page; the listing shows the products listed above.
 */
When(/^(I |we )*add "([^"]*)" to the cart from the listing$/, async function (pronounCase, name) {
  const box = this.page.locator('.product-box').filter({ has: this.page.locator('.product-name', { hasText: new RegExp(`^\\s*${escape(name)}\\s*$`) }) }).first();
  const button = box.getByRole('button', { name: 'Add to shopping cart', exact: true });
  if (!(await button.isVisible().catch(() => false))) {
    const names = await this.page.locator('.product-box .product-name').allInnerTexts().catch(() => []);
    throw h.failure(this.page, `The listing has no product "${name}" with an "Add to shopping cart" button.`, { found: names.map((n) => n.trim()).join(', ') || 'no product', hint: 'A product with variants is added from its own page; the listing shows the products listed above.' });
  }
  this.swCartUsed = true;
  await afterCartChange(this.page, () => button.click());
  await this.page.locator('.offcanvas.cart-offcanvas.show').waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {});
  await h.settle(this.page);
});

/**
 * The off-canvas cart is open (or, with "not", closed).
 *
 * Example #1: Then the cart panel should be open
 * Example #2: Then the cart panel should not be open
 * Example #3: And the cart panel should be open
 * Example #4: Then the cart panel should not be open
 * Example #5: And the cart panel should not be open
 *
 * Fails with: The cart panel is not open.
 * Hint: Adding a product opens it; "Continue shopping" closes it.
 */
Then(/^the cart panel should( not)? be open$/, async function (not) {
  const panel = this.page.locator('.offcanvas.cart-offcanvas.show');
  const ok = await h.until(async () => ((await panel.isVisible().catch(() => false)) === !not ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, not ? 'The cart panel is still open.' : 'The cart panel is not open.', { hint: 'Adding a product opens it; "Continue shopping" closes it.' });
});

/**
 * Close the off-canvas cart with its "Continue shopping" button.
 *
 * Example #1: When I continue shopping
 * Example #2: When we continue shopping
 * Example #3: And I continue shopping
 * Example #4: When continue shopping
 * Example #5: Then I continue shopping
 *
 * Fails with: The cart panel is not open.
 * Hint: Adding a product opens it.
 */
When(/^(I |we )*continue shopping$/, async function (pronounCase) {
  const panel = this.page.locator('.offcanvas.cart-offcanvas.show');
  if (!(await panel.isVisible().catch(() => false))) throw h.failure(this.page, 'The cart panel is not open.', { hint: 'Adding a product opens it.' });
  await panel.getByRole('button', { name: 'Continue shopping', exact: true }).click();
  await panel.waitFor({ state: 'hidden', timeout: h.WAIT.element });
});

/**
 * Open the cart page (from the off-canvas cart's "Display shopping cart" link when it is open).
 *
 * Example #1: When I open the cart page
 * Example #2: When we open the cart page
 * Example #3: And I open the cart page
 * Example #4: When open the cart page
 * Example #5: Then I open the cart page
 *
 */
When(/^(I |we )*open the cart page$/, async function (pronounCase) {
  const link = this.page.locator('.offcanvas.cart-offcanvas.show').getByRole('link', { name: 'Display shopping cart', exact: true });
  if (await link.isVisible().catch(() => false)) await h.clickAndSettle(this.page, link);
  else await h.go(this.page, h.url(this, '/checkout/cart'));
});

/**
 * The cart holds (or, with "not", does not hold) a product, by its name; with a number, exactly that quantity of it.
 *
 * Example #1: Then the cart should contain "Variant product"
 * Example #2: Then the cart should contain 2 of "Variant product"
 * Example #3: Then the cart should not contain "Main product"
 * Example #4: And the cart should contain 1 of "Main product"
 * Example #5: Then the cart should contain the promotion "Test ten off"
 *
 * Fails with: The cart holds 1 of "Variant product", not 2.
 * Hint: The cart holds the items listed above.
 */
Then(/^the cart should( not)? contain (?:(\d+) of |(the promotion) )?"([^"]*)"$/, async function (not, quantity, promotion, name) {
  const check = async () => {
    const all = await items(this.page);
    const item = all.find((i) => i.name === name && (!promotion || i.promotion));
    if (not) return item ? '' : 'yes';
    if (!item) return '';
    return quantity === undefined || quantity === null || item.quantity === Number(quantity) ? 'yes' : '';
  };
  if (!(await h.until(check, h.WAIT.element))) {
    const all = await items(this.page);
    const item = all.find((i) => i.name === name);
    const found = all.map((i) => (i.quantity === null ? i.name : `${i.quantity} × ${i.name}`)).join(', ') || 'nothing';
    if (not) throw h.failure(this.page, `The cart still holds "${name}".`, { found, hint: 'Remove it with "When I remove "…" from the cart".' });
    if (item && quantity !== undefined && quantity !== null) throw h.failure(this.page, `The cart holds ${item.quantity} of "${name}", not ${quantity}.`, { found, hint: 'The cart holds the items listed above.' });
    throw h.failure(this.page, `The cart does not hold ${promotion ? 'the promotion ' : ''}"${name}".`, { found, hint: 'The cart holds the items listed above.' });
  }
});

/**
 * Change the quantity of an item of the cart: type it in the item's quantity field and leave the field; the cart
 * updates.
 *
 * Example #1: When I change the quantity of "Variant product" in the cart to 3
 * Example #2: When we change the quantity of "Main product" in the cart to 2
 * Example #3: And I change the quantity of "Variant product" in the cart to 1
 * Example #4: When change the quantity of "Main product" in the cart to 4
 * Example #5: When I change the quantity of "Main product with properties" in the cart to 2
 *
 * Fails with: The cart has no item "Main product" with a quantity to change.
 * Hint: The cart holds the items listed above.
 */
When(/^(I |we )*change the quantity of "([^"]*)" in the cart to (\d+)$/, async function (pronounCase, name, quantity) {
  const area = await cartArea(this.page);
  const field = area.getByRole('spinbutton', { name: `Quantity of ${name}`, exact: true });
  if (!(await field.count())) {
    const select = area.getByRole('combobox', { name: `Quantity of ${name}`, exact: true });
    if (await select.count()) {
      await afterCartChange(this.page, () => select.selectOption(String(quantity)));
      return;
    }
    throw h.failure(this.page, `The cart has no item "${name}" with a quantity to change.`, { found: (await items(this.page)).map((i) => i.name).join(', ') || 'nothing', hint: 'The cart holds the items listed above.' });
  }
  await field.fill(String(quantity));
  await afterCartChange(this.page, () => field.press('Enter'));
});

/**
 * Remove an item (a product or a promotion) from the cart with its "Remove … from shopping cart" button.
 *
 * Example #1: When I remove "Variant product" from the cart
 * Example #2: When we remove "Main product" from the cart
 * Example #3: And I remove "Test ten off" from the cart
 * Example #4: When remove "Main product with properties" from the cart
 * Example #5: When I remove "Main product" from the cart
 *
 * Fails with: The cart has no item "Garden chair" to remove.
 * Hint: The cart holds the items listed above.
 */
When(/^(I |we )*remove "([^"]*)" from the cart$/, async function (pronounCase, name) {
  const area = await cartArea(this.page);
  const button = area.getByRole('button', { name: `Remove ${name} from shopping cart`, exact: true });
  if (!(await button.count())) {
    throw h.failure(this.page, `The cart has no item "${name}" to remove.`, { found: (await items(this.page)).map((i) => i.name).join(', ') || 'nothing', hint: 'The cart holds the items listed above.' });
  }
  await afterCartChange(this.page, () => button.first().click());
});

/**
 * Apply a promotion code to the cart with its "Promo code" field.
 *
 * Example #1: When I apply the promotion code "TENOFF"
 * Example #2: When we apply the promotion code "NO-SUCH-CODE"
 * Example #3: And I apply the promotion code "TENOFF"
 * Example #4: When apply the promotion code "WRONG"
 * Example #5: When I apply the promotion code "NOPE"
 *
 * Fails with: The cart on the page has no "Promo code" field.
 * Hint: Open the cart first: add a product, or "When I open the cart page".
 */
When(/^(I |we )*apply the promotion code "([^"]*)"$/, async function (pronounCase, code) {
  const area = await cartArea(this.page);
  const field = area.getByRole('textbox', { name: 'Promo code', exact: true });
  if (!(await field.count())) throw h.failure(this.page, 'The cart on the page has no "Promo code" field.', { hint: 'Open the cart first: add a product, or "When I open the cart page".' });
  await field.fill(code);
  const submit = field.locator('xpath=ancestor::form[1]').locator('button[type="submit"], button').first();
  await afterCartChange(this.page, () => submit.click());
});

/**
 * The cart shows this message (a success or a refusal: "2 products added to your shopping cart.", "Promo code added
 * successfully.", 'Promo code "NOPE" could not be found.').
 *
 * Example #1: Then the cart should say "2 products added to your shopping cart."
 * Example #2: Then the cart should say "Promo code added successfully."
 * Example #3: Then the cart should say "Promo code \"NOPE\" could not be found."
 * Example #4: And the cart should say "added to your shopping cart"
 * Example #5: Then the cart should say "could not be found"
 *
 * Fails with: The cart does not say "Promo code added successfully.".
 * Hint: The cart's messages are listed above; they last until the cart reloads.
 */
Then(/^the cart should say "((?:[^"\\]|\\.)*)"$/, async function (raw) {
  const message = raw.replace(/\\"/g, '"');
  const read = async () => {
    const area = await cartArea(this.page);
    return (await area.locator('[role="alert"], .alert').allInnerTexts().catch(() => [])).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
  };
  const ok = await h.until(async () => ((await read()).some((t) => h.holds(t, message)) ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The cart does not say "${message}".`, { found: (await read()).join(' | ') || 'no message', hint: 'The cart\'s messages are listed above; they last until the cart reloads.' });
});

/**
 * The total value of the cart, as the shop writes it ("€59.97"), read from the cart's own summary sentence (or the
 * header's cart button).
 *
 * Example #1: Then the cart total should be "€59.97"
 * Example #2: Then the cart total should be "€0.00"
 * Example #3: And the cart total should be "€446.35"
 * Example #4: Then the cart total should be "€39.98"
 * Example #5: Then the cart total should be "€495.95"
 *
 * Fails with: The cart total is "€39.98", not "€59.97".
 * Hint: The total counts the products, the promotions and the shipping costs.
 */
Then(/^the cart total should be "([^"]*)"$/, async function (total) {
  const read = async () => ((await summary(this.page)).match(/The cart total value is\s*(.+?)\.?$/) || [])[1] || '';
  const ok = await h.until(async () => ((await read()) === total ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The cart total is ${(await read()) ? `"${await read()}"` : 'not shown'}, not "${total}".`, { found: await summary(this.page), hint: 'The total counts the products, the promotions and the shipping costs.' });
});

/**
 * Empty the cart of the browser's session (every item removed on the cart page): a clean start for a scenario.
 *
 * Example #1: Given the cart is empty
 * Example #2: And the cart is empty
 * Example #3: Given the cart is empty
 * Example #4: When the cart is empty
 * Example #5: And the cart is empty
 *
 * Fails with: The cart still holds "Main product".
 * Hint: An item the cart page cannot remove stays; open the cart page in a browser.
 */
Given(/^the cart is empty$/, async function () {
  await h.emptyCart(this);
  const left = await items(this.page);
  if (left.length) throw h.failure(this.page, `The cart still holds "${left[0].name}".`, { hint: 'An item the cart page cannot remove stays; open the cart page in a browser.' });
});

/**
 * Go to the checkout from the cart: the off-canvas cart's or the cart page's "Go to checkout" link. A visitor is asked
 * for the details first; a signed-in customer comes to the confirmation page.
 *
 * Example #1: When I go to the checkout
 * Example #2: When we go to the checkout
 * Example #3: And I go to the checkout
 * Example #4: When go to the checkout
 * Example #5: Then I go to the checkout
 *
 * Fails with: The cart on the page offers no "Go to checkout": it is empty, or not open.
 * Hint: Add a product first.
 */
When(/^(I |we )*go to the checkout$/, async function (pronounCase) {
  const area = await cartArea(this.page);
  const link = area.getByRole('link', { name: 'Go to checkout', exact: true });
  if (!(await link.isVisible().catch(() => false))) {
    throw h.failure(this.page, 'The cart on the page offers no "Go to checkout": it is empty, or not open.', { hint: 'Add a product first.' });
  }
  await h.clickAndSettle(this.page, link.first());
});
