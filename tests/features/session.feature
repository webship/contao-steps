@session
Feature: The sessions of the back end and of the members
  As a user of the back end or a member of the site
  I want to log in and out with my account
  So that only the people with an account reach their part of the site

  @critical
  Scenario: An editor logs in to the back end with the login form
    Given I am an anonymous user
    When I log in as "editor" with the login form
    Then I should see the back-end dashboard
    And the back end should show "editor" as the logged in user
    And I should be logged in to the back end

  @js-off
  Scenario: The back end refuses a wrong password
    Given I am an anonymous user
    When I log in to the back end with the username "editor" and the password "wrong-password"
    Then I should see the error "Login failed"
    And I should see the login form
    And I should not be logged in to the back end

  Scenario: An editor logs out of the back end
    Given I am a logged in user with the "editor" user
    When I log out
    Then I should see the login form
    And I should not be logged in to the back end

  @critical
  Scenario: A member logs in and out on the front end
    Given I am an anonymous user
    When I log in as "member" with the login form
    Then the member login should say "You are logged in as member."
    And I should be logged in as a member
    When I log out
    Then I should not be logged in as a member

  Scenario: The member login refuses a wrong password
    Given I am an anonymous user
    When I log in as a member with the username "member" and the password "wrong-password"
    Then I should see the error "Login failed"
    And I should not be logged in as a member

  @js-off
  Scenario: A protected page asks a visitor to log in, and opens for the member
    Given I am an anonymous user
    When I go to "/members-area"
    Then the response status code should be 401
    And the page heading should be "Log in first"
    And I should see the login form
    When I log in as "member" with the login form
    Then the page heading should be "Members area"
    And I should see "Only members see this page."
    When I log out
    Then I should not be logged in as a member
