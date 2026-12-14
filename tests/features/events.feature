@events
Feature: Events in the back end
  As an editor of the site
  I want to find the events of the calendar
  So that I can keep them up to date

  Scenario: The events of the calendar
    Given I am a logged in user with the "editor" user
    When I go to the "Events" module of the back end
    And I use the "Events" operation of the record "Events"
    Then the back-end page should be "Events › Events"
    And the list should show 4 records
    And I should see the record "Sample event 01"
    And the record "Sample event 01" should be published
    When I use the "Edit" operation of the record "Sample event 02"
    Then the "Title" field should hold "Sample event 02"
    And the "Location name" field should hold "Online"
