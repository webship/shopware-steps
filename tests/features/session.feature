@session
Feature: Signing in and out
  As a customer of the shop, or a member of its staff
  I want to sign in to the storefront or log in to the administration, and out again
  So that the shop knows whose cart, orders and work it is

  Scenario: A customer signs in to the shop through the form and out again
    Given I am not logged in
    When I log in with the "customer" user
    Then I should be signed in to the shop as "customer"
    When I sign out of the shop
    Then I should not be signed in to the shop

  Scenario: A wrong password is refused by the shop
    Given I am not logged in
    When I sign in to the shop as "customer@example.com" with the password "not-the-right-one"
    Then the shop should refuse the sign-in with "Could not find an account that matches the given credentials."
    And I should not be signed in to the shop

  Scenario: A member of staff logs in to the administration and out again
    Given I am not logged in
    When I log in with the "editor" user
    Then I should be logged in to the administration as "editor"
    And the dashboard should greet "Eddie"
    When I log out of the administration
    Then I should not be logged in to the administration

  # The refused login answers 400, which the browser logs as an error of the page.
  @js-off
  Scenario: A wrong password is refused by the administration
    Given I am not logged in
    When I log in to the administration as "editor" with the password "not-the-right-one"
    Then the administration should refuse the login with "Incorrect username or password."
    And I should not be logged in to the administration

  Scenario: Each account of the registry signs in to its own area
    Given I am a logged in user with the "administrator" user
    Then I should be logged in to the administration as "administrator"
    Given I am a logged in user with the "customer" user
    Then I should be signed in to the shop as "customer"
    Given I am a logged in user with the "editor" user
    Then I should be logged in to the administration as "editor"

  Scenario: A visitor who opens the account's orders is asked to sign in
    Given I am not logged in
    When I go to "/account/order"
    Then I should be on "/account/login"

  Scenario: The registration refuses an email address that is taken
    When I try to register with the email address of the "customer" user
    Then the field "Email address" should show the error "This email address has already been registered."
    And I should not be signed in to the shop

  Scenario: The registration form asks for the fields it needs
    When I send the registration form empty
    Then the field "First name" should show the error "Input should not be empty."
    And the field "Email address" should show the error "Input should not be empty."

  Scenario: The cookie banner goes once it is answered
    Given I am not logged in
    When I go to the homepage
    Then I should see the cookie banner
    When I accept only the technically required cookies
    Then I should not see the cookie banner
