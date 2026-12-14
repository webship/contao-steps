'use strict';

// Forms: the edit form of a record in the back end (its fields, the rich
// text editor, the choices that redraw the form, saving it and its refusals)
// and the forms of the front end (the form generator's forms). A field is
// found by its label as the page writes it, without the star of a mandatory
// field.

const { When, Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  clean,
  listed,
  inBackEnd,
  backEndAction,
  eventually,
  findField,
  fieldError,
  richTextFrame,
  pageMessages,
} = require('./contao-helpers');

/** The form a field belongs to, or the one form of the page with a submit button. */
function formOf(world) {
  if (world.__lastField) return world.__lastField.locator('xpath=ancestor::form[1]');
  return world.page.locator(inBackEnd(world) ? '#main form.tl_edit_form, #main form' : '#main form, form').filter({ has: world.page.locator('button[type="submit"], input[type="submit"]') }).first();
}

/** The labels of the fields of a form the browser would not send, and why. */
async function invalidFields(form) {
  return form.evaluate((f) => [...f.elements].filter((el) => el.willValidate && !el.checkValidity()).map((el) => {
    const label = el.labels && el.labels[0] ? el.labels[0].cloneNode(true) : null;
    if (label) label.querySelectorAll('.invisible, span.mandatory').forEach((n) => n.remove());
    return `${label ? label.textContent.replace(/\s+/g, ' ').trim().replace(/\s*\*$/, '') : el.name}: ${el.validationMessage.replace(/\.$/, '')}`;
  })).catch(() => []);
}

/**
 * Fill in a text field, a text area or a password field by its label. A text
 * area that the page turned into a rich text editor is written in the
 * editor.
 *
 * Example #1: When I fill in the "Title" field with "Webship test article"
 * Example #2: When we fill in the "Name" field with "A visitor"
 * Example #3: And I fill in the "E-mail address" field with "visitor@example.com"
 * Example #4: And I fill in the "Message" field with "Hello from the suite."
 * Example #5: When I fill in the "Date" field with "31.31.2026"
 */
When(/^(I |we )*fill in the "([^"]*)" field with "([^"]*)"$/, async function (pronounCase, label, value) {
  const field = await findField(this, label);
  this.__lastField = field;
  const editor = await richTextFrame(this, field);
  if (editor) {
    const body = editor.locator('body');
    await body.waitFor({ state: 'visible', timeout: budget(this) });
    await body.fill(value);
    return;
  }
  await field.fill(value);
});

/**
 * Write a text in the rich text editor of a field (the editor of a text
 * element, a teaser, a news text), replacing what it held. The step waits
 * for the editor to be ready and fails when the field has no editor.
 *
 * Example #1: When I write "A paragraph written by the suite." in the "Text" editor
 * Example #2: When we write "The teaser of the news." in the "Teaser" editor
 * Example #3: And I write "Second paragraph." in the "Text" editor
 * Example #4: When I write "A short text." in the "Text" editor
 * Example #5: Then we write "Changed by the suite." in the "Text" editor
 */
When(/^(I |we )*write "([^"]*)" in the "([^"]*)" editor$/, async function (pronounCase, value, label) {
  const field = await findField(this, label);
  this.__lastField = field;
  const editor = await richTextFrame(this, field);
  if (!editor) {
    throw friendly({ message: `The field "${label}" is a plain field, not a rich text editor.`, hint: 'Fill it in with "I fill in the "..." field with "..."".' });
  }
  const body = editor.locator('body[contenteditable="true"], body.mce-content-body').first();
  try {
    await body.waitFor({ state: 'visible', timeout: budget(this) });
  } catch (err) {
    throw friendly({ message: `The rich text editor of "${label}" did not get ready within ${budget(this)} ms.`, cause: err, hint: 'The editor loads with the page; check the browser console for errors.' });
  }
  await body.fill(value);
});

/**
 * Choose an option of a drop-down field by its label. A choice that changes
 * the form (the type of a content element) redraws it: the step waits for
 * the back end to draw it again.
 *
 * Example #1: When I choose "Headline" in the "Element type" field
 * Example #2: When we choose "Text" in the "Element type" field
 * Example #3: And I choose "Editor" in the "Author" field
 * Example #4: When I choose "Main column" in the "Display in" field
 * Example #5: And we choose "Administrator" in the "Author" field
 */
When(/^(I |we )*choose "([^"]*)" in the "([^"]*)" field$/, async function (pronounCase, option, label) {
  const field = await findField(this, label);
  this.__lastField = field;
  const info = await field.evaluate((el, wanted) => {
    if (el.tagName !== 'SELECT') return { error: 'not a drop-down' };
    const match = [...el.options].find((o) => o.text.replace(/\s+/g, ' ').trim() === wanted || o.value === wanted);
    return {
      value: match ? match.value : null,
      options: [...el.options].map((o) => o.text.replace(/\s+/g, ' ').trim()).filter((t) => t && t !== '-'),
      redraws: /autoSubmit/.test(el.getAttribute('onchange') || '') || /submit/.test(el.getAttribute('data-action') || ''),
      current: el.value,
    };
  }, option);
  if (info.error) throw friendly({ message: `The field "${label}" is ${info.error}.`, hint: 'Fill in a text field with "I fill in the "..." field with "..."".' });
  if (info.value === null) throw friendly({ message: `The field "${label}" has no option "${option}". Its options are: ${listed(info.options)}.`, hint: 'Name the option the way the drop-down shows it.' });
  if (info.redraws && info.current !== info.value) {
    await backEndAction(this, () => field.selectOption(info.value, { force: true }), `choosing "${option}" in "${label}"`);
    this.__lastField = null;
    return;
  }
  await field.selectOption(info.value, { force: true });
});

/**
 * Tick or untick a check box by its label ("Publish article", "Feature item",
 * "Purge the temp folder").
 *
 * Example #1: When I tick the "Publish article" check box
 * Example #2: When we untick the "Publish article" check box
 * Example #3: And I tick the "Purge the temp folder" check box
 * Example #4: When I untick the "Invisible" check box
 * Example #5: And we tick the "Feature item" check box
 */
When(/^(I |we )*(tick|untick) the "([^"]*)" check box$/, async function (pronounCase, action, label) {
  const field = await findField(this, label);
  this.__lastField = field;
  const type = await field.getAttribute('type');
  if (type !== 'checkbox') throw friendly({ message: `The field "${label}" is not a check box (it is a ${type || 'field'}).`, hint: 'Tick a check box by the label next to it.' });
  if (action === 'tick') await field.check();
  else await field.uncheck();
});

/**
 * Save the record of the edit form on screen with one of its buttons ("Save",
 * "Save and close", "Save and new"), and wait for the back end to draw the
 * page that follows. The step fails when the browser would not send the form
 * (an empty mandatory field) or when the back end refused it with errors.
 *
 * Example #1: When I save the record
 * Example #2: When we save and close the record
 * Example #3: And I save the record
 * Example #4: When I save and close the record
 * Example #5: Then we save the record
 */
When(/^(I |we )*save( and close)* the record$/, { timeout: 60000 }, async function (pronounCase, closeCase) {
  const button = this.page.locator(closeCase ? '#saveNclose' : '#save').first();
  if (!(await button.count())) {
    throw friendly({ message: `The page (${this.page.url()}) has no "${closeCase ? 'Save and close' : 'Save'}" button: it is not an edit form.`, hint: 'Open a record with its "Edit" operation first.' });
  }
  const form = button.locator('xpath=ancestor::form[1]');
  const invalid = await invalidFields(form);
  if (invalid.length) {
    throw friendly({ message: `The browser would not send the form: ${invalid.join('; ')}.`, hint: 'Fill in the mandatory fields first, or assert the refusal with "the form should not be sent because the "..." field is empty".' });
  }
  await backEndAction(this, () => button.click(), closeCase ? 'saving and closing the record' : 'saving the record');
  this.__lastField = null;
  const errors = (await pageMessages(this)).filter((m) => m.kind === 'error');
  if (errors.length) {
    throw friendly({ message: `The back end did not save the record: ${listed(errors.map((m) => m.text))}.`, hint: 'Correct the fields it names, or assert the refusal: "I try to save the record", then "the ... field should show an error containing ...".' });
  }
});

/**
 * Try to save the record of the edit form on screen, for the scenarios that
 * test its refusals: the step sends the form and waits for the back end's
 * answer, but does not expect it to be saved. When the browser itself stops
 * the form (an empty mandatory field), nothing is sent.
 *
 * Example #1: When I try to save the record
 * Example #2: When we try to save the record
 * Example #3: And I try to save the record
 * Example #4: Then I try to save the record
 * Example #5: Given we try to save the record
 */
When(/^(I |we )*try to save the record$/, { timeout: 60000 }, async function (pronounCase) {
  const button = this.page.locator('#save').first();
  if (!(await button.count())) {
    throw friendly({ message: `The page (${this.page.url()}) has no "Save" button: it is not an edit form.`, hint: 'Open a record with its "Edit" operation first.' });
  }
  const form = button.locator('xpath=ancestor::form[1]');
  if ((await invalidFields(form)).length) {
    await button.click();
    return;
  }
  await backEndAction(this, () => button.click(), 'saving the record');
});

/**
 * Send a form of the front end with its submit button, and wait for the page
 * the site answers with. "without the browser's checks" turns the browser's
 * own checks of the fields off first, so the site's own refusals show.
 *
 * Example #1: When I send the form
 * Example #2: When we send the form
 * Example #3: And I send the form without the browser's checks
 * Example #4: When I send the form without the browser's checks
 * Example #5: Then we send the form
 */
When(/^(I |we )*send the form( without the browser's checks)*$/, { timeout: 60000 }, async function (pronounCase, noChecksCase) {
  const form = formOf(this);
  if (!(await form.count())) {
    throw friendly({ message: `No form with a submit button is on ${this.page.url()}.`, hint: 'Fill in a field of the form first; the step sends the form of the last field filled in.' });
  }
  if (noChecksCase) await form.evaluate((f) => { f.noValidate = true; });
  else {
    const invalid = await invalidFields(form);
    if (invalid.length) {
      throw friendly({ message: `The browser would not send the form: ${invalid.join('; ')}.`, hint: 'Fill in the mandatory fields, or send it "without the browser\'s checks" to see the site\'s own refusals.' });
    }
  }
  const submit = form.locator('button[type="submit"], input[type="submit"]').first();
  await Promise.all([
    this.page.waitForNavigation({ timeout: budget(this), waitUntil: 'load' }).catch(() => {}),
    submit.click(),
  ]);
  await this.page.waitForLoadState('load').catch(() => {});
  this.__lastField = null;
});

/**
 * Assert that the browser does not send the form on screen because a
 * mandatory field is empty: the field is marked required and holds nothing,
 * so the browser stops the form and asks for it.
 *
 * Example #1: Then the form should not be sent because the "Title" field is empty
 * Example #2: Then the form should not be sent because the "Name" field is empty
 * Example #3: And the form should not be sent because the "Message" field is empty
 * Example #4: But the form should not be sent because the "E-mail address" field is empty
 * Example #5: Then the form should not be sent because the "Date" field is empty
 */
Then(/^the form should not be sent because the "([^"]*)" field is empty$/, async function (label) {
  const field = await findField(this, label);
  const state = await field.evaluate((el) => ({ required: el.required, missing: el.validity ? el.validity.valueMissing : false, value: el.value, message: el.validationMessage }));
  if (!state.required || !state.missing) {
    throw friendly({
      message: `Expected the browser to stop the form because "${label}" is empty, but the field is ${state.required ? '' : 'not mandatory and '}${state.missing ? 'empty' : `filled in ("${clean(state.value)}")`}.`,
      hint: 'A mandatory field carries the star after its label; the browser refuses to send a form while one is empty.',
    });
  }
});

/**
 * Assert the error message a field shows under its label after the site
 * refused the form (a date in the wrong format, an address that is not one,
 * an empty mandatory field sent without the browser's checks).
 *
 * Example #1: Then the "Date" field should show an error containing "YYYY-MM-DD"
 * Example #2: Then the "E-mail address" field should show an error containing "valid e-mail address"
 * Example #3: And the "Name" field should show an error containing "must not be empty"
 * Example #4: But the "Message" field should show an error containing "must not be empty"
 * Example #5: Then the "Title" field should show an error containing "must not be empty"
 */
Then(/^the "([^"]*)" field should show an error containing "([^"]*)"$/, async function (label, text) {
  await eventually(this, async () => fieldError(await findField(this, label)), (seen) => seen.includes(text), (seen) => ({
    message: `Expected the field "${label}" to show an error containing "${text}", but it shows ${seen ? `"${seen}"` : 'no error'}.`,
    hint: 'The site writes a field\'s error under its label after it refused the form; the browser\'s own check of an empty field shows none in the page.',
  }));
});

/**
 * Assert that a field shows no error message.
 *
 * Example #1: Then the "Title" field should show no error
 * Example #2: And the "Name" field should show no error
 * Example #3: Then the "Date" field should show no error
 * Example #4: But the "E-mail address" field should show no error
 * Example #5: Then the "Message" field should show no error
 */
Then(/^the "([^"]*)" field should show no error$/, async function (label) {
  const seen = await fieldError(await findField(this, label));
  if (seen) throw friendly({ message: `Expected the field "${label}" to show no error, but it shows "${seen}".`, hint: 'Correct the value of the field.' });
});

/**
 * Assert the value a field holds (a text field, a text area, the option of a
 * drop-down shown by its name, a rich text editor's text).
 *
 * Example #1: Then the "Title" field should hold "Webship test article"
 * Example #2: Then the "Article alias" field should hold "webship-test-article"
 * Example #3: And the "Author" field should hold "Administrator"
 * Example #4: But the "Name" field should hold "A visitor"
 * Example #5: Then the "Text" field should hold "A paragraph written by the suite."
 */
Then(/^the "([^"]*)" field should hold "([^"]*)"$/, async function (label, value) {
  const read = async () => {
    const field = await findField(this, label);
    const editor = await richTextFrame(this, field);
    if (editor) return clean(await editor.locator('body').innerText().catch(() => ''));
    return field.evaluate((el) => (el.tagName === 'SELECT' ? (el.selectedOptions[0] ? el.selectedOptions[0].text : '') : el.value).replace(/\s+/g, ' ').trim());
  };
  await eventually(this, read, (seen) => seen === value, (seen) => ({
    message: `Expected the field "${label}" to contain "${value}", but it contains "${seen}".`,
    hint: 'A drop-down is read by the name of the chosen option; a rich text editor by its text.',
  }));
});

/**
 * Assert the sections (fieldsets) the edit form on screen shows, in order:
 * each section of a record's form has a heading ("Title and author",
 * "Publish settings").
 *
 * Example #1: Then the edit form should have the sections:
 * Example #2: And the edit form should have the sections:
 * Example #3: Then the edit form should have the sections:
 * Example #4: But the edit form should have the sections:
 * Example #5: Then the edit form should have the sections:
 */
Then(/^the edit form should have the sections:$/, async function (table) {
  const wanted = table.raw().map((row) => clean(row[0])).filter(Boolean);
  // The sections of the form's palette (fieldset#pal_<name>), not the legends of a group of check boxes inside one.
  const read = () => this.page.locator('#main form fieldset[id^="pal_"] > legend').evaluateAll((ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean));
  await eventually(this, read, (seen) => JSON.stringify(seen) === JSON.stringify(wanted), (seen) => ({
    message: `Expected the edit form to have the sections ${listed(wanted)}, in that order, but it has ${listed(seen)}.`,
    hint: 'The sections of an edit form follow the kind of the record (the type of a content element changes them).',
  }));
});
