<p align="center"><img src="https://raw.githubusercontent.com/webship/contao-steps/2.0.x/assets/logo.svg" alt="Contao logo" width="160"></p>

# contao-steps

[![Test](https://github.com/webship/contao-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/contao-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/contao-steps) · [GitHub](https://github.com/webship/contao-steps) · [Issues](https://github.com/webship/contao-steps/issues) · [Changelog](https://github.com/webship/contao-steps/blob/2.0.x/CHANGELOG.md) · [Docs](https://webship.co/docs/webship-js/2.0.x/contao-step-definitions) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for testing Contao sites with
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js. The pack covers what every site of the Managed Edition shares, on the long-term support line (5.7) and
the current release line (6.0):

- **the sessions**: a back-end user or a front-end member by the handle of the users registry, the login forms of both,
  a wrong password refused, logging out, and a protected page that asks a visitor to log in;
- **the back end**: its menu of modules, the title of each page, the dashboard, and the refusal of a module or a
  record an account has no right to;
- **records**: the lists and trees of the back end (pages, articles, content elements, news, events, form fields,
  files, users and groups), a record by the text its row shows, its place in a tree, its operations (edit, delete with
  its confirmation, publish and unpublish, new after, content elements …), the global operations of a list, the
  position of a new record, and the search of a list;
- **edit forms**: a field by its label, the rich text editor, a choice that redraws the form (the type of a content
  element), check boxes, saving, a mandatory field the browser refuses, and an error the back end writes under a field;
- **messages**: the confirmations, errors and information of the back end and of the forms of the front end;
- **files**: the upload of a file into a folder of the file manager;
- **the front end**: the main navigation and its current page, the breadcrumb, the news list and the event list with
  their pagination and their readers, and the heading of a page.

The rest is webship-js's own: opening a page (`I go to "/news"`), a text on the page (`I should see "..."`) and the
status of a page (`the response status code should be 404`). The features of this repository use them.

Every step waits on the site itself: the back end draws a new page without reloading the browser, and says so with
an event the step waits for (a page, a frame of the page, or a form drawn again with its errors); a record switched on
or off waits for the back end's answer. No step waits on the clock. No step phrase names the platform.

CI builds the Managed Edition with a test site in a [DDEV](https://ddev.com) project on the runner, on 5.7 and 6.0,
runs the whole suite against it twice on every push and pull request, checks after each run that the site holds what
it held before, and runs the assertions that must fail; see [The test site](#the-test-site) and
[`.github/workflows/test.yml`](.github/workflows/test.yml).

## Logging in first

Most scenarios start by logging in, so these are the steps to know first:

| Step | What it does |
| --- | --- |
| `Given I am a logged in user with the "editor" user` | Logs in as an account of the users registry, by its handle: a back-end user to the back end (it ends on the dashboard), a member with the member login of the front end. The first time in a run through the login form, then its session is put back |
| `When I log in as "editor" with the login form` | Logs in through the login form of the account's area as a person does; fails when the site refuses the login |
| `When I log in to the back end with the username "editor" and the password "wrong-password"` | The back-end login form, as typed: for scenarios about a refused login |
| `When I log in as a member with the username "member" and the password "wrong-password"` | The member login of the page on screen (or of the member login page), as typed |
| `When I log out` | The "Logout" entry of the user menu of the back end, or the "Logout" button of the member login |
| `Then I should be logged in to the back end` / `should not be` | The back end shows its pages, or its login form |
| `Then I should be logged in as a member` / `should not be` | The member login page shows the "Logout" button, or the login form |
| `Then the back end should show "editor" as the logged in user` | The account named in the user menu, top right |
| `Then I should see the login form` / `should not see` | The back end's login form, or the member login on a front-end page |
| `Then the member login should say "You are logged in as member."` | What the member login says to the member |

```gherkin
Scenario: A protected page asks a visitor to log in, and opens for the member
  Given I am an anonymous user
  When I go to "/members-area"
  Then the response status code should be 401
  And I should see the login form
  When I log in as "member" with the login form
  Then the page heading should be "Members area"
```

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, python3, and Node.js 24 or later with npm. The site,
its PHP and its database run in DDEV's containers.

**1. The site.** Either way makes the same site: the Managed Edition with the test content (a page tree, articles, 12
news, 4 events, a contact form, a member login and a protected page) and three accounts with the password
`dD.123123ddd` (see [The test site](#the-test-site)).

The pack's own build script (the one CI runs) makes it in a DDEV project; `APP_VERSION=6.0` builds the current release
line instead of the long-term support line:

```bash
git clone https://github.com/webship/contao-steps.git
SITE_DIR="$PWD/contao-site" contao-steps/.github/scripts/build-ddev-site.sh
```

The site answers at `https://contaosteps.ddev.site` (the back end at `/contao`). Its accounts: `administrator` (back
end, administrator), `editor` (back end, the "Editors" group) and `member` (front end, the "Members" group).

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its Contao plugin
builds the same site in a sites folder and wires this pack into the testing setup of the site:

```bash
bash core/scripts/plugins.sh --require contao --with-needs
bash core/scripts/plugins.sh --activate contao --with-needs
bash core/scripts/plugins.sh --install contao
bash dev/cmd-contao-project.sh contaosite --install --add-users --test-content
bash dev/cmd-tools-testing.sh contaosite --run
```

That site answers at `https://contaosite.ddev.site`. `--test-content` makes the test content, `--add-users` the three
accounts of the Workspace (`administrator`, `editor` and `member`, with the Workspace's shared password; the build
prints it), and `--version 6.0` builds the current release line. A new workspace has the `dev/` sites folder; `test/`
comes with its own plugin.

**2. A test project.**

```bash
mkdir site-tests && cd site-tests
npm init -y
npm install --save-dev webship-js @webship-js/contao-steps
npx init-webship-js
```

**3. `cucumber.js`.** Add the pack's step definitions after webship-js's own, and give the world its parameters:

```javascript
requireModule: ['tsx/cjs'],
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/contao-steps/tests/step-definitions/**/*.js',
],
tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail',
worldParameters: {
  launchUrl: process.env.LAUNCH_URL || 'https://contaosteps.ddev.site',
  // The back end, and the front-end page with the member login.
  backEndPath: '/contao',
  memberLoginPath: '/member-login',
  users: {
    // The accounts of the test site (step 1): where each logs in.
    administrator: { username: 'administrator', password: 'dD.123123ddd', area: 'back end' },
    editor: { username: 'editor', password: 'dD.123123ddd', area: 'back end' },
    member: { username: 'member', password: 'dD.123123ddd', area: 'front end' },
  },
  // An error page (404, 401, 403) and a form the back end refuses (422) make the browser log "Failed to load
  // resource": the scenarios that open one carry @js-off.
  javascript: { mode: 'warn', levels: ['error'], beforeScenario: false, afterScenario: true },
  // … webship-js's own parameters (minWaitTime, screenshot …)
},
```

This repository's own [`cucumber.js`](cucumber.js) is a whole example.

**4. A feature.** Copy one of the pack's features (they ship in
`node_modules/@webship-js/contao-steps/tests/features/`, with the fixture of the upload in `tests/fixtures/`) into
`tests/features/`, or write one:

```gherkin
Feature: The news
  Scenario: The news list and its pages
    Given I am an anonymous user
    When I go to "/news"
    Then the news list should show 5 items
    And the pagination should say "Page 1 of 3"
    When I go to page "Next" of the list
    Then the pagination should say "Page 2 of 3"
```

**5. Run.** Set `LAUNCH_URL` to the site's address (the default is the build script's), and run:

```bash
LAUNCH_URL=https://contaosteps.ddev.site npx cucumber-js
LAUNCH_URL=https://contaosite.ddev.site npx cucumber-js        # the Workspace's site
npx cucumber-js tests/features/news.feature                     # one feature
CUCUMBER_TAGS=@front-end npx cucumber-js                        # one tag
```

## Install

```bash
npm install --save-dev webship-js @webship-js/contao-steps
```

Then add its steps to `cucumber.js`, after those of webship-js, as in [From nothing to a green run](#from-nothing-to-a-green-run).

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the [`@webship.co/workspace-contao`](https://webship.co/docs/webship-workspace/1.0.x/plugins/contao) plugin builds a site and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-contao#install).

## Steps

Each step's JSDoc in [`tests/step-definitions/`](tests/step-definitions) gives five ways to write it and what it says
when it fails.

### The back end

| Step | What it does |
| --- | --- |
| `When I go to the "News" module of the back end` | The module's entry in the menu; waits for its page |
| `Then the back-end menu should offer the "Users" module` / `should not offer` | An entry of the menu |
| `Then the back-end menu should offer exactly these modules:` | The whole menu, in its order (a table, one module a row) |
| `Then the back-end page should be "News › News"` | The title of the page as the browser tab shows it, without the host |
| `Then I should see the back-end dashboard` | The "Dashboard" page the back end opens on |
| `Then the back end should refuse me the "Pages" module` | Opens the module's address and expects the refusal (HTTP 403) that names it |
| `Then the back end should refuse it with "Not enough permissions"` | The refusal page of the back end and the reason it gives |
| `When I open the back-end address "?do=page&act=edit&id=2"` | A page of the back end by its address |

### Records

| Step | What it does |
| --- | --- |
| `Then I should see the record "Sample news 12"` / `should not see` | A row of the list or tree by the text it shows (its title, before a `[date]` or `(details)`) |
| `Then the list should show 12 records` | The rows the list shows (the open branches of a tree) |
| `Then the list should start with these records:` | The first rows, in their order |
| `Then the list should say that there are no records` | "No records found.", or "No records match the current filter settings." |
| `Then the record "Team" should be inside "About"` | The parent of a record in a tree |
| `When I expand all the records` | "Expand all", then each branch still closed by its arrow |
| `When I use the "Delete" operation of the record "Webship test article"` | An entry of the record's operations menu ("Edit", "Copy", "Move", "Delete", "Content elements", "News items", "New after" …); "Delete" confirms; "Publish", "Unpublish", "Show" and "Hide" switch the record in place and wait for the back end's answer |
| `Then the record "About" should offer the "Delete" operation` / `should not offer` | An entry of the record's operations menu |
| `Then the record "Team" should be published` / `unpublished` | The record's toggle icon |
| `When I use the "New" operation of the list` | A button above the list or the form ("New", "Go back", "Upload files", "New folder" …) |
| `When I paste it at the top` / `When I paste it into the folder "files/content"` | The position of a new record, or the folder of an upload |
| `When I search the list for "Sample news 05"` | The search of the list's panel; the back end keeps it until it is reset |
| `When I reset the search of the list` | "Reset" (nothing to do when nothing is searched) |

### Forms

| Step | What it does |
| --- | --- |
| `When I fill in the "Title" field with "Webship test article"` | A field by its label without the star of a mandatory field; a rich text area is written in its editor |
| `When I write "A paragraph." in the "Text" editor` | The rich text editor of a field, once it is ready |
| `When I choose "Headline" in the "Element type" field` | An option of a drop-down by its name; a choice that redraws the form waits for it |
| `When I tick the "Publish article" check box` / `untick` | A check box by its label |
| `When I save the record` / `When I save and close the record` | "Save" or "Save and close"; fails when the browser would not send the form or the back end refused it |
| `When I try to save the record` | Sends the form without expecting it saved: for the scenarios about refusals |
| `When I send the form` / `When I send the form without the browser's checks` | A form of the front end; the second turns the browser's own checks off, so the site's refusals show |
| `Then the form should not be sent because the "Title" field is empty` | A mandatory field the browser refuses while it is empty |
| `Then the "Date" field should show an error containing "YYYY-MM-DD"` | The error the site wrote under a field |
| `Then the "Title" field should show no error` | No error under the field |
| `Then the "Article alias" field should hold "webship-test-article"` | The value of a field (a drop-down by its option, an editor by its text) |
| `Then the edit form should have the sections:` | The sections of the form, in their order |

### Messages and files

| Step | What it does |
| --- | --- |
| `Then I should see the confirmation "The data has been purged"` / `should not see` | A message of a kind: `confirmation`, `error` or `information` |
| `When I press the "Purge data" button of the back end` | A button of the back-end page that is not an operation; waits for the page |
| `When I upload the file "tests/fixtures/webship-upload.txt"` | A file into the upload form of the file manager; waits until it arrived, or fails with the reason |

### The front end

| Step | What it does |
| --- | --- |
| `Then the main navigation should list:` | The first level of the main navigation, in its order |
| `Then the main navigation should have "News"` / `should not have` | An entry of the main navigation |
| `Then "News" should be the current page of the main navigation` | The entry marked as the page on screen |
| `When I follow "Events" in the main navigation` | Clicks an entry |
| `Then the breadcrumb should be "Webship Test Site › News"` / `should start with` | The breadcrumb from the top, its entries joined with " › " |
| `Then the news list should show 5 items` | The items of the news list (or the event list) on the page |
| `Then the news list should start with:` | Its first items, in their order |
| `Then the event list should show "Sample event 01"` / `should not show` | An item by its title |
| `When I open "Sample news 12" in the news list` | The heading link of an item |
| `Then I should see the news item "Sample news 12"` | The reader page of a news item (or `the event`) |
| `Then the pagination should say "Page 1 of 3"` | The summary of the pagination |
| `When I go to page "Next" of the list` | A page number, or `Next`, `Previous`, `First`, `Last` |
| `Then the page heading should be "Page not found"` | The first level-one heading of the page |

## Rules of a suite

- **Accounts are configuration.** The build makes them; a scenario never creates or deletes a user or a member.
- **What a scenario adds, it removes**: the features add a page, articles with a content element, a news item and a
  file, and delete them through the back end; a page they unpublish, they publish again. CI checks after each run that
  the site holds what it held before.
- **A search stays.** The back end remembers the search of a list for the account; a scenario that searches resets the
  search before it ends.
- **An error page logs a browser error** ("Failed to load resource" for a 401, 403 or 404, and for a form the back end
  refuses with 422): the scenarios that meet one carry `@js-off`.

## What the site does that a suite meets

- The back end draws its pages in place, without a page load; the steps wait for its own events. A list's search and
  filters load into a frame of the page.
- "New" (and "New after") creates the record at once and opens its form; a list of content elements first asks for
  the position of the new element.
- Mandatory fields carry the browser's `required`: the browser refuses an empty one before the site sees it. The site's
  own refusals (a date in the wrong format) come back with HTTP 422 and the error under the field.
- Deleting asks for a confirmation in a dialog of the browser.
- Publishing and unpublishing switch the icon at once and the record a moment later, when the back end answers.
- Trees remember which branches were open; the label of "Expand all" can disagree with what the tree shows.
- A protected page answers HTTP 401 to a visitor, with the page for that error (a login form on the test site); an
  unpublished page answers 404.
- On 6.0 the breadcrumb of a reader page ends with the item itself, on 5.7 with the reader page.

## Users and roles

The accounts this suite signs in as, each with a real role of Contao (the build makes them with its own tools).

| User | Role in Contao | What they can do |
| --- | --- | --- |
| `administrator` | Administrator (back end) | Everything |
| `editor` | back-end group Editors | Articles, news, events, files |
| `member` | front-end member group Members | Member login, protected pages |

Roles as Contao documents them: https://docs.contao.org/5.x/manual/en/user-management/users/

## Test users

| Handle | Username | Area | Used for |
| --- | --- | --- | --- |
| `administrator` | `administrator` | back end, administrator | the page tree, forms, accounts, maintenance |
| `editor` | `editor` | back end, "Editors" group (articles, news, events and files of `files/content`) | articles, news, events, files, the refusals |
| `member` | `member` | front end, "Members" group | the member login and the protected page |

## The test site

[`.github/scripts/build-ddev-site.sh`](.github/scripts/build-ddev-site.sh) makes it in a DDEV project (`php`, PHP 8.4,
MariaDB, the web container capped at 1 GB):

1. the Managed Edition (`contao/managed-edition`, 5.7 or 6.0) with Composer in the web container: the core, news,
   events, FAQ, listing, comments and newsletter bundles;
2. the database schema with the site's own migrations (`contao:migrate`), and the administrator with its own console
   (`contao:user:create`);
3. two files in `files/content` (a picture and a document), synchronised into the file manager (`contao:filesync`);
4. the test content of [`site/test-data.php`](site/test-data.php), written through the site's own database
   connection: a theme with a page layout (the main navigation in the header, the breadcrumb and the articles in the
   main column), the pages Home, News, Events, About and Team, Contact and Thank you, Member login, Members area
   (protected) and the 401, 403 and 404 pages, an article with content elements on each, a news archive with 12 news
   (the list shows 5 a page), a calendar with 4 coming events, the contact form (Name, E-mail address and Message,
   mandatory, leading to Thank you), the member login, the "Editors" user group and the editor, the "Members" member
   group and the member.

`COUNTS_ONLY=1` prints what the site holds (the records of each table, the published ones, checksums of the titles,
and the files on disk); CI compares it before and after each run. `ACCOUNTS_ONLY=1` gives the accounts back their
address, password and group.

## The assertions that must fail

[`tests/must-fail/`](tests/must-fail) asserts what the site is not (a module an editor does not have, a record that is
not in a list, a page in the wrong branch, the wrong current page, an error a field does not show …).
`npm run test:must-fail` runs them and checks that each one fails at its last step with the message its description
announces and a hint, so a step that would pass anywhere is caught.

## Logo

The logo is the Contao icon of [Simple Icons](https://simpleicons.org) 16.37.0 (CC0-1.0), filled with the brand colour
the set lists (`#F47C00`).

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

MIT, see [LICENSE](LICENSE). The pack only tests the content management system: it holds none of its code.
