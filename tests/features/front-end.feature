@front-end
Feature: The front end of the site
  As a visitor
  I want to find the pages, the news and the events
  So that I learn what the site has to say

  Background:
    Given I am an anonymous user

  Scenario: The main navigation and the breadcrumb
    Given I am on the homepage
    Then the main navigation should list:
      | Home         |
      | News         |
      | Events       |
      | About        |
      | Contact      |
      | Member login |
    And "Home" should be the current page of the main navigation
    And the main navigation should not have "Members area"
    And the page heading should be "Welcome to the Webship test site"
    When I follow "News" in the main navigation
    Then "News" should be the current page of the main navigation
    And the breadcrumb should be "Webship Test Site › News"

  @critical
  Scenario: The news list, its pages and a news item
    When I go to "/news"
    Then the news list should show 5 items
    And the news list should start with:
      | Sample news 12 |
      | Sample news 11 |
    And the pagination should say "Page 1 of 3"
    When I go to page "Next" of the list
    Then the pagination should say "Page 2 of 3"
    And the news list should show "Sample news 07"
    When I go to page "3" of the list
    Then the news list should show 2 items
    And the news list should not show "Sample news 12"
    When I go to page "1" of the list
    And I open "Sample news 12" in the news list
    Then I should see the news item "Sample news 12"
    And the breadcrumb should start with "Webship Test Site › News"

  Scenario: The event list and an event
    When I go to "/events"
    Then the event list should show 4 items
    And the event list should start with:
      | Sample event 01 |
      | Sample event 02 |
    When I open "Sample event 01" in the event list
    Then I should see the event "Sample event 01"

  Scenario: The contact form refuses what is missing and sends what is complete
    When I go to "/contact"
    And I fill in the "E-mail address" field with "not-an-address"
    And I send the form without the browser's checks
    Then the "Name" field should show an error containing "must not be empty"
    And the "E-mail address" field should show an error containing "valid e-mail address"
    And the "Message" field should show an error containing "must not be empty"
    When I fill in the "Name" field with "A visitor"
    And I fill in the "E-mail address" field with "visitor@example.com"
    And I fill in the "Message" field with "Hello from the suite."
    And I send the form
    Then the page heading should be "Thank you"

  Scenario: The browser does not send the contact form with an empty mandatory field
    When I go to "/contact"
    And I fill in the "Name" field with "A visitor"
    Then the form should not be sent because the "Message" field is empty

  @js-off
  Scenario: A page that does not exist
    When I go to "/no-such-page"
    Then the response status code should be 404
    And the page heading should be "Page not found"
