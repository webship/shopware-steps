'use strict';

// Session step definitions: signing in with the users registry (a customer account in the storefront, an account of
// the administration in the administration), the two login forms and their refusals, signing out, who the session is,
// the registration form's refusals, and the cookie banner.
//
// The other step files: shopware-catalog.steps.js (the listing, its filters and sorting, search, the product page),
// shopware-cart.steps.js (the off-canvas cart, the cart page, promotion codes), shopware-checkout.steps.js (checkout,
// the order confirmation and its email, the customer account) and shopware-admin.steps.js (the administration).

const { Given, When, Then } = require('@cucumber/cucumber');
const h = require('./shopware-helpers');

/**
 * Sign in with an account of the users registry in cucumber.js (`worldParameters.users`), by its handle, and make sure
 * the session is that account's: a customer account (area "storefront") in the storefront, an account of the
 * administration (area "administration") in the administration. The first time in a run the account goes through the
 * login form; after that its session is put back.
 *
 * Example #1: Given I am a logged in user with the "customer" user
 * Example #2: Given I am a logged in user with the "administrator" user
 * Example #3: Given we are a logged in user with the "editor" user
 * Example #4: And I am a logged in user with the "customer" user
 * Example #5: When I am a logged in user with the "editor" user
 *
 * Fails with: The "customer" user could not sign in to the storefront: Could not find an account that matches the given credentials.
 * Hint: Check its username and password in worldParameters.users; the build of the shop makes the account "customer@example.com".
 */
Given(/^(I am|we are) a logged in user with the "([^"]*)" user$/, async function (pronounCase, handle) {
  await h.signInAs(this, handle);
});

/**
 * Sign in through the login form of its area with the username and the password of an account of the users registry,
 * and assert nothing: the step to use when the scenario is about the login itself.
 *
 * Example #1: When I log in with the "customer" user
 * Example #2: When I log in with the "editor" user
 * Example #3: When we log in with the "administrator" user
 * Example #4: And I log in with the "customer" user
 * Example #5: When log in with the "editor" user
 *
 */
When(/^(I |we )*log in with the "([^"]*)" user$/, async function (pronounCase, handle) {
  const user = h.resolveUser(this, handle);
  await h.dropSession(this);
  if (user.area === 'storefront') await h.submitStorefrontLogin(this.page, this, user.username, user.password);
  else await h.submitAdminLogin(this.page, this, user.username, user.password);
});

/**
 * Fill in the storefront's login form with an email address and a password as typed in the step, and send it. It
 * asserts nothing.
 *
 * Example #1: When I sign in to the shop as "customer@example.com" with the password "not-the-right-one"
 * Example #2: When I sign in to the shop as "nobody@example.com" with the password "whatever1"
 * Example #3: When we sign in to the shop as "customer@example.com" with the password "wrong-password"
 * Example #4: And I sign in to the shop as "nobody@example.org" with the password "x1234567"
 * Example #5: When sign in to the shop as "customer@example.com" with the password "nope12345"
 *
 */
When(/^(I |we )*sign in to the shop as "([^"]*)" with the password "([^"]*)"$/, async function (pronounCase, email, password) {
  await h.dropSession(this);
  await h.submitStorefrontLogin(this.page, this, email, password);
});

/**
 * Fill in the administration's login form with a user name and a password as typed in the step, and send it. It
 * asserts nothing.
 *
 * Example #1: When I log in to the administration as "editor" with the password "not-the-right-one"
 * Example #2: When I log in to the administration as "nobody" with the password "whatever"
 * Example #3: When we log in to the administration as "administrator" with the password "wrong"
 * Example #4: And I log in to the administration as "nobody" with the password "x"
 * Example #5: When log in to the administration as "editor" with the password "wrong-password"
 *
 */
When(/^(I |we )*log in to the administration as "([^"]*)" with the password "([^"]*)"$/, async function (pronounCase, username, password) {
  await h.dropSession(this);
  await h.submitAdminLogin(this.page, this, username, password);
});

/**
 * Forget the browser's sessions, the storefront's and the administration's: a visitor.
 *
 * Example #1: Given I am not logged in
 * Example #2: Given we are not logged in
 * Example #3: And I am not logged in
 * Example #4: When I am not logged in
 * Example #5: Given I am not logged in
 *
 */
Given(/^(I am|we are) not logged in$/, async function (pronounCase) {
  await h.dropSession(this);
});

/**
 * The storefront knows the session as this customer account of the users registry (its account pages open, with its
 * email address), or, with "not", as no customer at all.
 *
 * Example #1: Then I should be signed in to the shop as "customer"
 * Example #2: Then I should not be signed in to the shop
 * Example #3: Then we should be signed in to the shop as "customer"
 * Example #4: And I should not be signed in to the shop
 * Example #5: Then I should be signed in to the shop as "customer"
 *
 * Fails with: The storefront does not know the session as "customer@example.com"; it is a visitor's.
 * Hint: The login may have been refused: read the message on the login page.
 */
Then(/^(I |we )*should( not)? be signed in to the shop(?: as "([^"]*)")?$/, async function (pronounCase, not, handle) {
  if (not && handle) throw h.friendly({ message: 'A "should not be signed in" step names no account.', hint: 'Write "Then I should not be signed in to the shop".' });
  if (!not && !handle) throw h.friendly({ message: 'A "should be signed in" step names the account.', hint: 'Write "Then I should be signed in to the shop as "customer"".' });
  const who = await h.until(async () => {
    const c = await h.storefrontCustomer(this.page, this);
    return not ? (c ? '' : 'none') : (c && c.email ? c.email : '');
  }, h.WAIT.element);
  if (not) {
    if (who !== 'none') {
      const c = await h.storefrontCustomer(this.page, this);
      throw h.failure(this.page, `The storefront knows the session as "${c.email || c.name}"; it should be a visitor's.`, { hint: 'Sign out first ("When I sign out of the shop").' });
    }
    return;
  }
  const user = h.resolveUser(this, handle);
  if ((who || '').toLowerCase() !== user.username.toLowerCase()) {
    throw h.failure(this.page, `The storefront does not know the session as "${user.username}"; it is ${who ? `"${who}"'s` : 'a visitor\'s'}.`, { hint: 'The login may have been refused: read the message on the login page.' });
  }
});

/**
 * The administration knows the browser's session as this account of the users registry (its own API says so), or,
 * with "not", as no account at all.
 *
 * Example #1: Then I should be logged in to the administration as "editor"
 * Example #2: Then I should not be logged in to the administration
 * Example #3: Then we should be logged in to the administration as "administrator"
 * Example #4: And I should not be logged in to the administration
 * Example #5: Then I should be logged in to the administration as "administrator"
 *
 * Fails with: The administration does not know the session as "editor"; it has no session.
 * Hint: The login may have been refused: read the message on the login page.
 */
Then(/^(I |we )*should( not)? be logged in to the administration(?: as "([^"]*)")?$/, async function (pronounCase, not, handle) {
  if (not && handle) throw h.friendly({ message: 'A "should not be logged in" step names no account.', hint: 'Write "Then I should not be logged in to the administration".' });
  if (!not && !handle) throw h.friendly({ message: 'A "should be logged in" step names the account.', hint: 'Write "Then I should be logged in to the administration as "editor"".' });
  if (not) {
    const who = await h.until(async () => ((await h.adminUser(this)) ? '' : 'none'), h.WAIT.element);
    if (who !== 'none') throw h.failure(this.page, `The administration knows the session as "${await h.adminUser(this)}"; it should have none.`, { hint: 'Log out first ("When I log out of the administration").' });
    return;
  }
  const user = h.resolveUser(this, handle);
  const who = await h.until(() => h.adminUser(this), h.WAIT.element);
  if (who !== user.username) {
    throw h.failure(this.page, `The administration does not know the session as "${user.username}"; it ${who ? `is "${who}"'s` : 'has no session'}.`, { hint: 'The login may have been refused: read the message on the login page.' });
  }
});

/**
 * Sign out of the storefront with its "Log out" link (the account menu holds it on every page).
 *
 * Example #1: When I sign out of the shop
 * Example #2: When we sign out of the shop
 * Example #3: And I sign out of the shop
 * Example #4: Then I sign out of the shop
 * Example #5: When sign out of the shop
 *
 * Fails with: The storefront offers no "Log out": the session is a visitor's.
 * Hint: Sign in first ("Given I am a logged in user with the "customer" user").
 */
When(/^(I |we )*sign out of the shop$/, async function (pronounCase) {
  if (!/\/account/.test(this.page.url())) await h.go(this.page, h.url(this, '/account'));
  const out = this.page.locator('main a[href$="/account/logout"], main a.account-aside-btn').first();
  if (!(await out.isVisible().catch(() => false))) {
    throw h.failure(this.page, 'The storefront offers no "Log out": the session is a visitor\'s.', { hint: 'Sign in first ("Given I am a logged in user with the "customer" user").' });
  }
  await h.clickAndSettle(this.page, out);
  this.swSignedIn.storefront = '';
});

/**
 * Log out of the administration through the account menu at the foot of its main menu ("Logout").
 *
 * Example #1: When I log out of the administration
 * Example #2: When we log out of the administration
 * Example #3: And I log out of the administration
 * Example #4: Then I log out of the administration
 * Example #5: When log out of the administration
 *
 * Fails with: The administration has no account menu: no account is logged in.
 * Hint: Log in first ("Given I am a logged in user with the "editor" user").
 */
When(/^(I |we )*log out of the administration$/, async function (pronounCase) {
  if (!this.page.url().startsWith(h.url(this, '/admin'))) await h.goAdmin(this.page, this, '/sw/dashboard/index');
  const toggle = this.page.locator('.sw-admin-menu__user-actions-toggle');
  if (!(await toggle.isVisible().catch(() => false))) {
    throw h.failure(this.page, 'The administration has no account menu: no account is logged in.', { hint: 'Log in first ("Given I am a logged in user with the "editor" user").' });
  }
  await toggle.click();
  const item = this.page.getByRole('menuitem', { name: 'Logout' });
  await item.waitFor({ state: 'visible', timeout: h.WAIT.element });
  await item.click();
  await this.page.waitForURL(/#\/login/, { timeout: h.WAIT.page }).catch(() => {});
  await h.adminReady(this.page);
  this.swSignedIn.administration = '';
});

/**
 * The storefront's login form refused the sign-in: its message is on the page, and the browser is still on the login
 * page.
 *
 * Example #1: Then the shop should refuse the sign-in with "Could not find an account that matches the given credentials."
 * Example #2: Then the shop should refuse the sign-in with "Could not find an account"
 * Example #3: And the shop should refuse the sign-in with "matches the given credentials"
 * Example #4: Then the shop should refuse the sign-in with "Could not find an account that matches"
 * Example #5: Then the shop should refuse the sign-in with "given credentials"
 *
 * Fails with: The storefront did not refuse the sign-in with "Wrong password.".
 * Hint: The messages on the page are listed above; a sign-in that worked leaves the login page.
 */
Then(/^the shop should refuse the sign-in with "([^"]*)"$/, async function (message) {
  const said = await h.until(async () => {
    const all = await h.storefrontAlerts(this.page);
    return all.find((t) => h.holds(t, message));
  }, h.WAIT.element);
  if (!said || !/\/account\/login/.test(this.page.url())) {
    throw h.failure(this.page, `The storefront did not refuse the sign-in with "${message}".`, { found: (await h.storefrontAlerts(this.page)).join(' | ') || 'no message', hint: 'The messages on the page are listed above; a sign-in that worked leaves the login page.' });
  }
});

/**
 * The administration's login form refused the login: its error banner says so, and the browser is still on the login
 * page.
 *
 * Example #1: Then the administration should refuse the login with "Incorrect username or password."
 * Example #2: Then the administration should refuse the login with "Incorrect username or password"
 * Example #3: And the administration should refuse the login with "Incorrect username"
 * Example #4: Then the administration should refuse the login with "username or password"
 * Example #5: Then the administration should refuse the login with "Incorrect"
 *
 * Fails with: The administration did not refuse the login with "Wrong password.".
 * Hint: A login that worked opens the dashboard; the banner of the login page says why one was refused.
 */
Then(/^the administration should refuse the login with "([^"]*)"$/, async function (message) {
  const said = await h.until(async () => {
    const t = await h.adminLoginError(this.page);
    return h.holds(t, message) ? t : '';
  }, h.WAIT.element);
  if (!said || !/#\/login/.test(this.page.url())) {
    throw h.failure(this.page, `The administration did not refuse the login with "${message}".`, { found: (await h.adminLoginError(this.page)) || 'no message', hint: 'A login that worked opens the dashboard; the banner of the login page says why one was refused.' });
  }
});

/**
 * Send the storefront's registration form for a new customer account with the email address of an account of the
 * users registry (which exists), and the other fields filled in. The shop must refuse it: the step fails before it
 * sends anything when the address is not one of the registry's customer accounts, so a scenario never makes an account.
 *
 * Example #1: When I try to register with the email address of the "customer" user
 * Example #2: When we try to register with the email address of the "customer" user
 * Example #3: And I try to register with the email address of the "customer" user
 * Example #4: When try to register with the email address of the "customer" user
 * Example #5: When I try to register with the email address of the "customer" user
 *
 * Fails with: The account "editor" of the users registry is not a customer account.
 * Hint: Name a customer account (area "storefront"): its address exists, so the shop refuses the registration.
 */
When(/^(I |we )*try to register with the email address of the "([^"]*)" user$/, async function (pronounCase, handle) {
  const user = h.resolveUser(this, handle);
  if (user.area !== 'storefront') throw h.friendly({ message: `The account "${handle}" of the users registry is not a customer account.`, hint: 'Name a customer account (area "storefront"): its address exists, so the shop refuses the registration.' });
  await h.dropSession(this);
  await h.go(this.page, h.url(this, '/account/login'));
  const form = this.page.locator('form.register-form');
  await form.waitFor({ state: 'visible', timeout: h.WAIT.element });
  await form.getByRole('textbox', { name: 'First name', exact: true }).fill('Taken');
  await form.getByRole('textbox', { name: 'Last name', exact: true }).fill('Address');
  await form.getByRole('textbox', { name: 'Email address', exact: true }).fill(user.username);
  await form.getByRole('textbox', { name: 'Password', exact: true }).fill(user.password);
  await form.getByRole('textbox', { name: 'Street address', exact: true }).fill('3 Example Lane');
  await form.getByRole('textbox', { name: 'Postal code', exact: true }).fill('10115');
  await form.getByRole('textbox', { name: 'City', exact: true }).fill('Berlin');
  await h.clickAndSettle(this.page, form.getByRole('button', { name: 'Register', exact: true }));
});

/**
 * Send the storefront's registration form with nothing filled in. Nothing is sent: the browser keeps the form and marks
 * the fields it needs.
 *
 * Example #1: When I send the registration form empty
 * Example #2: When we send the registration form empty
 * Example #3: And I send the registration form empty
 * Example #4: When send the registration form empty
 * Example #5: When I send the registration form empty
 *
 */
When(/^(I |we )*send the registration form empty$/, async function (pronounCase) {
  await h.dropSession(this);
  await h.go(this.page, h.url(this, '/account/login'));
  const form = this.page.locator('form.register-form');
  await form.getByRole('button', { name: 'Register', exact: true }).click();
  await h.settle(this.page);
});

/**
 * A field of the storefront's form on the page is marked invalid with this message under it (the check of the browser
 * before sending, or the shop's answer after).
 *
 * Example #1: Then the field "Email address" should show the error "This email address has already been registered."
 * Example #2: Then the field "First name" should show the error "Input should not be empty."
 * Example #3: And the field "City" should show the error "Input should not be empty."
 * Example #4: Then the field "Street address" should show the error "should not be empty"
 * Example #5: Then the field "Postal code" should show the error "Input should not be empty."
 *
 * Fails with: The field "Email address" shows no error "This email address has already been registered."
 * Hint: The form may have been sent: a registration that worked leaves the login page.
 */
Then(/^the field "([^"]*)" should show the error "([^"]*)"$/, async function (label, message) {
  const main = this.page.locator('main');
  const fields = main.getByRole('textbox', { name: label, exact: true });
  const found = await h.until(async () => {
    const n = await fields.count();
    for (let i = 0; i < n; i += 1) {
      const field = fields.nth(i);
      if (!(await field.isVisible().catch(() => false))) continue;
      const invalid = /\bis-invalid\b/.test((await field.getAttribute('class')) || '');
      const said = await field.evaluate((e) => {
        const box = e.closest('.form-group, .mb-3, .col-md-6, .col-sm-6, div');
        const fb = box && box.querySelector('.invalid-feedback');
        return fb ? fb.innerText : '';
      }).catch(() => '');
      if (invalid && h.holds(said, message)) return said;
    }
    return '';
  }, h.WAIT.element);
  if (!found) {
    const shown = await main.locator('.invalid-feedback').allInnerTexts().catch(() => []);
    throw h.failure(this.page, `The field "${label}" shows no error "${message}".`, { found: shown.map((t) => t.trim()).filter(Boolean).join(' | ') || 'no error on the page', hint: 'The form may have been sent: a registration that worked leaves the login page.' });
  }
});

/**
 * Answer the cookie banner of the storefront with "Only technically required" (when it shows), so it does not cover the
 * page.
 *
 * Example #1: Given I accept only the technically required cookies
 * Example #2: When I accept only the technically required cookies
 * Example #3: And we accept only the technically required cookies
 * Example #4: Given accept only the technically required cookies
 * Example #5: Given I accept only the technically required cookies
 *
 */
Given(/^(I |we )*accept only the technically required cookies$/, async function (pronounCase) {
  if (!this.page.url().startsWith(h.base(this)) || this.page.url().startsWith(h.url(this, '/admin'))) await h.go(this.page, h.url(this, '/'));
  const button = this.page.getByRole('button', { name: 'Only technically required', exact: true });
  if (await button.isVisible().catch(() => false)) {
    await button.click();
    await button.waitFor({ state: 'hidden', timeout: h.WAIT.element }).catch(() => {});
  }
});

/**
 * The cookie banner of the storefront shows (or, with "not", does not show).
 *
 * Example #1: Then I should see the cookie banner
 * Example #2: Then I should not see the cookie banner
 * Example #3: And we should see the cookie banner
 * Example #4: Then should not see the cookie banner
 * Example #5: And I should not see the cookie banner
 *
 * Fails with: The cookie banner does not show.
 * Hint: The banner shows until a visitor answers it; a session that answered it keeps a cookie.
 */
Then(/^(I |we )*should( not)? see the cookie banner$/, async function (pronounCase, not) {
  const banner = this.page.getByRole('region', { name: 'Cookie preferences' });
  const shown = await h.until(async () => ((await banner.isVisible().catch(() => false)) === !not ? 'yes' : ''), h.WAIT.element);
  if (!shown) throw h.failure(this.page, not ? 'The cookie banner still shows.' : 'The cookie banner does not show.', { hint: 'The banner shows until a visitor answers it; a session that answered it keeps a cookie.' });
});
