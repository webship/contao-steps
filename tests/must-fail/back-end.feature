@must-fail
Feature: Assertions that must fail: the back end
  Each scenario asserts something that is not true on the test site. Its steps before the last one
  pass; the last one must fail, with the message its description announces and a hint.

  Scenario: A wrong password taken for a login
    Fails with: Expected to be logged in to the back end, but /contao shows its login form
    Given I am an anonymous user
    When I log in to the back end with the username "editor" and the password "wrong-password"
    Then I should be logged in to the back end

  Scenario: The editor taken for the administrator
    Fails with: Expected the back end to show "administrator" as the logged in user, but it shows "editor"
    Given I am a logged in user with the "editor" user
    Then the back end should show "administrator" as the logged in user

  Scenario: A module an editor does not have
    Fails with: Expected the back-end menu to offer "Pages", but it does not
    Given I am a logged in user with the "editor" user
    Then the back-end menu should offer the "Pages" module

  Scenario: A module the editor may use taken for a refusal
    Fails with: Expected the back end to refuse the "Articles" module (HTTP 403
    Given I am a logged in user with the "editor" user
    Then the back end should refuse me the "Articles" module

  Scenario: A record that is not in the list
    Fails with: No record "Sample news 13" is in the list on screen
    Given I am a logged in user with the "editor" user
    When I go to the "News" module of the back end
    And I use the "News items" operation of the record "News"
    Then I should see the record "Sample news 13"

  Scenario: The wrong number of records
    Fails with: Expected the list to show 11 record(s), but it shows 12
    Given I am a logged in user with the "editor" user
    When I go to the "News" module of the back end
    And I use the "News items" operation of the record "News"
    Then the list should show 11 records

  Scenario: An operation the record does not offer
    Fails with: The record "News" offers no "Delete" operation
    Given I am a logged in user with the "editor" user
    When I go to the "News" module of the back end
    And I use the "Delete" operation of the record "News"

  Scenario: A page placed in the wrong branch of the tree
    Fails with: Expected the record "Team" to be inside "News", but it is inside "About"
    Given I am a logged in user with the "administrator" user
    When I go to the "Pages" module of the back end
    And I expand all the records
    Then the record "Team" should be inside "News"

  Scenario: A published page taken for an unpublished one
    Fails with: Expected the record "About" to be unpublished
    Given I am a logged in user with the "administrator" user
    When I go to the "Pages" module of the back end
    And I expand all the records
    Then the record "About" should be unpublished

  Scenario: A field that the form does not have
    Fails with: No field "Subtitle" is on the page
    Given I am a logged in user with the "editor" user
    When I go to the "Events" module of the back end
    And I use the "Events" operation of the record "Events"
    And I use the "Edit" operation of the record "Sample event 01"
    Then the "Subtitle" field should hold "Anything"

  Scenario: The wrong value of a field
    Fails with: Expected the field "Title" to contain "Sample event 02", but it contains "Sample event 01"
    Given I am a logged in user with the "editor" user
    When I go to the "Events" module of the back end
    And I use the "Events" operation of the record "Events"
    And I use the "Edit" operation of the record "Sample event 01"
    Then the "Title" field should hold "Sample event 02"

  Scenario: The wrong title of a back-end page
    Fails with: Expected the back-end page "Events › Calendar", but the page is "Events › Events"
    Given I am a logged in user with the "editor" user
    When I go to the "Events" module of the back end
    And I use the "Events" operation of the record "Events"
    Then the back-end page should be "Events › Calendar"

  Scenario: A confirmation the page does not show
    Fails with: Expected the confirmation "The data has been purged", but the page
    Given I am a logged in user with the "administrator" user
    When I go to the "Maintenance" module of the back end
    Then I should see the confirmation "The data has been purged"
