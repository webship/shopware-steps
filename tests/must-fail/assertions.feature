@must-fail
Feature: Assertions that must fail
  Each scenario asserts something that is not true on the test shop, at its last step: a step that cannot fail proves
  nothing. tests/check-must-fail.js runs them and checks each fails with the message its description announces, and a
  hint. They only read the shop.

  Scenario: An account that is not the one signed in
    Fails with: The administration does not know the session as "administrator"; it is "editor"'s.
    Given I am a logged in user with the "editor" user
    Then I should be logged in to the administration as "administrator"

  Scenario: A visitor is not a customer
    Fails with: The storefront does not know the session as "customer@example.com"; it is a visitor's.
    Given I am not logged in
    Then I should be signed in to the shop as "customer"

  Scenario: A refusal the storefront does not give
    Fails with: The storefront did not refuse the sign-in with "Your account is locked.".
    Given I am not logged in
    When I sign in to the shop as "customer@example.com" with the password "not-the-right-one"
    Then the shop should refuse the sign-in with "Your account is locked."

  Scenario: A count the listing does not have
    Fails with: The listing shows 3 products, not 4.
    Given I am not logged in
    When I open the category "Clothing" from the main navigation
    Then the listing should show 4 products

  Scenario: A product the listing does not show
    Fails with: The listing does not show the product "Main product with reviews".
    Given I am not logged in
    When I open the category "Clothing" from the main navigation
    Then the listing should show the product "Main product with reviews"

  Scenario: A filter option that does not exist
    Fails with: The filter "Colour" has no option "Green".
    Given I am not logged in
    When I open the category "Clothing" from the main navigation
    And I filter the listing by "Green" of "Colour"

  Scenario: A sorting the listing does not offer
    Fails with: The listing has no sorting "Newest".
    Given I am not logged in
    When I open the category "Clothing" from the main navigation
    And I sort the listing by "Newest"

  Scenario: A search that finds another count
    Fails with: The search found 1 product, not 2.
    Given I am not logged in
    When I search the shop for "variant"
    Then the search should find 2 products

  Scenario: An option the product does not have
    Fails with: The product has no option "Green" for "Colour".
    Given I am not logged in
    When I open the product "Variant product"
    And I choose "Green" as the "Colour"

  Scenario: A product number of another variant
    Fails with: The product number is "SWDEMO10001", not "SWDEMO10002".
    Given I am not logged in
    When I open the product "Main product"
    Then the product number should be "SWDEMO10002"

  Scenario: A product the shop does not sell
    Fails with: The shop has no product "Garden gnome" to open.
    Given I am not logged in
    When I open the product "Garden gnome"

  Scenario: A cart that holds nothing
    Fails with: The cart does not hold "Main product".
    Given I am a logged in user with the "customer" user
    And the cart is empty
    When I open the cart page
    Then the cart should contain "Main product"

  Scenario: A checkout without a cart
    Fails with: The cart on the page offers no "Go to checkout": it is empty, or not open.
    Given I am a logged in user with the "customer" user
    And the cart is empty
    When I go to the checkout

  Scenario: A page that does exist
    Fails with: The path "/" answered 200, not 404.
    Given I am not logged in
    Then the path "/" should show the page not found page

  Scenario: A greeting of another account
    Fails with: The dashboard does not greet "Eddie"
    Given I am a logged in user with the "administrator" user
    Then the dashboard should greet "Eddie"

  Scenario: An entry the role does not see
    Fails with: The administration menu does not offer "Customers".
    Given I am a logged in user with the "editor" user
    Then the administration menu should offer "Customers"

  Scenario: A list count that is wrong
    Fails with: The administration list counts 6 items, not 7.
    Given I am a logged in user with the "administrator" user
    When I open the "Products" list of the administration
    Then the administration list should count 7 items

  Scenario: A customer detail of another value
    Fails with: The customer detail "Customer number" is "WS-10001", not "WS-99999".
    Given I am a logged in user with the "administrator" user
    When I open the "Customers" list of the administration
    And I open "Customer, Casey" from the administration list
    Then the customer detail "Customer number" should be "WS-99999"

  Scenario: A page the role may open
    Fails with: The administration did not deny access
    Given I am a logged in user with the "editor" user
    When I go to the administration page "/sw/product/index"
    Then the administration should deny access

  Scenario: An account the registry does not have
    Fails with: The users registry has no account "nobody".
    Given I am a logged in user with the "nobody" user
