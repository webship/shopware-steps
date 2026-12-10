@catalog
Feature: Finding products
  As a visitor of the shop
  I want to browse the categories, filter and sort a listing, search, and open a product with its variants
  So that I find what I want to buy

  Background:
    Given I am not logged in
    And I accept only the technically required cookies

  Scenario: A category lists its products
    When I open the category "Clothing" from the main navigation
    Then the listing should show 3 products
    And the listing should show the product "Variant product"

  Scenario: A filter narrows the listing, and resetting it widens it again
    When I open the category "Clothing" from the main navigation
    And I filter the listing by "Blue" of "Colour"
    Then the active filters should be "Blue"
    And the listing should show the product "Variant product"
    And the listing should not show the product "Main product, free shipping with highlighting"
    When I reset all filters
    Then there should be no active filters
    And the listing should show 3 products

  Scenario: The listing sorts by price
    When I open the category "Free time & electronics" from the main navigation
    And I sort the listing by "Price descending"
    Then the listing should show the products in this order:
      | Main product with advanced prices |
      | Main product                      |
    When I sort the listing by "Price ascending"
    Then the listing should show the products in this order:
      | Main product                      |
      | Main product with advanced prices |

  Scenario: The price filter keeps the products within the range
    When I open the category "Clothing" from the main navigation
    And I filter the listing by a price from "19" to "19.99"
    Then the listing should show 2 products
    And the listing should show the product "Variant product"
    And the listing should not show the product "Main product, free shipping with highlighting"

  Scenario: The search box suggests products while typing
    When I type "properties" in the search box
    Then the search suggestions should include "Main product with properties"
    And the search suggestions should not include "Variant product"

  Scenario: A search finds the products and one is opened
    When I search the shop for "variant"
    Then the search should find 1 product
    When I open the product "Variant product"
    Then I should be on the product page of "Variant product"

  Scenario: A search for nothing the shop sells finds nothing
    When I search the shop for "nothing-like-this"
    Then the search should find 0 products

  Scenario: Choosing a variant shows its own number
    When I open the product "Variant product"
    And I choose "Red" as the "Colour"
    And I choose "XL" as the "Size"
    Then the chosen "Colour" should be "Red"
    And the chosen "Size" should be "XL"
    And the product price should be "€19.99"

  # The page answers 404, which the browser logs as an error of the page.
  @js-off
  Scenario: A page that does not exist shows the shop's own page
    Then the path "/no-such-page-here" should show the page not found page
