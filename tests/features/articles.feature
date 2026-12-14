@articles
Feature: Articles and their content elements
  As an editor of the site
  I want to write articles with content elements
  So that the pages say what they should

  Background:
    Given I am a logged in user with the "editor" user
    When I go to the "Articles" module of the back end
    And I expand all the records

  Scenario: The browser does not send an article without a title
    When I use the "New after" operation of the record "About [Main column]"
    And I fill in the "Title" field with ""
    And I try to save the record
    Then the form should not be sent because the "Title" field is empty
    When I fill in the "Title" field with "Webship draft article"
    And I save and close the record
    And I expand all the records
    And I use the "Delete" operation of the record "Webship draft article"
    Then I should not see the record "Webship draft article"

  @critical
  Scenario: An editor writes an article with a text element, sees it on the page and deletes it
    When I use the "New after" operation of the record "About [Main column]"
    Then the edit form should have the sections:
      | Title and author      |
      | Section               |
      | Article teaser        |
      | Syndication           |
      | Template settings     |
      | Access protection     |
      | Expert settings       |
      | Publish settings      |
    When I fill in the "Title" field with "Webship test article"
    And I tick the "Publish article" check box
    And I save the record
    Then the "Article alias" field should hold "webship-test-article"
    When I save and close the record
    And I expand all the records
    And I use the "Content elements" operation of the record "Webship test article"
    Then the list should say that there are no records
    When I use the "New" operation of the list
    And I paste it at the top
    And I choose "Headline" in the "Element type" field
    And I choose "Text" in the "Element type" field
    And I fill in the "Headline" field with "Webship test headline"
    And I write "A paragraph written by the suite." in the "Text" editor
    And I save and close the record
    Then I should see the record "Webship test headline"
    And the record "Webship test headline" should be published
    When I go to "/about"
    Then I should see "Webship test headline"
    And I should see "A paragraph written by the suite."
    When I go to the "Articles" module of the back end
    And I expand all the records
    And I use the "Delete" operation of the record "Webship test article"
    Then I should not see the record "Webship test article"
    When I go to "/about"
    Then I should not see "A paragraph written by the suite."
