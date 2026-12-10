@checkout
Feature: Checking out
  As a visitor or a customer of the shop
  I want to give my details, choose how to pay and accept the terms
  So that the shop takes my order and confirms it

  Scenario: A guest places an order and gets its confirmation by email
    Given I am not logged in
    And I accept only the technically required cookies
    When I open the product "Variant product"
    And I add the product to the cart
    And I go to the checkout
    And I check out as a guest with the email address "guest@example.org"
    And I choose the payment method "Paid in advance"
    Then the chosen payment method should be "Paid in advance"
    And the chosen shipping method should be "Standard"
    When I accept the terms and conditions
    And I submit the order
    Then the order should be placed
    And the placed order should be paid with "Paid in advance"
    And the order confirmation email should be sent to "guest@example.org"

  Scenario: The details form asks for the fields it needs
    Given I am not logged in
    And I accept only the technically required cookies
    When I open the product "Main product"
    And I add the product to the cart
    And I go to the checkout
    And I continue the checkout without my details
    Then the field "First name" should show the error "Input should not be empty."

  Scenario: The order waits for the terms to be accepted
    Given I am a logged in user with the "customer" user
    And the cart is empty
    When I open the product "Main product"
    And I add the product to the cart
    And I go to the checkout
    And I submit the order
    Then the order should not be placed until the terms are accepted

  Scenario: A customer's order shows in the account
    Given I am a logged in user with the "customer" user
    And the cart is empty
    When I open the product "Main product with properties"
    And I add the product to the cart
    And I go to the checkout
    And I choose the payment method "Invoice"
    And I accept the terms and conditions
    And I submit the order
    Then the order should be placed
    And the placed order should be paid with "Invoice"
    When I open "Orders" in my account
    Then my orders should list the placed order

  Scenario: The account shows the customer's addresses
    Given I am a logged in user with the "customer" user
    When I open "Overview" in my account
    Then my default billing address should contain "1 Example Street"
    And my default shipping address should contain "10115 Berlin"
