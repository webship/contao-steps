'use strict';

// The front end as a visitor finds it: the main navigation and the
// breadcrumb, the news list and the event list with their pagination and
// their readers, and the heading of a page. The modules of the front end
// write the same markup on every site, whatever its layout.

const { When, Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  clean,
  listed,
  escapeRegExp,
  eventually,
} = require('./contao-helpers');

// The lists of the front end: their module and the element of one item in it.
const LISTS = {
  'news list': { module: '.mod_newslist', item: '.mod_newslist [class*="layout_"]', title: 'h2, h3, h4' },
  'event list': { module: '.mod_eventlist', item: '.mod_eventlist .event', title: 'h2, h3, h4' },
};
const READERS = {
  'news item': '.mod_newsreader',
  event: '.mod_eventreader',
};

/** The items of a list of the front end, by their titles. */
async function itemTitles(world, kind) {
  const list = LISTS[kind];
  return world.page.locator(list.item).evaluateAll((items, sel) => items.map((i) => {
    const t = i.querySelector(sel);
    return (t ? t.textContent : '').replace(/\s+/g, ' ').trim();
  }), list.title).catch(() => []);
}

/** The entries of the main navigation (the first navigation menu of the page), with the current one marked. */
async function navigationEntries(world) {
  return world.page.locator('nav.mod_navigation').first().evaluate((nav) => [...nav.querySelectorAll(':scope ul.level_1 > li')].map((li) => {
    const own = li.querySelector(':scope > a, :scope > strong, :scope > span');
    return { text: (own ? own.textContent : '').replace(/\s+/g, ' ').trim(), current: Boolean(li.querySelector(':scope > strong.active, :scope > [aria-current="page"]')) };
  })).catch(() => []);
}

/** The entries of the breadcrumb, from the top. */
async function breadcrumb(world) {
  return world.page.locator('nav.mod_breadcrumb li, .mod_breadcrumb li').evaluateAll((items) => items.map((i) => i.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean)).catch(() => []);
}

/**
 * Assert the entries of the main navigation of the page, in their order (the
 * first level only).
 *
 * Example #1: Then the main navigation should list:
 * Example #2: And the main navigation should list:
 * Example #3: Then the main navigation should list:
 * Example #4: But the main navigation should list:
 * Example #5: Then the main navigation should list:
 */
Then(/^the main navigation should list:$/, async function (table) {
  const wanted = table.raw().map((row) => clean(row[0])).filter(Boolean);
  await eventually(this, () => navigationEntries(this), (seen) => JSON.stringify(seen.map((e) => e.text)) === JSON.stringify(wanted), (seen) => ({
    message: `Expected the main navigation to list ${listed(wanted)}, in that order, but it lists ${listed(seen.map((e) => e.text))}.`,
    hint: 'The navigation lists the published pages that are not hidden from it, for the visitor or member on screen.',
  }));
});

/**
 * Assert that the main navigation does, or does not, have an entry.
 *
 * Example #1: Then the main navigation should have "News"
 * Example #2: Then the main navigation should not have "Members area"
 * Example #3: And the main navigation should have "Events"
 * Example #4: But the main navigation should not have "Thank you"
 * Example #5: Then the main navigation should have "Contact"
 */
Then(/^the main navigation should( not)* have "([^"]*)"$/, async function (notCase, entry) {
  const read = () => navigationEntries(this);
  const check = (seen) => Boolean(notCase) !== seen.some((e) => e.text === entry);
  await eventually(this, read, check, (seen) => ({
    message: `Expected the main navigation ${notCase ? 'not ' : ''}to have "${entry}". It lists ${listed(seen.map((e) => e.text))}.`,
    hint: 'A page that is hidden from the navigation, unpublished or protected from the visitor is not listed.',
  }));
});

/**
 * Assert the entry of the main navigation that marks the page on screen.
 *
 * Example #1: Then "News" should be the current page of the main navigation
 * Example #2: Then "Home" should be the current page of the main navigation
 * Example #3: And "Events" should be the current page of the main navigation
 * Example #4: But "Contact" should be the current page of the main navigation
 * Example #5: Then "Member login" should be the current page of the main navigation
 */
Then(/^"([^"]*)" should be the current page of the main navigation$/, async function (entry) {
  await eventually(this, () => navigationEntries(this), (seen) => seen.some((e) => e.current && e.text === entry), (seen) => {
    const current = seen.filter((e) => e.current).map((e) => e.text);
    return {
      message: `Expected "${entry}" to be the current page of the main navigation, but ${current.length ? listed(current) + ' is' : 'no entry is'} (it lists ${listed(seen.map((e) => e.text))}).`,
      hint: 'The navigation marks the page on screen; a page below an entry marks its parent as a trail, not as the current page.',
    };
  });
});

/**
 * Follow an entry of the main navigation, as a visitor clicks it.
 *
 * Example #1: When I follow "News" in the main navigation
 * Example #2: When we follow "Events" in the main navigation
 * Example #3: And I follow "Contact" in the main navigation
 * Example #4: When I follow "About" in the main navigation
 * Example #5: Then we follow "Member login" in the main navigation
 */
When(/^(I |we )*follow "([^"]*)" in the main navigation$/, async function (pronounCase, entry) {
  const link = this.page.locator('nav.mod_navigation').first().locator('a').filter({ hasText: new RegExp('^\\s*' + escapeRegExp(entry) + '\\s*$') }).first();
  if (!(await link.count())) {
    throw friendly({ message: `The main navigation has no link "${entry}". It lists ${listed((await navigationEntries(this)).map((e) => e.text))}.`, hint: 'The page on screen is not a link in the navigation.' });
  }
  await Promise.all([this.page.waitForNavigation({ timeout: budget(this), waitUntil: 'load' }).catch(() => {}), link.click()]);
});

/**
 * Assert the breadcrumb of the page, from the top: its entries joined with
 * " › ", the whole of it or its start (the last entry of a reader page is the
 * reader page in one release line and the item itself in another).
 *
 * Example #1: Then the breadcrumb should be "Webship Test Site › News"
 * Example #2: Then the breadcrumb should start with "Webship Test Site › News"
 * Example #3: And the breadcrumb should be "Webship Test Site › Home"
 * Example #4: But the breadcrumb should be "Webship Test Site › About › Team"
 * Example #5: Then the breadcrumb should start with "Webship Test Site › Events"
 */
Then(/^the breadcrumb should (be|start with) "([^"]*)"$/, async function (how, trail) {
  const wanted = trail.split('›').map(clean);
  const check = (seen) => (how === 'be' ? JSON.stringify(seen) === JSON.stringify(wanted) : wanted.every((entry, i) => seen[i] === entry) && seen.length > wanted.length);
  await eventually(this, () => breadcrumb(this), check, (seen) => ({
    message: `Expected the breadcrumb ${how === 'be' ? '' : 'to start with '}"${wanted.join(' › ')}", but it is "${seen.join(' › ') || '(no breadcrumb)'}".`,
    hint: 'The breadcrumb starts with the website (the root of the page tree) and ends with the page on screen.',
  }));
});

/**
 * Assert how many items the news list or the event list of the page shows
 * (on the page of the list on screen).
 *
 * Example #1: Then the news list should show 5 items
 * Example #2: Then the event list should show 4 items
 * Example #3: And the news list should show 2 items
 * Example #4: But the news list should show 5 items
 * Example #5: Then the event list should show 1 item
 */
Then(/^the (news list|event list) should show (\d+) items?$/, async function (kind, count) {
  const wanted = Number(count);
  await eventually(this, () => itemTitles(this, kind), (seen) => seen.length === wanted, (seen) => ({
    message: `Expected the ${kind} to show ${wanted} item(s), but it shows ${seen.length}: ${listed(seen)}.`,
    hint: `The ${kind} shows the published items of its archives, so many a page as the module says.`,
  }));
});

/**
 * Assert the first items of the news list or the event list, from the top,
 * in their order.
 *
 * Example #1: Then the news list should start with:
 * Example #2: Then the event list should start with:
 * Example #3: And the news list should start with:
 * Example #4: But the event list should start with:
 * Example #5: Then the news list should start with:
 */
Then(/^the (news list|event list) should start with:$/, async function (kind, table) {
  const wanted = table.raw().map((row) => clean(row[0])).filter(Boolean);
  await eventually(this, () => itemTitles(this, kind), (seen) => wanted.every((t, i) => seen[i] === t), (seen) => ({
    message: `Expected the ${kind} to start with ${listed(wanted)}, but it starts with ${listed(seen.slice(0, wanted.length + 2))}.`,
    hint: 'The news list shows the newest first; the event list the next event first.',
  }));
});

/**
 * Assert that the news list or the event list shows, or does not show, an
 * item by its title.
 *
 * Example #1: Then the news list should show "Sample news 12"
 * Example #2: Then the news list should not show "Sample news 01"
 * Example #3: And the event list should show "Sample event 01"
 * Example #4: But the event list should not show "Sample event 05"
 * Example #5: Then the news list should show "Sample news 07"
 */
Then(/^the (news list|event list) should( not)* show "([^"]*)"$/, async function (kind, notCase, title) {
  await eventually(this, () => itemTitles(this, kind), (seen) => Boolean(notCase) !== seen.includes(title), (seen) => ({
    message: `Expected the ${kind} ${notCase ? 'not ' : ''}to show "${title}". It shows ${listed(seen)}.`,
    hint: 'A list shows one page of its items at a time: move through its pages with the pagination.',
  }));
});

/**
 * Open an item of the news list or the event list by its title, the way a
 * visitor clicks its heading, and wait for its reader page.
 *
 * Example #1: When I open "Sample news 12" in the news list
 * Example #2: When we open "Sample event 01" in the event list
 * Example #3: And I open "Sample news 07" in the news list
 * Example #4: When I open "Sample event 02" in the event list
 * Example #5: Then we open "Sample news 11" in the news list
 */
When(/^(I |we )*open "([^"]*)" in the (news list|event list)$/, async function (pronounCase, title, kind) {
  const list = LISTS[kind];
  const link = this.page.locator(list.item).locator(list.title.split(', ').map((h) => `${h} a`).join(', ')).filter({ hasText: new RegExp('^\\s*' + escapeRegExp(title) + '\\s*$') }).first();
  if (!(await link.count())) {
    throw friendly({ message: `The ${kind} has no item "${title}". It shows ${listed(await itemTitles(this, kind))}.`, hint: 'A list shows one page of its items at a time.' });
  }
  await Promise.all([this.page.waitForNavigation({ timeout: budget(this), waitUntil: 'load' }).catch(() => {}), link.click()]);
});

/**
 * Assert the reader of a news item or an event: the page that shows one item
 * in full, with its title as the heading.
 *
 * Example #1: Then I should see the news item "Sample news 12"
 * Example #2: Then we should see the event "Sample event 01"
 * Example #3: And I should see the news item "Sample news 07"
 * Example #4: But we should see the event "Sample event 02"
 * Example #5: Then I should see the news item "Sample news 11"
 */
Then(/^(I |we )*should see the (news item|event) "([^"]*)"$/, async function (pronounCase, kind, title) {
  const reader = this.page.locator(READERS[kind]).first();
  const read = async () => clean(await reader.locator('h1, h2').first().textContent({ timeout: 500 }).catch(() => ''));
  await eventually(this, read, (seen) => seen === title, (seen) => ({
    message: `Expected the ${kind} "${title}" in full, but ${seen ? `the page shows "${seen}"` : `the page (${this.page.url()}) shows no ${kind} reader`}.`,
    hint: `A ${kind} opens on the reader page of its archive; an item that is not published answers "Page not found".`,
  }));
});

/**
 * Assert the summary of the pagination of the list on screen ("Page 1 of 3").
 *
 * Example #1: Then the pagination should say "Page 1 of 3"
 * Example #2: Then the pagination should say "Page 2 of 3"
 * Example #3: And the pagination should say "Page 3 of 3"
 * Example #4: But the pagination should say "Page 1 of 3"
 * Example #5: Then the pagination should say "Page 2 of 3"
 */
Then(/^the pagination should say "([^"]*)"$/, async function (text) {
  const read = async () => clean(await this.page.locator('nav.pagination p, .pagination p').first().textContent({ timeout: 500 }).catch(() => ''));
  await eventually(this, read, (seen) => seen === text, (seen) => ({
    message: `Expected the pagination to say "${text}", but it says ${seen ? `"${seen}"` : 'nothing (the page has no pagination)'}.`,
    hint: 'A list with more items than fit one page shows its pagination under it.',
  }));
});

/**
 * Move through the pages of the list on screen with its pagination: a page
 * number, or "Next", "Previous", "First" and "Last".
 *
 * Example #1: When I go to page "2" of the list
 * Example #2: When we go to page "Next" of the list
 * Example #3: And I go to page "Last" of the list
 * Example #4: When I go to page "Previous" of the list
 * Example #5: Then we go to page "First" of the list
 */
When(/^(I |we )*go to page "([^"]*)" of the list$/, async function (pronounCase, which) {
  const pagination = this.page.locator('nav.pagination, .pagination').first();
  const link = /^\d+$/.test(which)
    ? pagination.locator(`a[aria-label="Go to page ${which}"], a`).filter({ hasText: new RegExp(`^\\s*${which}\\s*$`) }).first()
    : pagination.locator(`a.${which.toLowerCase()}, li.${which.toLowerCase()} a`).first();
  if (!(await link.count())) {
    const offered = await pagination.locator('a').allTextContents().catch(() => []);
    throw friendly({ message: `The pagination offers no link to page "${which}". It offers ${listed(offered)}.`, hint: 'The page on screen is not a link; the first page offers no "Previous", the last no "Next".' });
  }
  await Promise.all([this.page.waitForNavigation({ timeout: budget(this), waitUntil: 'load' }).catch(() => {}), link.click()]);
});

/**
 * Assert the main heading of the page (its first level-one heading).
 *
 * Example #1: Then the page heading should be "Page not found"
 * Example #2: Then the page heading should be "Members area"
 * Example #3: And the page heading should be "Thank you"
 * Example #4: But the page heading should be "Log in first"
 * Example #5: Then the page heading should be "Welcome to the Webship test site"
 */
Then(/^the page heading should be "([^"]*)"$/, async function (heading) {
  const read = async () => clean(await this.page.locator('h1').first().textContent({ timeout: 500 }).catch(() => ''));
  await eventually(this, read, (seen) => seen === heading, (seen) => ({
    message: `Expected the page heading "${heading}", but it is ${seen ? `"${seen}"` : `missing (${this.page.url()})`}.`,
    hint: 'The heading is the first headline of the page\'s articles (or the title of a news item or an event on a reader page).',
  }));
});
