@news
Feature: News in the back end
  As an editor of the site
  I want to find, write and remove news
  So that the news list says what is new

  Background:
    Given I am a logged in user with the "editor" user
    When I go to the "News" module of the back end
    And I use the "News items" operation of the record "News"
    And I reset the search of the list

  Scenario: The news of the archive, the newest first, and the search of the list
    Then the back-end page should be "News › News"
    And the list should show 12 records
    And the list should start with these records:
      | Sample news 12 |
      | Sample news 11 |
    When I search the list for "Sample news 05"
    Then the list should show 1 record
    And I should see the record "Sample news 05"
    When I search the list for "Nothing like this"
    Then the list should say that there are no records
    When I reset the search of the list
    Then the list should show 12 records

  @js-off
  Scenario: The back end refuses a date in the wrong format, then saves the news, which is deleted again
    When I use the "New" operation of the list
    And I fill in the "Title" field with "Webship test news"
    And I fill in the "Date" field with "31.31.2026"
    And I try to save the record
    Then I should see the error "The data could not be saved"
    And the "Date" field should show an error containing "YYYY-MM-DD"
    When I fill in the "Date" field with "2026-01-15"
    And I save and close the record
    Then I should see the record "Webship test news"
    When I use the "Delete" operation of the record "Webship test news"
    Then I should not see the record "Webship test news"
    And the list should show 12 records
