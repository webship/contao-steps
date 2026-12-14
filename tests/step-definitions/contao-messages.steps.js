'use strict';

// The messages of the back end and of the forms of the front end, the
// buttons of a back-end page that are not operations (maintenance), and the
// file upload of the file manager.

const path = require('path');
const fs = require('fs');
const { When, Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  listed,
  backEndAction,
  eventually,
  pageMessages,
} = require('./contao-helpers');

const KINDS = { confirmation: 'confirmation', error: 'error', information: 'information' };

/**
 * Assert a message the page shows, by its kind: a confirmation of the back
 * end ("The data has been purged"), an error (of the back end, of a form, of
 * a login) or an information. The text is matched as a part of the message.
 *
 * Example #1: Then I should see the confirmation "The data has been purged"
 * Example #2: Then I should see the error "Login failed"
 * Example #3: And we should see the error "The data could not be saved because an error occurred!"
 * Example #4: But I should not see the error "Login failed"
 * Example #5: Then we should see the information "seems to be your first login"
 */
Then(/^(I |we )*should( not)* see the (confirmation|error|information) "([^"]*)"$/, async function (pronounCase, notCase, kind, text) {
  const read = async () => (await pageMessages(this)).filter((m) => m.kind === KINDS[kind]);
  if (notCase) {
    const seen = await read();
    if (seen.some((m) => m.text.includes(text))) {
      throw friendly({ message: `Expected no ${kind} "${text}", but the page shows it: ${listed(seen.map((m) => m.text))}.`, hint: 'The page shows its messages above the list or the form, and the errors of a form under its fields.' });
    }
    return;
  }
  await eventually(this, read, (seen) => seen.some((m) => m.text.includes(text)), (seen) => ({
    message: `Expected the ${kind} "${text}", but the page (${this.page.url()}) shows ${seen.length ? listed(seen.map((m) => m.text)) : `no ${kind}`}.`,
    hint: 'A confirmation and an information show above the list or the form; an error also shows under the field it is about.',
  }));
});

/**
 * Press a button of the back-end page on screen by its label, one that is not
 * an operation of a record or of the list ("Purge data", "Upload files",
 * "Apply"), and wait for the back end to draw the page that follows.
 *
 * Example #1: When I press the "Purge data" button of the back end
 * Example #2: When we press the "Upload files and go back" button of the back end
 * Example #3: And I press the "Purge data" button of the back end
 * Example #4: When I press the "Apply" button of the back end
 * Example #5: Then we press the "Purge data" button of the back end
 */
When(/^(I |we )*press the "([^"]*)" button of the back end$/, { timeout: 60000 }, async function (pronounCase, label) {
  const button = this.page.locator('#main button, #main input[type="submit"]').filter({ visible: true }).filter({ hasText: new RegExp('^\\s*' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$') }).first();
  const byValue = this.page.locator(`#main input[type="submit"][value="${label.replace(/"/g, '\\"')}"]`).filter({ visible: true }).first();
  const control = (await button.count()) ? button : byValue;
  if (!(await control.count())) {
    const labels = await this.page.locator('#main button, #main input[type="submit"]').filter({ visible: true }).evaluateAll((bs) => bs.map((b) => (b.textContent || b.value || '').replace(/\s+/g, ' ').trim()));
    throw friendly({ message: `The back-end page has no "${label}" button. Its buttons are: ${listed(labels)}.`, hint: 'Name the button by the text it shows.' });
  }
  await backEndAction(this, () => control.click(), `pressing "${label}"`);
});

/**
 * Upload a file with the upload form of the file manager (after "Upload
 * files" and the folder to upload to): the file goes up at once, and the step
 * waits until the form says it arrived, or fails with the reason the site
 * gives. The path is relative to the project (a fixture of the suite).
 *
 * Example #1: When I upload the file "tests/fixtures/webship-upload.txt"
 * Example #2: When we upload the file "tests/fixtures/webship-upload.txt"
 * Example #3: And I upload the file "tests/fixtures/webship-upload.txt"
 * Example #4: When I upload the file "tests/fixtures/webship-upload.txt"
 * Example #5: Then we upload the file "tests/fixtures/webship-upload.txt"
 */
When(/^(I |we )*upload the file "([^"]*)"$/, { timeout: 60000 }, async function (pronounCase, file) {
  const full = path.resolve(process.cwd(), file);
  const local = fs.existsSync(full) ? full : path.resolve(__dirname, '..', '..', file);
  if (!fs.existsSync(local)) {
    throw friendly({ message: `The file "${file}" does not exist (looked in ${process.cwd()} and in the pack).`, hint: 'Give the path relative to the project, for instance tests/fixtures/webship-upload.txt.' });
  }
  const input = this.page.locator('input.dz-hidden-input, .dropzone input[type="file"], #main input[type="file"]').first();
  if (!(await input.count())) {
    throw friendly({ message: `The page (${this.page.url()}) has no upload form.`, hint: 'Open the file manager, use "Upload files" and choose the folder ("I paste it into the folder "files/content"").' });
  }
  const before = await this.page.locator('.dz-preview').count();
  await input.setInputFiles(local);
  const name = path.basename(local);
  const state = await eventually(this, () => this.page.locator('.dz-preview').evaluateAll((items) => items.map((i) => ({ cls: i.className, text: i.textContent.replace(/\s+/g, ' ').trim() }))),
    (items) => items.length > before && /dz-complete|dz-error|dz-success/.test(items[items.length - 1].cls),
    (items) => ({ message: `The upload of "${name}" did not finish within ${budget(this)} ms (${items.length ? items[items.length - 1].cls : 'no file listed'}).`, hint: 'The upload form sends each file as soon as it is chosen; a large file takes longer.' }));
  const last = state[state.length - 1];
  if (!/dz-success/.test(last.cls)) {
    throw friendly({ message: `The site refused the upload of "${name}": ${last.text}.`, hint: 'The upload form lists the file types and the largest size it takes.' });
  }
});
