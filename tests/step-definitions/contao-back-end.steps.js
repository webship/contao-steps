'use strict';

// The back end as a person finds it: the menu of modules on the left, the
// title of each page, the dashboard, and the refusal of a module or a record
// an account has no right to.

const { When, Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  clean,
  listed,
  siteUrl,
  backEndPath,
  inBackEnd,
  onBackEndLogin,
  open,
  backEndAction,
  eventually,
  MODULES,
  menuEntries,
  backEndTitle,
  documentStatus,
} = require('./contao-helpers');

const MENU_HINT = 'The menu of the back end lists the modules the account may use, by the names it shows them with ("Articles", "News", "Events", "Files", "Users"). Log in to the back end first.';

/** The menu entry of a module, or a friendly error listing the entries. */
async function menuLink(world, name) {
  if (!inBackEnd(world) || onBackEndLogin(world)) await open(world, siteUrl(world, backEndPath(world)));
  if (onBackEndLogin(world)) {
    throw friendly({ message: `The back end shows its login form, not its menu (${world.page.url()}).`, hint: 'Log in first (I am a logged in user with the "..." user).' });
  }
  const link = world.page.locator('#tl_navigation li > a, #left nav li > a').filter({ hasText: new RegExp('^\\s*' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$') }).first();
  if (!(await link.count())) {
    throw friendly({ message: `The back-end menu has no "${name}" module. Its modules are: ${listed(await menuEntries(world))}.`, hint: MENU_HINT });
  }
  return link;
}

/**
 * Open a module of the back end from its menu, by the name the menu shows.
 *
 * Example #1: When I go to the "Articles" module of the back end
 * Example #2: When we go to the "News" module of the back end
 * Example #3: And I go to the "Files" module of the back end
 * Example #4: Given I go to the "Pages" module of the back end
 * Example #5: When I go to the "Maintenance" module of the back end
 */
When(/^(I |we )*go to the "([^"]*)" module of the back end$/, async function (pronounCase, name) {
  const link = await menuLink(this, name);
  await backEndAction(this, () => link.click(), `opening the "${name}" module`);
});

/**
 * Assert that the back-end menu offers, or does not offer, a module.
 *
 * Example #1: Then the back-end menu should offer the "News" module
 * Example #2: Then the back-end menu should not offer the "Users" module
 * Example #3: And the back-end menu should offer the "Articles" module
 * Example #4: But the back-end menu should not offer the "Pages" module
 * Example #5: Then the back-end menu should not offer the "Maintenance" module
 */
Then(/^the back-end menu should( not)* offer the "([^"]*)" module$/, async function (notCase, name) {
  if (!inBackEnd(this) || onBackEndLogin(this)) await open(this, siteUrl(this, backEndPath(this)));
  const entries = await menuEntries(this);
  const has = entries.includes(name);
  if (Boolean(notCase) === has) {
    throw friendly({
      message: notCase ? `Expected the back-end menu not to offer "${name}", but it does. Its modules are: ${listed(entries)}.` : `Expected the back-end menu to offer "${name}", but it does not. Its modules are: ${listed(entries)}.`,
      hint: 'The menu lists what the account (or its groups) may use: the back-end modules of the user group.',
    });
  }
});

/**
 * Assert the whole list of modules the back-end menu offers, in its order.
 *
 * Example #1: Then the back-end menu should offer exactly these modules:
 * Example #2: And the back-end menu should offer exactly these modules:
 * Example #3: Then the back-end menu should offer exactly these modules:
 * Example #4: But the back-end menu should offer exactly these modules:
 * Example #5: Then the back-end menu should offer exactly these modules:
 */
Then(/^the back-end menu should offer exactly these modules:$/, async function (table) {
  if (!inBackEnd(this) || onBackEndLogin(this)) await open(this, siteUrl(this, backEndPath(this)));
  const wanted = table.raw().map((row) => clean(row[0])).filter(Boolean);
  const entries = await menuEntries(this);
  if (JSON.stringify(entries) !== JSON.stringify(wanted)) {
    throw friendly({
      message: `Expected the back-end menu to offer ${listed(wanted)}, in that order, but it offers ${listed(entries)}.`,
      hint: 'The menu lists what the account (or its groups) may use, in the order of the back end.',
    });
  }
});

/**
 * Assert the title of the back-end page on screen, the way the browser tab
 * shows it without the site's host: the module, then the record and its
 * parents ("News › News", "Articles › About").
 *
 * Example #1: Then the back-end page should be "Articles"
 * Example #2: Then the back-end page should be "News › News"
 * Example #3: And the back-end page should be "Dashboard"
 * Example #4: Then the back-end page should be "Forms › Contact"
 * Example #5: But the back-end page should be "Events › Events"
 */
Then(/^the back-end page should be "([^"]*)"$/, async function (title) {
  await eventually(this, () => backEndTitle(this), (seen) => seen === title, (seen) => ({
    message: `Expected the back-end page "${title}", but the page is "${seen}" (${this.page.url()}).`,
    hint: 'The title is the module and the path to the record, as the browser tab shows it (without " | " and the host).',
  }));
});

/**
 * Assert the back-end dashboard: its "Dashboard" heading after a login, and
 * the account shown in the user menu.
 *
 * Example #1: Then I should see the back-end dashboard
 * Example #2: And we should see the back-end dashboard
 * Example #3: Then I should see the back-end dashboard
 * Example #4: But we should see the back-end dashboard
 * Example #5: And I should see the back-end dashboard
 */
Then(/^(I |we )*should see the back-end dashboard$/, async function (pronounCase) {
  const heading = this.page.locator('#main h1').filter({ hasText: /^\s*Dashboard\s*$/ }).first();
  try {
    await heading.waitFor({ state: 'visible', timeout: budget(this) });
  } catch {
    throw friendly({
      message: `Expected the back-end dashboard, but the page is ${this.page.url()} ("${clean(await this.page.title())}").`,
      hint: 'The back end opens on its dashboard after a login; a refused login stays on the login form with its error.',
    });
  }
});

/**
 * Assert that the back end refuses the account a module: the step opens the
 * module's own address (an account without the right has no menu entry for
 * it) and expects the refusal page (HTTP 403, "Forbidden") that names the
 * module.
 *
 * Example #1: Then the back end should refuse me the "Pages" module
 * Example #2: Then the back end should refuse us the "Users" module
 * Example #3: And the back end should refuse me the "Forms" module
 * Example #4: But the back end should refuse me the "Themes" module
 * Example #5: Then the back end should refuse us the "Maintenance" module
 */
Then(/^the back end should refuse (me|us) the "([^"]*)" module$/, async function (whoCase, name) {
  const key = MODULES[name];
  if (!key) {
    throw friendly({ message: `"${name}" is not a module this step knows. It knows: ${listed(Object.keys(MODULES))}.`, hint: 'Name the module the way the menu of an administrator shows it.' });
  }
  await open(this, siteUrl(this, `${backEndPath(this)}?do=${key}`));
  const status = await documentStatus(this);
  const text = clean(await this.page.locator('body').innerText().catch(() => ''));
  if (status !== 403 || !text.includes(`"${key}" is not allowed`)) {
    throw friendly({
      message: `Expected the back end to refuse the "${name}" module (HTTP 403, Back end module "${key}" is not allowed), but it answered HTTP ${status}: "${text.slice(0, 160)}".`,
      hint: 'The user group of the account lists the back-end modules it may use; an administrator may use them all.',
    });
  }
});

/**
 * Assert that the back end refused what the browser asked for, with its
 * refusal page (HTTP 403, "Forbidden") and the reason it gives.
 *
 * Example #1: Then the back end should refuse it with "Not enough permissions"
 * Example #2: Then the back end should refuse it with "is not allowed for user"
 * Example #3: And the back end should refuse it with "Not enough permissions to update"
 * Example #4: But the back end should refuse it with "Forbidden"
 * Example #5: Then the back end should refuse it with "Not enough permissions"
 */
Then(/^the back end should refuse it with "([^"]*)"$/, async function (reason) {
  const status = await documentStatus(this);
  const text = clean(await this.page.locator('body').innerText().catch(() => ''));
  if (status !== 403 || !text.includes(reason)) {
    throw friendly({
      message: `Expected the back end to refuse with "${reason}" (HTTP 403), but it answered HTTP ${status}: "${text.slice(0, 160)}".`,
      hint: 'The refusal page of the back end says "Forbidden" and why ("Not enough permissions to update ...").',
    });
  }
});

/**
 * Open a page of the back end by its address, for a record or a view that a
 * scenario names directly (a refusal, a record of the test site).
 *
 * Example #1: When I open the back-end address "?do=article&act=edit&id=6"
 * Example #2: When we open the back-end address "?do=news&table=tl_news&id=1"
 * Example #3: And I open the back-end address "?do=files"
 * Example #4: Given I open the back-end address "?do=page"
 * Example #5: When I open the back-end address "?do=user"
 */
When(/^(I |we )*open the back-end address "([^"]*)"$/, async function (pronounCase, address) {
  await open(this, siteUrl(this, backEndPath(this) + (address.startsWith('?') || address.startsWith('/') ? '' : '/') + address));
});
