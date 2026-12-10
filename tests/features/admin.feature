@admin
Feature: The administration
  As a member of the shop's staff
  I want to find products, orders and customers, add products and promotions and move an order on
  So that the shop runs, each of us within the role we have

  Scenario: The products list is searched and a product opened
    Given I am a logged in user with the "administrator" user
    When I open the "Products" list of the administration
    Then the administration list should count 6 items
    When I search the administration list for "Variant"
    Then the administration list should show "Variant product"
    And the administration list should not show "Main product with properties"
    When I open "Variant product" from the administration list
    Then the url should match "/sw/product/detail/"

  Scenario: A catalogue editor creates a product and deletes it again
    Given I am a logged in user with the "editor" user
    When I create the product "Test desk lamp" priced "19.99" with 10 in stock
    And I open the "Products" list of the administration
    Then the administration list should show "Test desk lamp"
    When I delete "Test desk lamp" from the administration list
    Then the administration list should not show "Test desk lamp"

  Scenario: A product without a name is refused
    Given I am a logged in user with the "editor" user
    When I save a new product without a name
    Then the administration should notify "Please fill in all required fields."
    And the administration field "Name" should show the error "This field must not be empty."

  Scenario: A catalogue editor may not open the orders
    Given I am a logged in user with the "editor" user
    Then the administration menu should offer "Products"
    And the administration menu should not offer "Orders"
    When I go to the administration page "/sw/order/index"
    Then the administration should deny access

  Scenario: The customers list shows the customer and its details
    Given I am a logged in user with the "administrator" user
    When I open the "Customers" list of the administration
    And I search the administration list for "Casey"
    Then the administration list should show "customer@example.com"
    When I open "Customer, Casey" from the administration list
    Then the customer detail "Customer number" should be "WS-10001"
    And the customer detail "Customer group" should be "Standard customer group"

  Scenario: A promotion made in the administration takes money off in the cart
    Given I am a logged in user with the "administrator" user
    When I create the promotion "Test ten off" with the code "TESTTEN" for 10 percent off
    Given I am a logged in user with the "customer" user
    And the cart is empty
    When I open the product "Main product"
    And I add the product to the cart
    And I apply the promotion code "TESTTEN"
    Then the cart should say "Promo code added successfully."
    And the cart should contain the promotion "Test ten off"
    And the cart total should be "€446.35"

  Scenario: An order placed in the shop is moved on in the administration
    Given I am a logged in user with the "customer" user
    And the cart is empty
    When I open the product "Main product"
    And I add the product to the cart
    And I go to the checkout
    And I accept the terms and conditions
    And I submit the order
    Then the order should be placed
    Given I am a logged in user with the "administrator" user
    When I open the placed order in the administration
    Then the order status should be "Open"
    When I change the order status to "In Progress"
    Then the order status should be "In Progress"
