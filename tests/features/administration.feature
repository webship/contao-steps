@administration
Feature: Forms, accounts and maintenance in the back end
  As the administrator of the site
  I want to read the forms and the accounts, and to purge data
  So that the site keeps working

  Background:
    Given I am a logged in user with the "administrator" user

  Scenario: The fields of the contact form
    When I go to the "Forms" module of the back end
    And I use the "Form fields" operation of the record "Contact"
    Then the back-end page should be "Forms › Contact"
    And the list should show 4 records

  Scenario: The users and their groups
    When I go to the "Users" module of the back end
    Then I should see the record "Administrator"
    And I should see the record "Editor"
    When I go to the "User groups" module of the back end
    Then I should see the record "Editors"

  Scenario: The members and their groups
    When I go to the "Members" module of the back end
    Then the list should show 1 record
    When I go to the "Member groups" module of the back end
    Then I should see the record "Members"

  Scenario: The administrator purges the temp folder
    When I go to the "Maintenance" module of the back end
    And I tick the "Purge the temp folder" check box
    And I press the "Purge data" button of the back end
    Then I should see the confirmation "The data has been purged"
