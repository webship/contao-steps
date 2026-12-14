'use strict';

// The records of a back-end list or tree: the page tree, the articles, the
// content elements of an article, the news of an archive, the events of a
// calendar, the fields of a form, the files, the users and the groups. A
// record is found by the text its row shows (its title, its name); its
// operations by the names its operations menu shows them with.

const { When, Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  clean,
  listed,
  backEndAction,
  eventually,
  records,
  recordHas,
  findRecord,
  recordOperations,
  toggleState,
  runOperation,
  globalOperation,
  globalOperations,
} = require('./contao-helpers');

const LIST_HINT = 'Name a record by its title as the list shows it. A tree shows only its open branches ("I expand all the records"); a search of a list stays until it is reset ("I reset the search of the list").';

/**
 * Assert that the list or tree on screen shows, or does not show, a record,
 * by the text its row shows. A record that is going away (after a delete)
 * is waited for until it is gone.
 *
 * Example #1: Then I should see the record "Sample news 12"
 * Example #2: Then I should not see the record "Webship test article"
 * Example #3: And we should see the record "About"
 * Example #4: But I should not see the record "Sample news 01"
 * Example #5: Then we should see the record "sample-picture.png"
 */
Then(/^(I |we )*should( not)* see the record "([^"]*)"$/, async function (pronounCase, notCase, name) {
  if (!notCase) {
    await findRecord(this, name);
    return;
  }
  await eventually(this, () => records(this), (list) => !list.some((r) => r.visible && recordHas(r, name)), () => ({
    message: `Expected the list not to show the record "${name}", but it does (${this.page.url()}).`,
    hint: 'A record that a scenario deleted is gone from the list once the back end drew it again; a search may hide others.',
  }));
});

/**
 * Assert how many records the list or tree on screen shows (the open
 * branches of a tree only).
 *
 * Example #1: Then the list should show 12 records
 * Example #2: Then the list should show 1 record
 * Example #3: And the list should show 4 records
 * Example #4: But the list should show 0 records
 * Example #5: Then the list should show 3 records
 */
Then(/^the list should show (\d+) records?$/, async function (count) {
  const wanted = Number(count);
  await eventually(this, async () => (await records(this)).filter((r) => r.visible), (list) => list.length === wanted, (list) => ({
    message: `Expected the list to show ${wanted} record(s), but it shows ${list.length}: ${listed(list.map((r) => r.label))}.`,
    hint: LIST_HINT,
  }));
});

/**
 * Assert the order of the records of the list on screen, from the top: the
 * first records must be these, in this order.
 *
 * Example #1: Then the list should start with these records:
 * Example #2: And the list should start with these records:
 * Example #3: Then the list should start with these records:
 * Example #4: But the list should start with these records:
 * Example #5: Then the list should start with these records:
 */
Then(/^the list should start with these records:$/, async function (table) {
  const wanted = table.raw().map((row) => clean(row[0])).filter(Boolean);
  await eventually(this, async () => (await records(this)).filter((r) => r.visible), (list) => wanted.every((name, i) => list[i] && recordHas(list[i], name)), (list) => ({
    message: `Expected the list to start with ${listed(wanted)}, but it starts with ${listed(list.slice(0, wanted.length + 2).map((r) => r.label))}.`,
    hint: 'The list sorts its records the way its module does (news by date, newest first; pages as the tree has them).',
  }));
});

/**
 * Assert that one record sits directly inside another in the tree on screen
 * (a page inside its parent page, a file inside its folder).
 *
 * Example #1: Then the record "Team" should be inside "About"
 * Example #2: Then the record "News article" should be inside "News"
 * Example #3: And the record "sample-picture.png" should be inside "content"
 * Example #4: But the record "Thank you" should be inside "Contact"
 * Example #5: Then the record "Event" should be inside "Events"
 */
Then(/^the record "([^"]*)" should be inside "([^"]*)"$/, async function (child, parent) {
  const { row } = await findRecord(this, child);
  const parentLines = await row.evaluate((el) => {
    // A child's row sits in the list of children that follows its parent's row in the tree.
    let list = el.closest('ul');
    while (list) {
      const holder = list.closest('li');
      if (!holder) return null;
      let prev = holder.previousElementSibling;
      while (prev && !prev.hasAttribute('data-contao--operations-menu-record-id-value')) prev = prev.previousElementSibling;
      const row = holder.hasAttribute('data-contao--operations-menu-record-id-value') && holder !== el ? holder : prev;
      if (row && row !== el) {
        const own = row.querySelector(':scope > .tl_left, :scope > div > .tl_left, :scope .tl_left') || row;
        return (own.innerText || '').split(/[\n\t]+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
      }
      list = holder.parentElement && holder.parentElement.closest('ul');
    }
    return null;
  });
  if (!parentLines || !recordHas({ lines: parentLines }, parent)) {
    throw friendly({
      message: `Expected the record "${child}" to be inside "${parent}", but it is inside ${parentLines ? `"${parentLines.join(' ')}"` : 'nothing (it is at the top of the tree)'}.`,
      hint: 'The tree shows a record inside the record above it, one level deeper; expand the branches first.',
    });
  }
});

/**
 * Open every branch of the tree on screen ("Expand all").
 *
 * Example #1: When I expand all the records
 * Example #2: When we expand all the records
 * Example #3: And I expand all the records
 * Example #4: Given I expand all the records
 * Example #5: Then I expand all the records
 */
When(/^(I |we )*expand all the records$/, { timeout: 120000 }, async function (pronounCase) {
  const page = this.page;
  const toggle = page.locator('#tl_buttons .header_toggle').filter({ visible: true }).first();
  const foldable = () => page.locator('#tl_listing a.foldable:has(img[alt="Expand node"]), .tl_listing_container a.foldable:has(img[alt="Expand node"])').filter({ visible: true });
  if (!(await toggle.count()) && !(await foldable().count())) {
    throw friendly({ message: `The list on screen (${page.url()}) has no "Expand all" operation and no closed branch.`, hint: 'Trees (pages, articles, files) and the lists of records with children can be expanded.' });
  }
  // "Expand all" opens every branch at once; the back end remembers it, so its label can say "Collapse all" while a
  // branch drawn before is still closed. Then each closed branch is opened the way a person does, by its arrow.
  if (await toggle.count() && /expand/i.test(clean(await toggle.textContent()))) {
    await toggle.click();
    await eventually(this, async () => clean(await toggle.textContent().catch(() => '')), (label) => /collapse/i.test(label), (label) => ({
      message: `"Expand all" did not open the tree: the operation still reads "${label}".`,
      hint: 'The back end opens the branches in the background; check that the account may see them.',
    }));
  }
  for (let round = 0; round < 200; round += 1) {
    const closed = foldable();
    if (!(await closed.count())) return;
    const arrow = closed.first();
    const id = await arrow.getAttribute('data-contao--toggle-nodes-id-param');
    await arrow.click();
    await eventually(this, () => page.locator(`a.foldable[data-contao--toggle-nodes-id-param="${id}"] img[alt="Expand node"]`).filter({ visible: true }).count(), (n) => n === 0, () => ({
      message: `The branch ${id} of the tree did not open.`,
      hint: 'The back end loads the records of a branch in the background when its arrow is clicked.',
    }));
  }
  throw friendly({ message: 'The tree kept closed branches after 200 of them were opened.', hint: 'Open the branch you need by its record instead.' });
});

/**
 * Run an operation of a record from its operations menu, by the names the
 * menu shows ("Edit", "Copy", "Move", "Delete", "Details", "Content elements",
 * "Articles", "New after", "New inside"). "Delete" asks for a confirmation,
 * which the step gives. "Publish", "Unpublish", "Show" and "Hide" switch the
 * record in place; the step waits for its icon to change.
 *
 * Example #1: When I use the "Edit" operation of the record "About"
 * Example #2: When we use the "Delete" operation of the record "Webship test article"
 * Example #3: And I use the "Content elements" operation of the record "About"
 * Example #4: When I use the "Unpublish" operation of the record "Team"
 * Example #5: And we use the "New after" operation of the record "About"
 */
When(/^(I |we )*use the "([^"]*)" operation of the record "([^"]*)"$/, { timeout: 60000 }, async function (pronounCase, operation, name) {
  await runOperation(this, name, operation);
});

/**
 * Assert that a record offers, or does not offer, an operation in its
 * operations menu (an account without the right is not offered it).
 *
 * Example #1: Then the record "About" should offer the "Delete" operation
 * Example #2: Then the record "Sample news 12" should not offer the "Delete" operation
 * Example #3: And the record "Editors" should offer the "Edit" operation
 * Example #4: But the record "About" should not offer the "Move" operation
 * Example #5: Then the record "content" should offer the "Upload files" operation
 */
Then(/^the record "([^"]*)" should( not)* offer the "([^"]*)" operation$/, async function (name, notCase, operation) {
  const { row } = await findRecord(this, name);
  const offered = await recordOperations(this, row);
  if (Boolean(notCase) === offered.includes(operation)) {
    throw friendly({
      message: `Expected the record "${name}" ${notCase ? 'not ' : ''}to offer "${operation}". It offers: ${listed(offered)}.`,
      hint: 'The operations menu of a record lists what the account may do with it.',
    });
  }
});

/**
 * Assert that a record is published (visible) or unpublished (hidden): its
 * toggle icon offers the opposite ("Unpublish" while it is published, "Show"
 * while a content element is hidden).
 *
 * Example #1: Then the record "Team" should be published
 * Example #2: Then the record "Team" should be unpublished
 * Example #3: And the record "Sample news 12" should be published
 * Example #4: But the record "About" should be published
 * Example #5: Then the record "Webship test headline" should be unpublished
 */
Then(/^the record "([^"]*)" should be (published|unpublished)$/, async function (name, state) {
  const { row } = await findRecord(this, name);
  const wanted = state === 'published' ? ['Unpublish', 'Hide'] : ['Publish', 'Show'];
  await eventually(this, () => toggleState(row), (seen) => wanted.includes(seen), (seen) => ({
    message: `Expected the record "${name}" to be ${state}, but its icon offers "${seen || 'nothing'}" (it is ${['Unpublish', 'Hide'].includes(seen) ? 'published' : 'unpublished'}).`,
    hint: 'A published record offers "Unpublish" (or "Hide"), an unpublished one "Publish" (or "Show").',
  }));
});

/**
 * Use a global operation of the page, by the name its button shows: the
 * buttons above a list or a form ("New", "Go back", "Edit multiple", "New
 * folder", "Upload files", "Synchronize").
 *
 * Example #1: When I use the "New" operation of the list
 * Example #2: When we use the "Go back" operation of the list
 * Example #3: And I use the "Upload files" operation of the list
 * Example #4: When I use the "New folder" operation of the list
 * Example #5: Then I use the "Go back" operation of the list
 */
When(/^(I |we )*use the "([^"]*)" operation of the list$/, async function (pronounCase, name) {
  const control = globalOperation(this, name);
  if (!(await control.count())) {
    throw friendly({ message: `The page offers no "${name}" operation. Its operations are: ${listed(await globalOperations(this))}.`, hint: 'The operations are the buttons above the list or the form.' });
  }
  await backEndAction(this, () => control.click(), `the "${name}" operation`);
});

/**
 * Choose where a new or a moved record goes, after "New" in a list that asks
 * for a position ("Next, please choose the (new) position of the element"):
 * the paste button by its name ("at the top", "into folder files/content",
 * "after", "into").
 *
 * Example #1: When I paste it at the top
 * Example #2: When we paste it into the folder "files/content"
 * Example #3: And I paste it at the top
 * Example #4: When I paste it into the folder "files"
 * Example #5: Then we paste it at the top
 */
When(/^(I |we )*paste it (?:at the top|into the folder "([^"]*)")$/, async function (pronounCase, folder) {
  const alt = folder ? (folder === 'files' ? 'Paste into the root folder' : `Paste into folder "${folder}"`) : 'Paste at the top';
  const button = this.page.locator('#tl_listing a, #tl_listing button, .tl_listing_container a, .tl_listing_container button').filter({ has: this.page.locator(`img[alt="${alt.replace(/"/g, '\\"')}"]`) }).first();
  if (!(await button.count())) {
    const offered = await this.page.locator('#tl_listing img[alt^="Paste"], .tl_listing_container img[alt^="Paste"]').evaluateAll((imgs) => imgs.map((i) => i.alt));
    throw friendly({ message: `The page offers no "${alt}" position. It offers: ${listed(offered)}.`, hint: 'A list asks for a position after "New" (content elements) or "Upload files" (a folder for the files).' });
  }
  await backEndAction(this, () => button.click(), `"${alt}"`);
});

/**
 * Search the list on screen for a text, in the field the search panel offers
 * by default (the title), as a person types it and presses Enter. The search
 * stays for that list until it is reset.
 *
 * Example #1: When I search the list for "Sample news 05"
 * Example #2: When we search the list for "Sample event 01"
 * Example #3: And I search the list for "Editor"
 * Example #4: When I search the list for "Nothing like this"
 * Example #5: Then we search the list for "Contact"
 */
When(/^(I |we )*search the list for "([^"]*)"$/, async function (pronounCase, text) {
  const field = this.page.locator('input[name="tl_value"]').filter({ visible: true }).first();
  if (!(await field.count())) {
    throw friendly({ message: `The list on screen (${this.page.url()}) has no search field.`, hint: 'Lists of records have a search panel above them ("Search", "Field", "Keyword").' });
  }
  await field.fill(text);
  await backEndAction(this, () => field.press('Enter'), `searching the list for "${text}"`);
});

/**
 * Reset the search and the filters of the list on screen ("Reset"), so the
 * list shows all its records again.
 *
 * Example #1: When I reset the search of the list
 * Example #2: When we reset the search of the list
 * Example #3: And I reset the search of the list
 * Example #4: Then I reset the search of the list
 * Example #5: Given I reset the search of the list
 */
When(/^(I |we )*reset the search of the list$/, async function (pronounCase) {
  const reset = this.page.locator('#filter_reset, button[name="filter_reset"]').filter({ visible: true }).first();
  if (!(await reset.count())) {
    throw friendly({ message: `The list on screen (${this.page.url()}) has no "Reset" button.`, hint: 'Lists of records have a search panel with "Apply" and "Reset".' });
  }
  // The back end turns "Reset" off while nothing is searched or filtered: there is nothing to reset.
  if (await reset.isDisabled()) return;
  await backEndAction(this, () => reset.click(), 'resetting the search');
});

/**
 * Assert that the list on screen holds no record: "No records found.", or
 * "No records match the current filter settings." after a search.
 *
 * Example #1: Then the list should say that there are no records
 * Example #2: And the list should say that there are no records
 * Example #3: Then the list should say that there are no records
 * Example #4: But the list should say that there are no records
 * Example #5: Then the list should say that there are no records
 */
Then(/^the list should say that there are no records$/, async function () {
  // "No records found." in an empty list, "No records match the current filter settings." in a searched one.
  const note = this.page.locator('#main [class^="tl_empty"], #main [class*=" tl_empty"]').filter({ visible: true }).first();
  try {
    await note.waitFor({ state: 'visible', timeout: budget(this) });
  } catch {
    const list = await records(this);
    throw friendly({ message: `Expected the list to say that it holds no record ("No records found."), but it shows ${list.length} record(s): ${listed(list.map((r) => r.label))}.`, hint: LIST_HINT });
  }
});

