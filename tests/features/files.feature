@files
Feature: The file manager
  As an editor of the site
  I want to upload files and remove them
  So that the pages can use them

  Scenario: An editor uploads a file into the content folder and deletes it
    Given I am a logged in user with the "editor" user
    When I go to the "Files" module of the back end
    And I expand all the records
    Then I should see the record "sample-picture.png"
    And the record "sample-picture.png" should be inside "content"
    When I use the "Upload files" operation of the list
    And I paste it into the folder "files/content"
    And I upload the file "tests/fixtures/webship-upload.txt"
    And I use the "Go back" operation of the list
    And I expand all the records
    Then I should see the record "webship-upload.txt"
    When I use the "Delete" operation of the record "webship-upload.txt"
    Then I should not see the record "webship-upload.txt"
