<p align="center"><img src="https://raw.githubusercontent.com/webship/shopware-steps/2.0.x/assets/logo.svg" alt="Shopware logo" width="160"></p>

# shopware-steps

[![Test](https://github.com/webship/shopware-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/shopware-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/shopware-steps) · [GitHub](https://github.com/webship/shopware-steps) · [Issues](https://github.com/webship/shopware-steps/issues) · [Changelog](https://github.com/webship/shopware-steps/blob/2.0.x/CHANGELOG.md) · [Docs](https://webship.co/docs/webship-js/2.0.x/shopware-step-definitions) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for testing Shopware 6, the open-source e-commerce platform (its Community Edition, MIT),
with [webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js. The pack covers what people do in a shop and in its administration:

- **signing in and out**: an account of the users registry by its handle, in its own area (a customer in the
  storefront, a member of staff in the administration), both login forms, a wrong password refused, who the session
  is, signing out, the registration form's refusals, and the cookie banner;
- **finding products**: a category of the main navigation, the listing's count and order, its filters (an option of a
  property or of the manufacturer, a price range, free shipping), the active filters and resetting them, its sorting,
  the search box's suggestions, the search page, a product's page, its variants, number and price, and the shop's own
  "Page not found";
- **the cart**: adding a product from its page (with a quantity) or from a listing, the cart panel and its messages,
  the cart page, an item's quantity, removing an item, a promotion code, and the total;
- **checking out**: a guest's details (no account is made), the refusal of an empty form, the payment and shipping
  methods (the shop's own free ones), the terms, placing the order, the "Thank you" page, the order confirmation email,
  and the customer account (its orders, its addresses);
- **the administration**: the dashboard, the main navigation a role sees, the lists of products, orders, customers and
  promotions (search, count, open, delete), creating a product and a promotion through their forms, a form's refusal,
  an order's status, a customer's details, and the "Access denied" page of a role.

The storefront renders its pages on the server and updates parts of them with requests (the listing, the cart panel,
the search suggestions); while a part updates, it carries the class `has-element-loader`. The administration is a
single-page application that talks to the shop's Admin API. Every step waits for the page's load, for the requests to
come back and for the loaders to go. No step waits on the clock.

What a scenario makes is removed at its end, even when it fails, through the shop's own Admin API by the manager
account: the orders it placed, the guest customers its checkouts made, the products and promotions it created (their
names start with `Test `), the mails sent to the addresses it used, and the items left in a customer's cart. The build
script's `TIDY_ONLY=1` (or the Webship Workspace's `cmd-tools-shopware-console.sh <site> --tidy`) removes what a
stopped run may leave.

No step phrase names the platform: a scenario reads `When I add 2 of the product to the cart` and
`Then the administration should deny access`.

The pack tests the Community Edition only: no paid or commercial extension, no account of the vendor, no store.

CI builds a real shop with [DDEV](https://ddev.com) on the runner (the production template 6.7.17.0, in production
mode, with the free demo catalogue `swag/demo-data` 2.1.0, MIT, the role, the accounts and the customer of the suite),
runs the whole suite against it twice on every push and pull request, checks after each run that the shop holds what it
held before, then runs the assertions that must fail; see [The test shop](#the-test-shop) and
[`.github/workflows/test.yml`](.github/workflows/test.yml).

## Logging in first

Most scenarios start by signing in, so these are the steps to know first:

| Step | What it does |
| --- | --- |
| `Given I am a logged in user with the "customer" user` | Signs in as an account of the users registry, by its handle, in its area: a customer in the storefront, a member of staff in the administration. The first time in a run through the form, then its session is put back |
| `When I log in with the "editor" user` | Fills and sends the login form of the account's area, and asserts nothing: for scenarios about the login itself |
| `When I sign in to the shop as "customer@example.com" with the password "wrong"` | The storefront's login form, with an email address and a password as typed |
| `When I log in to the administration as "editor" with the password "wrong"` | The administration's login form, as typed |
| `Given I am not logged in` | The browser forgets both sessions: a visitor |
| `Then I should be signed in to the shop as "customer"` / `should not be signed in to the shop` | The storefront knows the session as that customer, or as a visitor |
| `Then I should be logged in to the administration as "editor"` / `should not be logged in to the administration` | The administration's own API knows the session as that account, or none |
| `When I sign out of the shop` / `When I log out of the administration` | "Log out" of the account menu, "Logout" of the administration's user menu |
| `Then the shop should refuse the sign-in with "Could not find an account that matches the given credentials."` | The storefront refused what it was sent |
| `Then the administration should refuse the login with "Incorrect username or password."` | The administration refused what it was sent |

```gherkin
Scenario: A member of staff logs in and out
  Given I am a logged in user with the "editor" user
  Then the dashboard should greet "Eddie"
  When I log out of the administration
  Then I should not be logged in to the administration
```

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, python3, and Node.js 24 or later with npm. The shop runs
in DDEV's web and database containers (capped at 2 GB and 1 GB).

**1. The shop.** Either way makes the same shop: the release 6.7.17.0 with the demo catalogue, the accounts
`administrator` and `editor` of the administration and the customer `customer@example.com` (password
`dD.123123ddd`), the role "Catalogue editor" (see [The test shop](#the-test-shop)).

The pack's own build script (the one CI runs) makes it in a DDEV project:

```bash
git clone https://github.com/webship/shopware-steps.git
SITE_DIR="$PWD/shopware-site" shopware-steps/.github/scripts/build-ddev-site.sh
```

The shop answers at `https://shopwaresteps.ddev.site`, its administration at `https://shopwaresteps.ddev.site/admin`.

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its shop plugin
builds the same shop in a sites folder and wires this pack into the testing setup of the site. Its accounts are the
same three, with the workspace's shared password:

```bash
bash core/scripts/plugins.sh --require @webship.co/workspace-shopware --with-needs
bash core/scripts/plugins.sh --activate shopware --with-needs
bash core/scripts/plugins.sh --install shopware
bash dev/cmd-shopware-project.sh shopwaresite --install --add-users --demo-data
bash dev/cmd-tools-testing.sh shopwaresite --run
```

That shop answers at `https://shopwaresite.ddev.site`.

**2. A test project.**

```bash
mkdir shop-tests && cd shop-tests
npm init -y
npm install --save-dev webship-js @webship-js/shopware-steps
npx init-webship-js
```

**3. `cucumber.js`.** Add the pack's step definitions after webship-js's own, and give the world its parameters:

```javascript
requireModule: ['tsx/cjs'],
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/shopware-steps/tests/step-definitions/**/*.js',
],
tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail',
worldParameters: {
  launchUrl: process.env.LAUNCH_URL || 'https://shopwaresteps.ddev.site',
  // The account that removes what a scenario made, through the Admin API: an administrator of the administration.
  manager: 'administrator',
  // The web interface of the mail catcher the shop's mail goes to (DDEV serves Mailpit on port 8026).
  mailUrl: process.env.MAIL_URL || 'https://shopwaresteps.ddev.site:8026',
  users: {
    administrator: { username: 'administrator', password: process.env.SHOP_ADMINISTRATOR_PASSWORD || 'dD.123123ddd', area: 'administration' },
    editor: { username: 'editor', password: process.env.SHOP_EDITOR_PASSWORD || 'dD.123123ddd', area: 'administration' },
    customer: { username: 'customer@example.com', password: process.env.SHOP_CUSTOMER_PASSWORD || 'dD.123123ddd', area: 'storefront' },
  },
  // … webship-js's own parameters (minWaitTime, screenshot …)
},
```

This repository's own [`cucumber.js`](cucumber.js) is a whole example.

**4. A feature.** Copy one of the pack's features (they ship in
`node_modules/@webship-js/shopware-steps/tests/features/`) into `tests/features/`, or write one:

```gherkin
Feature: The cart
  Scenario: Two of a product
    Given I am a logged in user with the "customer" user
    And the cart is empty
    When I open the product "Main product"
    And I add 2 of the product to the cart
    Then the cart should contain 2 of "Main product"
    And the cart total should be "€991.90"
```

**5. Run.** Set `LAUNCH_URL` to the shop's address (the default is the build script's), and run:

```bash
LAUNCH_URL=https://shopwaresteps.ddev.site npx cucumber-js
LAUNCH_URL=https://shopwaresite.ddev.site MAIL_URL=https://shopwaresite.ddev.site:8026 npx cucumber-js   # the Workspace's shop
npx cucumber-js tests/features/cart.feature                    # one feature
CUCUMBER_TAGS=@checkout npx cucumber-js                        # one tag
```

## Install

```bash
npm install --save-dev webship-js @webship-js/shopware-steps
```

Then add its steps to `cucumber.js`, after those of webship-js, as in [From nothing to a green run](#from-nothing-to-a-green-run).

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the [`@webship.co/workspace-shopware`](https://webship.co/docs/webship-workspace/1.0.x/plugins/shopware) plugin builds a site and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-shopware#install).

## Steps

Each step's JSDoc in [`tests/step-definitions/`](tests/step-definitions) gives five ways to write it and what it says
when it fails.

### Signing up and the cookie banner

| Step | What it does |
| --- | --- |
| `When I try to register with the email address of the "customer" user` | The registration form with an address that exists: the shop refuses it, so no account is made |
| `When I send the registration form empty` | The browser marks the fields it needs |
| `Then the field "Email address" should show the error "This email address has already been registered."` | A field of a storefront form marked invalid, with its message |
| `When I accept only the technically required cookies` | Answers the cookie banner |
| `Then I should see the cookie banner` / `should not see` | The banner |

### Finding products

| Step | What it does |
| --- | --- |
| `When I open the category "Clothing" from the main navigation` | A category's listing |
| `Then the listing should show 3 products` / `the product "Variant product"` / `should not show` | The listing |
| `Then the listing should show the products in this order:` (a table) | Its order |
| `When I filter the listing by "Blue" of "Colour"` | An option of a filter (a property, the manufacturer) |
| `When I filter the listing by a price from "19" to "19.99"` / `When I show only the products with free shipping` | The price and free shipping filters |
| `Then the active filters should be "Blue"` / `Then there should be no active filters` | The active filters |
| `When I remove the active filter "Blue"` / `When I reset all filters` | Takes them off |
| `When I sort the listing by "Price descending"` | The "Sorting" list |
| `When I type "properties" in the search box` / `Then the search suggestions should include "…"` / `should not include` | The suggestions |
| `When I search the shop for "variant"` / `Then the search should find 1 product` | The search page |
| `When I open the product "Variant product"` / `Then I should be on the product page of "…"` | A product's page (its link on the page, or found by search) |
| `When I choose "Red" as the "Colour"` / `Then the chosen "Colour" should be "Red"` | A variant's option |
| `Then the product number should be "SWDEMO10005.3"` / `Then the product price should be "€19.99"` | The product page |
| `Then the path "/no-such-page" should show the page not found page` | The 404 status and the shop's own page |

### The cart

| Step | What it does |
| --- | --- |
| `Given the cart is empty` | Every item removed on the cart page |
| `When I add 2 of the product to the cart` / `When I add the product to the cart` | From the product page; the cart panel opens |
| `When I add "Main product" to the cart from the listing` | From a product box of a listing |
| `Then the cart panel should be open` / `should not be open` / `When I continue shopping` | The cart panel |
| `When I open the cart page` | The cart page |
| `Then the cart should contain 2 of "Main product"` / `"Main product"` / `the promotion "Test ten off"` / `should not contain` | Its items |
| `When I change the quantity of "Main product" in the cart to 3` / `When I remove "Main product" from the cart` | Changes an item |
| `When I apply the promotion code "TESTTEN"` | The "Promo code" field |
| `Then the cart should say "Promo code added successfully."` | A message of the cart |
| `Then the cart total should be "€446.35"` | The cart's own summary sentence |
| `When I go to the checkout` | "Go to checkout" |

### Checking out and the account

| Step | What it does |
| --- | --- |
| `When I check out as a guest with the email address "guest@example.org"` | A guest's details; the guest customer is removed at the end |
| `When I continue the checkout without my details` | The empty details form |
| `When I choose the payment method "Paid in advance"` / `the shipping method "Express"` | The confirmation page's methods |
| `Then the chosen payment method should be "Paid in advance"` / `shipping method` | The method chosen |
| `When I accept the terms and conditions` / `When I submit the order` | Places the order; it is removed at the end |
| `Then the order should be placed` / `Then the order should not be placed until the terms are accepted` | The "Thank you" page, or the terms still asked for |
| `Then the placed order should be paid with "Invoice"` / `shipped with "Standard"` | The "Thank you" page's methods |
| `Then the order confirmation email should be sent to "guest@example.org"` | The mail catcher; the mails are deleted at the end |
| `When I open "Orders" in my account` / `Then my orders should list the placed order` / `no order` | The account's orders |
| `Then my default billing address should contain "1 Example Street"` / `shipping address` | The account's addresses |

### The administration

| Step | What it does |
| --- | --- |
| `Then the dashboard should greet "Ada"` | The dashboard's greeting of the account's first name |
| `Then the administration menu should offer "Products"` / `should not offer "Orders"` | What the role sees |
| `When I open the "Orders" list of the administration` | Products, Orders, Customers, Promotions, Categories, Manufacturers, Properties |
| `When I search the administration list for "Variant"` | The list's search |
| `Then the administration list should show "Variant product"` / `should not show` / `should count 6 items` | The list |
| `When I open "Variant product" from the administration list` / `When I delete "Test desk lamp" from …` | A row's link, a row's "Delete" |
| `When I create the product "Test desk lamp" priced "19.99" with 10 in stock` | The product form; removed at the end |
| `When I save a new product without a name` | The product form's refusal |
| `Then the administration should notify "Please fill in all required fields."` | A notification |
| `Then the administration field "Name" should show the error "This field must not be empty."` | A field's error |
| `When I create the promotion "Test ten off" with the code "TESTTEN" for 10 percent off` | Active, for the storefront, a fixed code, a percentage off the cart; removed at the end |
| `When I open the placed order in the administration` | The order the scenario placed |
| `When I change the order status to "In Progress"` / `payment status` / `delivery status` | The dialog "Change status", without a mail |
| `Then the order status should be "In Progress"` | A status of the order |
| `Then the customer detail "Customer number" should be "WS-10001"` | A customer's details |
| `When I go to the administration page "/sw/order/index"` / `Then the administration should deny access` | A route a role may not open |

## Rules of a suite

- **Accounts are configuration.** The build makes them; a scenario never creates or deletes one. The registration form
  is tried only with an address that exists, so the shop refuses it.
- **What a scenario makes, it removes**, at its end and even when it fails. Name what a scenario creates `Test …`.
- **A customer's cart lives on in the shop**: a scenario that uses one starts with `Given the cart is empty`.
- **The manager is an administrator**: the clean-up uses the shop's Admin API with its account, never a step.

## What the shop does that a suite meets

- A wrong password of the administration answers 400, and a missing page 404: the browser logs "Failed to load
  resource" for them, so such scenarios carry `@js-off`.
- In development mode (`APP_ENV=dev`) a missing page shows a debug page, not the shop's "Page not found": the build
  runs the shop in production mode. DDEV writes `APP_ENV=dev` into `.env.local` at every start unless its settings
  management is off (`ddev config --disable-settings-management=true`), so the build writes that file itself.
- Order mails go through the shop's message queue: without a worker (`messenger:consume`) no mail is sent. The build
  runs one in the web container and turns the administration's own worker off.
- The product form works out the net price with the shop after the gross price is left. A save before that is
  refused, and the net price field keeps its error after the price comes in, so the step waits for the net price.
- The gross price field's accessible name runs on into the labels of the other price fields ("Price (gross)* Purchase
  price (gross) List price (gross) …"): the step finds it by the start of its name.
- On a list, the administration's search bar filters the list as the words are typed (the list's address takes them
  as its `term`). Enter would open the first entry of the bar's own panel, "Frequently used", which after some use is
  another module (Products): the step never presses it, waits for the address, and closes the panel.
- The cart panel loses its accessible name when it reloads after a change; the steps find it by its class.
- A variant's option is an image or a label over a hidden radio: the step clicks the label, as a person does, and the
  shop loads the variant's page.
- The search suggests from the third letter, and loosely: "main prod" also suggests "Variant product".

## Users and roles

The accounts this suite signs in as, each with a real role of Shopware (the build makes them with its own tools).

| User | Role in Shopware | What they can do |
| --- | --- | --- |
| `administrator` | administrator | Everything |
| `editor` | ACL role Catalogue editor (custom) | Products only |
| `customer` | customer | Storefront account |

Roles as Shopware documents them: https://docs.shopware.com/en/shopware-6-en/settings/system/user

## Test users

| Handle | Area | Used for |
| --- | --- | --- |
| `administrator` | administration (an administrator) | the lists, orders, customers, promotions, and the clean-up through the Admin API |
| `editor` | administration (the role "Catalogue editor": the products only) | creating a product, the refusals of a role |
| `customer` | storefront (`customer@example.com`, an address in Berlin, number `WS-10001`) | the cart, the account, a customer's order |

## The test shop

[`.github/scripts/build-ddev-site.sh`](.github/scripts/build-ddev-site.sh) makes it in a DDEV project (`shopware6`,
nginx, PHP 8.4, MariaDB 11.4, Node.js 24; the web container capped at 2 GB, the database at 1 GB):

1. the production template `shopware/production:6.7.17.0` and the demo catalogue `swag/demo-data:2.1.0` (MIT, from
   Packagist: no account of the vendor);
2. production mode (`.env.local` written by the build), the administration's own worker off, and a worker for the
   message queue in the web container;
3. `system:install --basic-setup` (the installer's account, the Storefront sales channel at the project's address),
   then the demo catalogue: six products (one with twelve variants), nine categories, the payment methods Cash on
   delivery, Paid in advance and Invoice, the shipping methods Standard and Express;
4. through the shop's own Admin API, by the site script ([`site/shopware-site.php`](site/shopware-site.php)): the
   first-run wizard marked done, the role "Catalogue editor" (its privileges in
   [`site/catalogue-editor-privileges.json`](site/catalogue-editor-privileges.json), saved from the role made in the
   administration), the accounts `administrator` and `editor`, and the customer account.

The site script reads its answers (and the passwords) on stdin, never on a command line. `COUNTS_ONLY=1` prints what
the shop holds (products, categories, customers, addresses, orders, promotions, roles, accounts …); `TIDY_ONLY=1`
removes the orders, the guest customers, and the products and promotions named `Test …`.

## Learned from the shop's own tests

The shop's own Playwright acceptance suite (`tests/acceptance/tests/` of shopware/shopware, MIT) gave these scenarios:
a promotion code taking a share off the cart (`Checkout/CheckoutWithPromotionCode`), the shop's own "Page not found"
(`Categories/PageNotFound`), the listing's filters by property, manufacturer, price and free shipping
(`Product/ProductFilter`), and a guest's checkout without an account (`Account/GuestCustomerRegistration`). The pack's
code is its own.

## The assertions that must fail

[`tests/must-fail/assertions.feature`](tests/must-fail/assertions.feature) asserts what the shop is not (a wrong count,
a filter option it does not have, a product it does not sell, an entry a role does not see …). `npm run test:must-fail`
runs them and checks that each one fails with its message and a hint, so a step that would pass anywhere is caught.

## Logo

The logo is the Shopware mark from [Simple Icons](https://simpleicons.org) 16.37.0 (CC0-1.0), in the brand colour
`#189EFF` Simple Icons gives. Shopware and its logo are trademarks of shopware AG; the logo is shown only to name the
software the pack tests, and is not covered by the pack's licence.

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

MIT, see [LICENSE](LICENSE).
