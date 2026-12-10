@cart
Feature: The cart
  As a customer of the shop
  I want to put products in my cart, change their quantities, remove them and use a promotion code
  So that I buy what I want, at the right price

  Background:
    Given I am a logged in user with the "customer" user
    And the cart is empty

  Scenario: A product added from its page opens the cart panel
    When I open the product "Main product"
    And I add 2 of the product to the cart
    Then the cart panel should be open
    And the cart should say "2 products added to your shopping cart."
    And the cart should contain 2 of "Main product"
    And the cart total should be "€991.90"

  Scenario: The quantity changes and the total follows
    When I open the product "Main product"
    And I add the product to the cart
    And I open the cart page
    And I change the quantity of "Main product" in the cart to 3
    Then the cart should contain 3 of "Main product"
    And the cart total should be "€1,487.85"

  Scenario: A product is removed from the cart
    When I open the product "Main product"
    And I add the product to the cart
    And I remove "Main product" from the cart
    Then the cart should not contain "Main product"

  Scenario: A product added from a listing
    When I open the category "Free time & electronics" from the main navigation
    And I add "Main product" to the cart from the listing
    Then the cart should contain 1 of "Main product"
    When I continue shopping
    Then the cart panel should not be open

  Scenario: A promotion code the shop does not know is refused
    When I open the product "Main product"
    And I add the product to the cart
    And I apply the promotion code "NO-SUCH-CODE"
    Then the cart should say "Promo code \"NO-SUCH-CODE\" could not be found."
