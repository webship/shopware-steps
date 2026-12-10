'use strict';

// Checkout step definitions in the storefront: the details a guest gives (no account is made: the "Create a customer
// account." box stays unticked), the refusal of an empty form, the confirmation page (the terms, the payment and
// shipping methods of the shop's own, free, built-in kinds), placing the order, the order's confirmation page and email,
// and the customer account (its pages, its orders, its addresses).
//
// What a scenario places is removed at its end (the order, and the guest customer a guest checkout makes), through the
// shop's Admin API, by the manager (shopware-helpers.js).

const { When, Then } = require('@cucumber/cucumber');
const h = require('./shopware-helpers');

/**
 * Give the checkout's details as a guest: first and last name, an email address and an address in the shop's default
 * country, with "Create a customer account." left unticked, then "Continue". The confirmation page opens. The guest
 * customer the shop makes for the order is removed at the end of the scenario.
 *
 * Example #1: When I check out as a guest with the email address "guest@example.org"
 * Example #2: When we check out as a guest with the email address "visitor@example.org"
 * Example #3: And I check out as a guest with the email address "guest@example.com"
 * Example #4: When check out as a guest with the email address "guest@example.org"
 * Example #5: When I check out as a guest with the email address "shopper@example.org"
 *
 * Fails with: The checkout does not ask for a guest's details: the page is not the checkout's details page.
 * Hint: Go to the checkout as a visitor first ("Given I am not logged in", then "When I go to the checkout").
 */
When(/^(I |we )*check out as a guest with the email address "([^"]*)"$/, async function (pronounCase, email) {
  const page = this.page;
  if (!/\/checkout\/register/.test(page.url())) {
    throw h.failure(page, 'The checkout does not ask for a guest\'s details: the page is not the checkout\'s details page.', { hint: 'Go to the checkout as a visitor first ("Given I am not logged in", then "When I go to the checkout").' });
  }
  const form = page.locator('main form.register-form, main form').filter({ has: page.getByRole('textbox', { name: 'Email address', exact: true }) }).first();
  const account = form.getByRole('checkbox', { name: 'Create a customer account.', exact: true });
  if (await account.isChecked().catch(() => false)) await account.uncheck();
  await form.getByRole('textbox', { name: 'First name', exact: true }).fill('Gina');
  await form.getByRole('textbox', { name: 'Last name', exact: true }).fill('Guest');
  await form.getByRole('textbox', { name: 'Email address', exact: true }).fill(email);
  await form.getByRole('textbox', { name: 'Street address', exact: true }).fill('2 Example Road');
  await form.getByRole('textbox', { name: 'Postal code', exact: true }).fill('10115');
  await form.getByRole('textbox', { name: 'City', exact: true }).fill('Berlin');
  this.swGuests.add(email);
  this.swMailTo.add(email);
  this.swCartUsed = true;
  await h.clickAndSettle(page, form.getByRole('button', { name: 'Continue', exact: true }));
  if (!/\/checkout\/confirm/.test(page.url())) {
    const errors = await page.locator('main .invalid-feedback').allInnerTexts().catch(() => []);
    throw h.failure(page, 'The checkout did not take the guest\'s details.', { found: errors.map((e) => e.trim()).filter(Boolean).join(' | ') || 'no message under the fields', hint: 'Read the messages under the fields of the form.' });
  }
});

/**
 * Send the checkout's details form with nothing filled in: the browser keeps the form and marks the fields it needs.
 *
 * Example #1: When I continue the checkout without my details
 * Example #2: When we continue the checkout without my details
 * Example #3: And I continue the checkout without my details
 * Example #4: When continue the checkout without my details
 * Example #5: When I continue the checkout without my details
 *
 * Fails with: The page is not the checkout's details page.
 * Hint: Go to the checkout as a visitor first.
 */
When(/^(I |we )*continue the checkout without my details$/, async function (pronounCase) {
  if (!/\/checkout\/register/.test(this.page.url())) throw h.failure(this.page, 'The page is not the checkout\'s details page.', { hint: 'Go to the checkout as a visitor first.' });
  await this.page.locator('main').getByRole('button', { name: 'Continue', exact: true }).click();
  await h.settle(this.page);
});

/**
 * Choose a payment method on the checkout's confirmation page (the shop's free built-in ones: Cash on delivery, Paid in
 * advance, Invoice); the page reloads with it.
 *
 * Example #1: When I choose the payment method "Paid in advance"
 * Example #2: When I choose the payment method "Invoice"
 * Example #3: When we choose the payment method "Cash on delivery"
 * Example #4: And I choose the payment method "Paid in advance"
 * Example #5: When choose the payment method "Invoice"
 *
 * Fails with: The checkout offers no payment method "Credit card".
 * Hint: It offers the methods listed above.
 */
When(/^(I |we )*choose the (payment|shipping) method "([^"]*)"$/, async function (pronounCase, kind, name) {
  const group = this.page.getByRole('group', { name: kind === 'payment' ? 'Payment method' : 'Shipping method', exact: true });
  const radio = group.getByRole('radio', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`) }).first();
  if (!(await radio.count())) {
    const all = await group.locator('strong').allInnerTexts().catch(() => []);
    throw h.failure(this.page, `The checkout offers no ${kind} method "${name}".`, { found: all.map((a) => a.trim()).join(', ') || 'none: the page is not the confirmation page', hint: 'It offers the methods listed above.' });
  }
  if (await radio.isChecked()) return;
  const id = await radio.getAttribute('id');
  await h.clickAndSettle(this.page, this.page.locator(`label[for="${id}"]`).first());
});

/**
 * The payment or shipping method chosen on the checkout's confirmation page.
 *
 * Example #1: Then the chosen payment method should be "Paid in advance"
 * Example #2: Then the chosen shipping method should be "Standard"
 * Example #3: And the chosen payment method should be "Cash on delivery"
 * Example #4: Then the chosen shipping method should be "Express"
 * Example #5: Then the chosen payment method should be "Invoice"
 *
 * Fails with: The chosen payment method is "Cash on delivery", not "Invoice".
 * Hint: A change of method reloads the page; the method stays with the session.
 */
Then(/^the chosen (payment|shipping) method should be "([^"]*)"$/, async function (kind, name) {
  const group = this.page.getByRole('group', { name: kind === 'payment' ? 'Payment method' : 'Shipping method', exact: true });
  const read = async () => group.locator('input:checked').evaluate((e) => {
    const box = e.closest('.payment-method, .shipping-method, .form-check');
    const strong = box && box.querySelector('strong');
    return (strong ? strong.innerText : '').trim();
  }).catch(() => '');
  const ok = await h.until(async () => ((await read()) === name ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The chosen ${kind} method is ${(await read()) ? `"${await read()}"` : 'none'}, not "${name}".`, { hint: 'A change of method reloads the page; the method stays with the session.' });
});

/**
 * Tick the box of the general terms and conditions on the checkout's confirmation page.
 *
 * Example #1: When I accept the terms and conditions
 * Example #2: When we accept the terms and conditions
 * Example #3: And I accept the terms and conditions
 * Example #4: When accept the terms and conditions
 * Example #5: Given I accept the terms and conditions
 *
 */
When(/^(I |we )*accept the terms and conditions$/, async function (pronounCase) {
  await this.page.getByRole('checkbox', { name: /general terms and conditions/ }).check();
});

/**
 * Place the order with the confirmation page's "Submit order" button. When the shop takes it, its "Thank you" page
 * opens; the order is removed at the end of the scenario. It asserts nothing more.
 *
 * Example #1: When I submit the order
 * Example #2: When we submit the order
 * Example #3: And I submit the order
 * Example #4: When submit the order
 * Example #5: Then I submit the order
 *
 * Fails with: The page has no "Submit order" button: it is not the checkout's confirmation page.
 * Hint: Go to the checkout first ("When I go to the checkout").
 */
When(/^(I |we )*submit the order$/, async function (pronounCase) {
  const button = this.page.getByRole('button', { name: 'Submit order', exact: true });
  if (!(await button.isVisible().catch(() => false))) throw h.failure(this.page, 'The page has no "Submit order" button: it is not the checkout\'s confirmation page.', { hint: 'Go to the checkout first ("When I go to the checkout").' });
  await button.click();
  await Promise.race([
    this.page.waitForURL(/\/checkout\/finish/, { timeout: h.WAIT.page }),
    h.until(async () => this.page.locator('#tos.is-invalid, :invalid').count(), h.WAIT.element),
  ]).catch(() => {});
  await h.settle(this.page);
  const id = (this.page.url().match(/orderId=([0-9a-f]{32})/) || [])[1];
  if (id) this.swOrders.add(id);
});

/**
 * The order was placed: the shop's "Thank you for your order" page shows, with the order's number.
 *
 * Example #1: Then the order should be placed
 * Example #2: And the order should be placed
 * Example #3: Then the order should be placed
 * Example #4: And the order should be placed
 * Example #5: Then the order should be placed
 *
 * Fails with: The order was not placed: the page is "Complete order".
 * Hint: The confirmation page names what is missing: the terms, a payment method, or an item that cannot be bought.
 */
Then(/^the order should be placed$/, async function () {
  const ok = await h.until(async () => /\/checkout\/finish/.test(this.page.url()) && /thank you for your order/i.test(await h.text(this.page.locator('main h1').first())), h.WAIT.page);
  if (!ok) {
    const invalid = await this.page.locator('#tos').evaluate((e) => e.validationMessage).catch(() => '');
    throw h.failure(this.page, `The order was not placed: the page is "${await h.text(this.page.locator('main h1').first())}".`, { found: invalid || (await h.storefrontAlerts(this.page)).join(' | '), hint: 'The confirmation page names what is missing: the terms, a payment method, or an item that cannot be bought.' });
  }
  this.swOrderNumber = ((await h.text(this.page.locator('main'))).match(/order number:\s*#?(\S+)/i) || [])[1] || '';
});

/**
 * The order was not placed: the browser is still on the confirmation page, and the box of the terms says it must be
 * ticked.
 *
 * Example #1: Then the order should not be placed until the terms are accepted
 * Example #2: And the order should not be placed until the terms are accepted
 * Example #3: Then the order should not be placed until the terms are accepted
 * Example #4: And the order should not be placed until the terms are accepted
 * Example #5: Then the order should not be placed until the terms are accepted
 *
 * Fails with: The order was placed although the terms were not accepted.
 * Hint: The box of the general terms and conditions is required by the shop.
 */
Then(/^the order should not be placed until the terms are accepted$/, async function () {
  if (/\/checkout\/finish/.test(this.page.url())) throw h.failure(this.page, 'The order was placed although the terms were not accepted.', { hint: 'The box of the general terms and conditions is required by the shop.' });
  const said = await this.page.locator('#tos').evaluate((e) => !e.validity.valid && e.validationMessage).catch(() => '');
  if (!said) throw h.failure(this.page, 'The confirmation page does not ask for the terms to be accepted.', { hint: 'The box of the general terms and conditions is required by the shop.' });
});

/**
 * The "Thank you" page of the placed order shows this payment or shipping method.
 *
 * Example #1: Then the placed order should be paid with "Paid in advance"
 * Example #2: Then the placed order should be shipped with "Standard"
 * Example #3: And the placed order should be paid with "Cash on delivery"
 * Example #4: Then the placed order should be shipped with "Express"
 * Example #5: Then the placed order should be paid with "Invoice"
 *
 * Fails with: The placed order is paid with "Cash on delivery", not "Invoice".
 * Hint: The method chosen on the confirmation page is the order's.
 */
Then(/^the placed order should be (paid|shipped) with "([^"]*)"$/, async function (kind, name) {
  const label = kind === 'paid' ? 'Payment method' : 'Shipping method';
  const read = async () => ((await h.text(this.page.locator('main'))).match(new RegExp(`${label}:\\s*(.+?)(?:\\s+(?:Shipping method|Payment method):|\\s+Product information|$)`)) || [])[1] || '';
  const ok = await h.until(async () => ((await read()).trim() === name ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The placed order is ${kind} with ${(await read()) ? `"${(await read()).trim()}"` : 'nothing shown'}, not "${name}".`, { hint: 'The method chosen on the confirmation page is the order\'s.' });
});

/**
 * The shop sent the order confirmation email of the placed order to this address (read in the mail catcher, which the
 * shop's mail goes to; the shop sends it from its message queue, so the step waits for it). The mails sent to the
 * address are deleted at the end of the scenario.
 *
 * Example #1: Then the order confirmation email should be sent to "guest@example.org"
 * Example #2: Then the order confirmation email should be sent to "customer@example.com"
 * Example #3: And the order confirmation email should be sent to "visitor@example.org"
 * Example #4: Then the order confirmation email should be sent to "guest@example.com"
 * Example #5: And the order confirmation email should be sent to "shopper@example.org"
 *
 * Fails with: No order confirmation email reached "guest@example.org".
 * Hint: The shop sends its mail from its message queue: a worker must consume it (messenger:consume), and the mailer must point at the mail catcher.
 */
Then(/^the order confirmation email should be sent to "([^"]*)"$/, async function (address) {
  this.swMailTo.add(address);
  const found = await h.until(async () => (await h.mails(this, address)).find((m) => /order confirmation/i.test(m.subject)), h.WAIT.mail);
  if (!found) {
    const all = await h.mails(this, address).catch(() => []);
    throw h.failure(this.page, `No order confirmation email reached "${address}".`, { found: all.map((m) => m.subject).join(' | ') || 'no mail to that address', hint: 'The shop sends its mail from its message queue: a worker must consume it (messenger:consume), and the mailer must point at the mail catcher.' });
  }
});

/**
 * Open a page of the customer account from its menu: Overview, Your profile, Addresses, Orders.
 *
 * Example #1: When I open "Orders" in my account
 * Example #2: When I open "Addresses" in my account
 * Example #3: When we open "Your profile" in my account
 * Example #4: And I open "Overview" in my account
 * Example #5: When open "Orders" in my account
 *
 * Fails with: The account menu has no page "Wishlist".
 * Hint: The menu has the pages listed above; a visitor is sent to the login page.
 */
When(/^(I |we )*open "([^"]*)" in my account$/, async function (pronounCase, name) {
  if (!/\/account(\/|$)/.test(new URL(this.page.url()).pathname)) await h.go(this.page, h.url(this, '/account'));
  const nav = this.page.locator('main').getByRole('navigation', { name: 'Your account' });
  const link = nav.getByRole('link', { name, exact: true });
  if (!(await link.count())) {
    const all = await nav.getByRole('link').allInnerTexts().catch(() => []);
    throw h.failure(this.page, `The account menu has no page "${name}".`, { found: all.map((a) => a.trim()).join(', ') || 'no account menu: the session is a visitor\'s', hint: 'The menu has the pages listed above; a visitor is sent to the login page.' });
  }
  await h.clickAndSettle(this.page, link.first());
});

/**
 * The customer account's orders page lists the order placed in the scenario (by its number), or, with "no", no order.
 *
 * Example #1: Then my orders should list the placed order
 * Example #2: Then my orders should list no order
 * Example #3: And my orders should list the placed order
 * Example #4: Then my orders should list no order
 * Example #5: And my orders should list no order
 *
 * Fails with: My orders do not list the order 10002.
 * Hint: The orders page lists the account's orders, newest first.
 */
Then(/^my orders should list (the placed order|no order)$/, async function (which) {
  if (!/\/account\/order/.test(this.page.url())) await h.go(this.page, h.url(this, '/account/order'));
  const read = async () => h.text(this.page.locator('main'));
  if (which === 'no order') {
    const ok = await h.until(async () => (!/order number|Order:\s*\d/i.test(await read()) || /no orders/i.test(await read()) ? 'yes' : ''), h.WAIT.element);
    if (!ok) throw h.failure(this.page, 'My orders list an order.', { hint: 'An order a scenario placed is removed at its end.' });
    return;
  }
  const number = this.swOrderNumber;
  if (!number) throw h.friendly({ message: 'The scenario placed no order to look for.', hint: 'Place one first ("When I submit the order", then "Then the order should be placed").' });
  const ok = await h.until(async () => ((await read()).includes(number) ? 'yes' : ''), h.WAIT.element);
  if (!ok) throw h.failure(this.page, `My orders do not list the order ${number}.`, { found: (await read()).slice(0, 200), hint: 'The orders page lists the account\'s orders, newest first.' });
});

/**
 * The account's overview or addresses page shows this text in an address (the default billing or shipping address).
 *
 * Example #1: Then my default billing address should contain "1 Example Street"
 * Example #2: Then my default shipping address should contain "Berlin"
 * Example #3: And my default billing address should contain "10115 Berlin"
 * Example #4: Then my default shipping address should contain "Germany"
 * Example #5: Then my default billing address should contain "Casey Customer"
 *
 * Fails with: My default billing address does not contain "Hamburg".
 * Hint: The overview of the account shows both default addresses.
 */
Then(/^my default (billing|shipping) address should contain "([^"]*)"$/, async function (kind, value) {
  if (!/\/account$/.test(new URL(this.page.url()).pathname)) await h.go(this.page, h.url(this, '/account'));
  const heading = this.page.locator('main').getByRole('heading', { name: `Default ${kind} address`, exact: true });
  const card = heading.locator('xpath=ancestor::*[contains(@class,"card")][1]');
  let shown = await h.text(card);
  if (kind === 'shipping' && /equal to billing address/i.test(shown)) {
    shown = await h.text(this.page.locator('main').getByRole('heading', { name: 'Default billing address', exact: true }).locator('xpath=ancestor::*[contains(@class,"card")][1]'));
  }
  if (!h.holds(shown, value)) throw h.failure(this.page, `My default ${kind} address does not contain "${value}".`, { found: shown || 'no such address on the page', hint: 'The overview of the account shows both default addresses.' });
});
