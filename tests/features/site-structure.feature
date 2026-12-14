@pages
Feature: The site structure in the back end
  As the administrator of the site
  I want to see and change the page tree
  So that the visitors find the pages where they belong

  Background:
    Given I am a logged in user with the "administrator" user
    When I go to the "Pages" module of the back end
    And I expand all the records

  @critical
  Scenario: The page tree shows the pages under the website
    Then the back-end page should be "Pages"
    And I should see the record "Webship Test Site"
    And the record "Team" should be inside "About"
    And the record "News article" should be inside "News"
    And the record "About" should offer the "New inside" operation
    And the record "About" should be published

  @js-off
  Scenario: Unpublishing a page takes it off the front end until it is published again
    When I use the "Unpublish" operation of the record "Team"
    Then the record "Team" should be unpublished
    When I go to "/team"
    Then the response status code should be 404
    When I go to the "Pages" module of the back end
    And I expand all the records
    And I use the "Publish" operation of the record "Team"
    Then the record "Team" should be published
    When I go to "/team"
    Then the response status code should be 200
    And the page heading should be "Team"

  Scenario: A new page is added after another and deleted again
    When I use the "New after" operation of the record "Team"
    And I fill in the "Page name" field with "Webship test page"
    And I save and close the record
    And I expand all the records
    Then I should see the record "Webship test page"
    And the record "Webship test page" should be inside "About"
    When I use the "Delete" operation of the record "Webship test page"
    Then I should not see the record "Webship test page"
