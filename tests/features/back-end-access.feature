@access
Feature: What each account may use in the back end
  As the administrator of the site
  I want editors to reach the content and nothing else
  So that the structure, the layout and the accounts stay as they are

  Scenario: The administrator sees every module
    Given I am a logged in user with the "administrator" user
    Then the back-end menu should offer the "Pages" module
    And the back-end menu should offer the "Users" module
    And the back-end menu should offer the "Maintenance" module

  Scenario: An editor sees the content modules only
    Given I am a logged in user with the "editor" user
    Then the back-end menu should offer exactly these modules:
      | Articles |
      | Files    |
      | News     |
      | Events   |
      | Restore  |
    And the back-end menu should not offer the "Pages" module

  @js-off
  Scenario Outline: The back end refuses an editor the <module> module
    Given I am a logged in user with the "editor" user
    Then the back end should refuse me the "<module>" module

    Examples:
      | module      |
      | Pages       |
      | Forms       |
      | Themes      |
      | Users       |
      | User groups |
      | Members     |
      | Maintenance |

  @js-off
  Scenario: The back end refuses an editor the edit form of a page
    Given I am a logged in user with the "editor" user
    When I open the back-end address "?do=page&act=edit&id=2"
    Then the back end should refuse it with "is not allowed for user"
