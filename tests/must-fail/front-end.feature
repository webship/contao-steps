@must-fail
Feature: Assertions that must fail: the front end
  Each scenario asserts something that is not true on the test site. Its steps before the last one
  pass; the last one must fail, with the message its description announces and a hint.

  Scenario: A page the main navigation does not list
    Fails with: Expected the main navigation to have "Members area"
    Given I am an anonymous user
    And I am on the homepage
    Then the main navigation should have "Members area"

  Scenario: The wrong current page of the navigation
    Fails with: Expected "Events" to be the current page of the main navigation, but "News" is
    Given I am an anonymous user
    When I go to "/news"
    Then "Events" should be the current page of the main navigation

  Scenario: The wrong breadcrumb
    Fails with: Expected the breadcrumb "Webship Test Site › Events", but it is "Webship Test Site › News"
    Given I am an anonymous user
    When I go to "/news"
    Then the breadcrumb should be "Webship Test Site › Events"

  Scenario: The wrong number of news on a page of the list
    Fails with: Expected the news list to show 12 item(s), but it shows 5
    Given I am an anonymous user
    When I go to "/news"
    Then the news list should show 12 items

  Scenario: The wrong page of the pagination
    Fails with: Expected the pagination to say "Page 2 of 3", but it says "Page 1 of 3"
    Given I am an anonymous user
    When I go to "/news"
    Then the pagination should say "Page 2 of 3"

  Scenario: The wrong news item on the reader page
    Fails with: Expected the news item "Sample news 11" in full, but the page shows "Sample news 12"
    Given I am an anonymous user
    When I go to "/news"
    And I open "Sample news 12" in the news list
    Then I should see the news item "Sample news 11"

  Scenario: A contact form sent with an empty mandatory field
    Fails with: The browser would not send the form: Message
    Given I am an anonymous user
    When I go to "/contact"
    And I fill in the "Name" field with "A visitor"
    And I fill in the "E-mail address" field with "visitor@example.com"
    And I send the form

  Scenario: An error the field does not show
    Fails with: Expected the field "Name" to show an error containing "must not be empty", but it shows no error
    Given I am an anonymous user
    When I go to "/contact"
    Then the "Name" field should show an error containing "must not be empty"

  Scenario: A visitor taken for a member
    Fails with: Expected a member to be logged in, but /member-login shows the member login form
    Given I am an anonymous user
    Then I should be logged in as a member
