'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions and no hooks. It holds the
// plumbing the steps use and that a project can require for its own steps:
// the wait budget, the wait on the back end's own page changes, the users
// registry and the session cache of the two areas (the back end and the
// members of the front end), the records of a back-end list or tree and their
// operations, the fields of a form found by their label, and the messages of
// a page.
//
// The back end changes pages without reloading them: a link, a form or a
// filter is fetched in the background and the new page is drawn in place.
// When it has drawn one, it says so with an event on the document (a page
// load, the load of a frame of the page, or a form drawn again with its
// errors). A step registers for those events before it acts and waits for
// one of them; a page the browser loads in full (a login, a redirect out of
// the back end) counts as well. No step waits on the clock.
//
// Every lookup starts with what a person reads (a label, a menu entry, the
// text of a record) and falls back to the stable hooks of the pages (the id
// of a field, the record id a row carries). Everything builds on webship-js's
// own helpers (`gotoUrl`, `friendly`) so the steps fail the way the core
// webship-js steps do.

const { gotoUrl, friendly } = require('webship-js/tests/step-definitions/webship');

/**
 * The per-assertion wait budget: `minWaitTime.page` from cucumber.js, at least
 * 10 seconds. Kept below webship-js's 45 second step timeout.
 */
function budget(world) {
  return Math.max((world && world.minWaitTime && world.minWaitTime.page) || 0, 10000);
}

/** Escape a literal string for use in a RegExp. */
function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** White space collapsed and trimmed. */
function clean(text) {
  return String(text === null || text === undefined ? '' : text).replace(/\s+/g, ' ').trim();
}

/** A list for an error message: `"a", "b", "c"` or `(none)`. */
function listed(values) {
  const items = [...new Set((values || []).map(clean).filter(Boolean))];
  return items.length ? items.map((item) => `"${item}"`).join(', ') : '(none)';
}

/** The site root without a trailing slash. */
function siteRoot(world) {
  return String(world.launchUrl || (world.parameters && world.parameters.launchUrl) || '').replace(/\/+$/, '');
}

/** Join the site root and a path with exactly one slash. Absolute URLs pass through. */
function siteUrl(world, url) {
  if (!url) return siteRoot(world) + '/';
  if (/^https?:\/\//i.test(url)) return url;
  return siteRoot(world) + '/' + String(url).replace(/^\/+/, '');
}

/** A path of the site read from cucumber.js (`worldParameters.<key>`), or its default. */
function sitePath(world, key, fallback) {
  const value = world.parameters && world.parameters[key];
  return '/' + String(value || fallback).replace(/^\/+/, '');
}

/** The back end (`backEndPath`, /contao). */
function backEndPath(world) {
  return sitePath(world, 'backEndPath', '/contao');
}

/** The page of the front end with the member login (`memberLoginPath`, /member-login). */
function memberLoginPath(world) {
  return sitePath(world, 'memberLoginPath', '/member-login');
}

/** The path of the page the browser shows, without the query and the fragment. */
function currentPath(world) {
  try {
    return new URL(world.page.url()).pathname.replace(/\/+$/, '') || '/';
  } catch {
    return '';
  }
}

/** Whether the page on screen belongs to the back end. */
function inBackEnd(world) {
  const base = backEndPath(world).replace(/\/+$/, '');
  const path = currentPath(world);
  return path === base || path.startsWith(base + '/');
}

/** Whether the page on screen is the login page of the back end. */
function onBackEndLogin(world) {
  return currentPath(world) === backEndPath(world).replace(/\/+$/, '') + '/login';
}

/**
 * Open a URL and wait for the page to load. A network interface that comes or
 * goes on the machine (a container starting next door) aborts the navigation
 * once with ERR_NETWORK_CHANGED: the step goes again.
 */
async function open(world, url) {
  try {
    await gotoUrl(world.page, url);
  } catch (err) {
    if (!/ERR_NETWORK_CHANGED|chrome-error:\/\/chromewebdata/.test(String(err && err.message))) throw err;
    await world.page.waitForTimeout(500);
    await gotoUrl(world.page, url);
  }
  await world.page.waitForSelector('body', { state: 'attached', timeout: budget(world) });
  await world.page.waitForLoadState('load', { timeout: budget(world) }).catch(() => {});
}

// ---------------------------------------------------------------------------
// Waiting on the back end
// ---------------------------------------------------------------------------

let MARKERS = 0;

/**
 * Run an action of the back end (a click on a link or a button, a form sent,
 * a choice that redraws the form) and wait until the back end has drawn the
 * page it leads to: the page-load event of the back end, the load of a frame
 * of the page (the search and the filters of a list), a form drawn again with
 * its errors after the server refused it, or a page the browser loads in full.
 * Fails with a readable message when none of them comes within the budget.
 *
 * @param {object} world
 * @param {Function} action - async () => void
 * @param {string} what - the action, for the error message
 */
async function backEndAction(world, action, what) {
  const page = world.page;
  MARKERS += 1;
  const marker = `__webshipBackEnd${process.pid}_${MARKERS}`;
  await page.evaluate((name) => {
    window[name] = false;
    let refused = false;
    const done = () => { window[name] = true; };
    document.addEventListener('turbo:load', done, { once: true });
    document.addEventListener('turbo:frame-load', done, { once: true });
    document.addEventListener('turbo:submit-end', (event) => { refused = !(event.detail && event.detail.success); }, { once: true });
    document.addEventListener('turbo:render', () => { if (refused) done(); });
  }, marker).catch(() => {});
  await action();
  try {
    await page.waitForFunction(
      (name) => window[name] === true || (window[name] === undefined && document.readyState !== 'loading'),
      marker,
      { timeout: budget(world), polling: 50 },
    );
  } catch (err) {
    throw friendly({
      message: `After ${what}, the back end drew no new page within ${budget(world)} ms (the page is ${page.url()}).`,
      cause: err,
      hint: 'A form the browser itself stops (an empty mandatory field) sends nothing: fill in the mandatory fields, or assert the refusal with "the form should not be sent because the ... field is empty".',
    });
  }
  await page.waitForLoadState('load', { timeout: budget(world) }).catch(() => {});
}

/**
 * Poll a reading until it satisfies a check, or fail with the last reading.
 *
 * @param {object} world
 * @param {Function} read - async () => value
 * @param {Function} check - (value) => boolean
 * @param {Function} explain - (value) => {message, hint}
 */
async function eventually(world, read, check, explain, timeout) {
  const deadline = Date.now() + (timeout || budget(world));
  let value;
  for (;;) {
    value = await read();
    if (check(value)) return value;
    if (Date.now() > deadline) throw friendly(explain(value));
    await world.page.waitForTimeout(150);
  }
}

// ---------------------------------------------------------------------------
// The back end: menu, records and operations
// ---------------------------------------------------------------------------

// The modules of the back-end menu by the name it shows, and the address key of each: a person names a module the way
// the menu writes it; an account without access has no menu entry, so the refusal steps open the address itself.
const MODULES = {
  Pages: 'page',
  Articles: 'article',
  Files: 'files',
  Forms: 'form',
  FAQ: 'faq',
  News: 'news',
  Events: 'calendar',
  Newsletters: 'newsletter',
  Comments: 'comments',
  Themes: 'themes',
  Templates: 'tpl_editor',
  Members: 'member',
  'Member groups': 'mgroup',
  Users: 'user',
  'User groups': 'group',
  Settings: 'settings',
  Maintenance: 'maintenance',
  'System log': 'log',
  'Preview links': 'preview_link',
  'Double opt-in': 'opt_in',
  Restore: 'undo',
};

/** The entries of the back-end menu, by the names it shows. */
async function menuEntries(world) {
  return world.page.locator('#tl_navigation li > a, #left nav li > a').evaluateAll((links) => links
    .filter((a) => !/[?&]mtg=/.test(a.getAttribute('href') || ''))
    .map((a) => a.textContent.replace(/\s+/g, ' ').trim())).catch(() => []);
}

/** The title of the back-end page: the document title without the site's host ("News › News"). */
async function backEndTitle(world) {
  return clean(String(await world.page.title()).replace(/\s*\|[^|]*$/, ''));
}

/** All rows of the list or tree on screen, as locators of the elements that carry a record id. */
function recordRows(world) {
  return world.page.locator('#tl_listing [data-contao--operations-menu-record-id-value], .tl_listing_container [data-contao--operations-menu-record-id-value]');
}

/**
 * The records of the list or tree on screen: their id, their table and their
 * label (the lines of text the row shows; in a tree, only the row's own text,
 * not its children's).
 */
async function records(world) {
  return world.page.evaluate(() => {
    const out = [];
    const seen = new Set();
    const rows = document.querySelectorAll('#tl_listing [data-contao--operations-menu-record-id-value], .tl_listing_container [data-contao--operations-menu-record-id-value]');
    rows.forEach((row, index) => {
      if (seen.has(row)) return;
      seen.add(row);
      const own = row.querySelector(':scope > .tl_left, :scope > div > .tl_left, :scope .tl_left') || row;
      const clone = own.cloneNode(true);
      clone.querySelectorAll('.tl_right, .operations, .invisible, script').forEach((n) => n.remove());
      const text = (clone.innerText || clone.textContent || '');
      const lines = text.split(/[\n\t]+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
      const style = getComputedStyle(row);
      const visible = style.display !== 'none' && style.visibility !== 'hidden' && row.getClientRects().length > 0;
      out.push({
        index,
        id: row.getAttribute('data-contao--operations-menu-record-id-value'),
        table: row.getAttribute('data-contao--operations-menu-record-table-value') || '',
        lines,
        label: lines.join(' '),
        visible,
      });
    });
    return out;
  }).catch(() => []);
}

/** Whether a record shows a name: one of its lines is the name, or starts with it before a " [" or " (" detail. */
function recordHas(record, name) {
  const wanted = clean(name);
  return record.lines.some((line) => line === wanted || line.startsWith(wanted + ' [') || line.startsWith(wanted + ' ('));
}

/**
 * The row of the record a person names, waiting for it to appear. Fails with
 * the records the list shows instead.
 */
async function findRecord(world, name, { timeout } = {}) {
  const found = await eventually(
    world,
    async () => records(world),
    (list) => list.some((r) => r.visible && recordHas(r, name)),
    (list) => ({
      message: `No record "${name}" is in the list on screen (${world.page.url()}). The records are: ${listed(list.filter((r) => r.visible).map((r) => r.label))}.`,
      hint: 'Name a record by its title as the list shows it. A tree shows only the open branches: expand them first ("I expand all the records"); a search of the list stays until it is reset.',
    }),
    timeout,
  );
  const record = found.find((r) => r.visible && recordHas(r, name));
  return { record, row: recordRows(world).nth(record.index) };
}

/** The buttons and links of the operations menu of a row, by the names it shows, opening the menu first. */
async function openOperations(world, row) {
  const controller = row.locator('[data-contao--operations-menu-target="controller"]').filter({ visible: true }).first();
  if (!(await controller.count())) return null;
  await controller.click();
  const menu = world.page.locator('.operations-menu.show').first();
  await menu.waitFor({ state: 'visible', timeout: budget(world) });
  return menu;
}

/** The names of the entries of an open operations menu. */
async function menuItems(menu) {
  return menu.locator(':scope > li > a, :scope > li > button, :scope > li > form > button').evaluateAll((items) => items
    .map((i) => i.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean));
}

/**
 * The operations a row offers: the entries of its operations menu, else the
 * titles of its icons.
 */
async function recordOperations(world, row) {
  const menu = await openOperations(world, row);
  if (menu) {
    const items = await menuItems(menu);
    await world.page.keyboard.press('Escape');
    await menu.waitFor({ state: 'hidden', timeout: budget(world) }).catch(() => {});
    return items;
  }
  return row.locator('.tl_right a, .tl_right button').evaluateAll((items) => items
    .map((i) => ((i.getAttribute('title') || (i.querySelector('img') && i.querySelector('img').alt) || '').split(' ')[0])).filter(Boolean));
}

// The operations that switch a record on or off in place, without a new page: the icon changes.
const TOGGLES = { Publish: 'Unpublish', Unpublish: 'Publish', Show: 'Hide', Hide: 'Show' };

/** The name of the toggle icon a row shows now ("Unpublish" while the record is published), or ''. */
async function toggleState(row) {
  const alts = await row.locator(':scope .tl_right img, :scope > .tl_right img, :scope img').evaluateAll((imgs) => imgs.map((i) => i.alt || ''));
  const names = alts.map((alt) => alt.split(' ')[0]).filter((word) => ['Publish', 'Unpublish', 'Show', 'Hide'].includes(word));
  return names[0] || '';
}

/**
 * Run an operation of a record, by the name its operations menu shows it
 * with ("Edit", "Copy", "Delete", "Content elements", "New after"). Deleting
 * asks for a confirmation, which the step gives. Publishing, unpublishing,
 * showing and hiding change the record in place: the step waits for its icon
 * to change. Every other operation leads to a page of the back end.
 */
async function runOperation(world, name, operation) {
  const { row } = await findRecord(world, name);
  if (TOGGLES[operation]) {
    const before = await toggleState(row);
    if (before !== operation) {
      throw friendly({
        message: `The record "${name}" offers "${before || 'no toggle'}", not "${operation}": it is ${before === 'Unpublish' || before === 'Hide' ? 'already published (visible)' : 'already unpublished (hidden)'}.`,
        hint: 'Assert the state first ("the record ... should be published") or use the other operation.',
      });
    }
    const icon = row.locator(`a:has(img[alt^="${operation} "])`).first();
    // The icon changes at once; the record changes when the back end answers the request in the background, so the
    // step waits for that answer too (a page opened before it would abort it).
    const answer = world.page.waitForResponse((r) => /[?&]act=toggle\b/.test(r.url()), { timeout: budget(world) }).catch(() => null);
    await icon.click();
    const response = await answer;
    if (!response || response.status() >= 400) {
      throw friendly({ message: `The back end did not ${operation.toLowerCase()} the record "${name}" (${response ? `HTTP ${response.status()}` : 'no answer'}).`, hint: 'Check that the account may edit the record.' });
    }
    await eventually(world, () => toggleState(row), (state) => state === TOGGLES[operation], (state) => ({
      message: `After "${operation}" on the record "${name}", its icon still offers "${state}".`,
      hint: 'The back end switches the record in the background; check that the account may edit the record.',
    }));
    return;
  }
  const menu = await openOperations(world, row);
  let control;
  if (menu) {
    control = menu.locator(':scope > li > a, :scope > li > button, :scope > li > form > button').filter({ hasText: new RegExp('^\\s*' + escapeRegExp(operation) + '\\s*$') }).first();
    if (!(await control.count())) {
      const items = await menuItems(menu);
      await world.page.keyboard.press('Escape');
      throw friendly({
        message: `The record "${name}" offers no "${operation}" operation. Its operations are: ${listed(items)}.`,
        hint: 'Name the operation the way its menu writes it; an account without the right to do it is not offered it.',
      });
    }
  } else {
    control = row.locator(`.tl_right a:has(img[alt^="${operation} "]), .tl_right button:has(img[alt^="${operation} "])`).first();
    if (!(await control.count())) {
      throw friendly({ message: `The record "${name}" offers no "${operation}" operation.`, hint: 'Name the operation the way the back end writes it.' });
    }
  }
  let dialog = '';
  const onDialog = async (d) => { dialog = d.message(); await d.accept().catch(() => {}); };
  if (operation === 'Delete') world.page.once('dialog', onDialog);
  try {
    await backEndAction(world, () => control.click(), `the "${operation}" operation of the record "${name}"`);
  } finally {
    world.page.off('dialog', onDialog);
  }
  world.__lastConfirmation = dialog;
}

/** The global operations of the page (Go back, New, Expand all, ...): the visible buttons above the list or form. */
function globalOperation(world, name) {
  return world.page.locator('#tl_buttons a, #tl_buttons button').filter({ visible: true }).filter({ hasText: new RegExp('^\\s*' + escapeRegExp(name) + '\\s*$') }).first();
}

/** The names of the global operations of the page. */
async function globalOperations(world) {
  return world.page.locator('#tl_buttons a, #tl_buttons button').filter({ visible: true }).evaluateAll((items) => items
    .map((i) => i.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean));
}

// ---------------------------------------------------------------------------
// Fields
// ---------------------------------------------------------------------------

/**
 * The visible form control a person means by `label`: the field whose label
 * reads that text (the hidden "Mandatory field" note and the star of a
 * mandatory field left out), then the one whose `name` is that text. Fails
 * with the labels the page shows.
 *
 * @returns {Promise<import('playwright').Locator>} one element
 */
async function findField(world, label, { timeout } = {}) {
  const page = world.page;
  const read = async () => page.evaluate((wanted) => {
    const textOf = (el) => {
      const clone = el.cloneNode(true);
      clone.querySelectorAll('.invisible, span.mandatory, .sr-only').forEach((n) => n.remove());
      return (clone.textContent || '').replace(/\s+/g, ' ').trim().replace(/\s*\*$/, '');
    };
    const visible = (el) => {
      if (!el) return false;
      if (el.tagName === 'TEXTAREA' && el.id && document.getElementById(el.id + '_ifr')) return true;
      const style = getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden' && el.getClientRects().length > 0;
    };
    const labels = [];
    for (const l of document.querySelectorAll('label[for]')) {
      const control = document.getElementById(l.getAttribute('for'));
      if (!control || control.type === 'hidden') continue;
      const text = textOf(l);
      if (!visible(control) && !(control.tagName === 'SELECT' && control.closest('.choices'))) continue;
      labels.push(text);
      if (text === wanted) return { id: control.id, labels };
    }
    // A field whose label names no control (a drop-down the page dressed up as a searchable list): the control of
    // the label's own widget.
    for (const l of document.querySelectorAll('.widget h3 label:not([for]), .widget > label:not([for])')) {
      const widget = l.closest('.widget');
      const control = widget && widget.querySelector('select, textarea, input:not([type="hidden"]):not(.choices__input--cloned)');
      if (!control || !control.id) continue;
      const text = textOf(l);
      labels.push(text);
      if (text === wanted) return { id: control.id, labels };
    }
    for (const control of document.querySelectorAll('input[name], select[name], textarea[name]')) {
      if (control.name === wanted && control.type !== 'hidden' && visible(control) && control.id) return { id: control.id, labels };
    }
    return { id: null, labels };
  }, clean(label)).catch(() => ({ id: null, labels: [] }));
  const found = await eventually(world, read, (r) => Boolean(r.id), (r) => ({
    message: `No field "${label}" is on the page (${page.url()}). The fields are: ${listed(r.labels)}.`,
    hint: 'Name the field by its label as the page writes it, without the star of a mandatory field ("Title"), or by its name attribute ("headline"). A section of the form that is folded still shows its fields to the browser.',
  }), timeout);
  return page.locator(`[id="${found.id.replace(/"/g, '\\"')}"]`);
}

/** The text of a field's own error messages (the message under its label), or ''. */
async function fieldError(field) {
  return field.evaluate((el) => {
    const widget = el.closest('.widget') || el.parentElement;
    if (!widget) return '';
    return [...widget.querySelectorAll('p.tl_error, p.error, .tl_error:not(label):not(input):not(select):not(textarea), .error:not(label):not(input):not(select):not(textarea):not(.widget)')]
      .map((p) => p.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ');
  }).catch(() => '');
}

/** The rich text editor of a text area, if the page turned it into one: its frame. */
async function richTextFrame(world, field) {
  const id = await field.getAttribute('id');
  const frame = world.page.locator(`[id="${id}_ifr"]`);
  if (!(await frame.count())) return null;
  return world.page.frameLocator(`[id="${id}_ifr"]`);
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

/**
 * The messages the page shows, by kind: the message box of the back end
 * (`.tl_message` with `tl_confirm`, `tl_error`, `tl_info` and `tl_new`), the
 * error of a back-end form (`p.tl_error` outside a field), and on the front
 * end the error paragraphs of a form or a login (`p.error`).
 *
 * @returns {Promise<Array<{kind: string, text: string}>>}
 */
async function pageMessages(world) {
  return world.page.evaluate(() => {
    const out = [];
    const kindOf = (el) => {
      const c = el.className || '';
      if (/tl_error|\berror\b/.test(c)) return 'error';
      if (/tl_confirm|\bconfirm\b|\bsuccess\b/.test(c)) return 'confirmation';
      if (/tl_new|tl_info|\binfo\b/.test(c)) return 'information';
      return 'information';
    };
    const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    for (const box of document.querySelectorAll('.tl_message > *, .tl_message')) {
      if (box.classList.contains('tl_message') && box.children.length) continue;
      const text = (box.textContent || '').replace(/\s+/g, ' ').trim();
      if (text && shown(box)) out.push({ kind: kindOf(box), text });
    }
    for (const p of document.querySelectorAll('p.tl_error, p.error, p.confirm, .mod_login p.error')) {
      if (p.closest('.tl_message')) continue;
      const text = (p.textContent || '').replace(/\s+/g, ' ').trim();
      if (text && shown(p)) out.push({ kind: 'error', text });
    }
    return out;
  }).catch(() => []);
}

/** The status of the document on screen, from the browser's navigation timing or webship-js's last response. */
async function documentStatus(world) {
  const last = world._lastResponse;
  const strip = (url) => String(url || '').split('#')[0];
  if (last && last.page === world.page && strip(last.url) === strip(world.page.url())) return last.status;
  return world.page.evaluate(() => {
    const entry = performance.getEntriesByType('navigation')[0];
    return entry && typeof entry.responseStatus === 'number' && entry.responseStatus ? entry.responseStatus : null;
  }).catch(() => null);
}

// ---------------------------------------------------------------------------
// Accounts and sessions
// ---------------------------------------------------------------------------

/**
 * An account of the users registry in cucumber.js (`worldParameters.users`),
 * by the handle a scenario names it with. `area` says where it logs in: the
 * back end (a user) or the front end (a member).
 *
 * @returns {{handle: string, username: string, password: string, area: string}}
 */
function resolveUser(world, handle) {
  const users = (world.parameters && world.parameters.users) || {};
  const entry = users[handle];
  if (!entry) {
    throw friendly({
      message: `The user "${handle}" is not in the users registry. Known users: ${Object.keys(users).join(', ') || '(none)'}.`,
      hint: `Add it to worldParameters.users in cucumber.js: users: { ${handle}: { username: '${handle}', password: process.env.${String(handle).toUpperCase()}_PASSWORD, area: 'back end' } }. The account itself is created once by the build of the site, never by a feature.`,
    });
  }
  if (!entry.username || !entry.password) {
    throw friendly({
      message: `The user "${handle}" has no ${entry.username ? 'password' : 'username'} in the users registry.`,
      hint: `Set worldParameters.users.${handle}.username and .password in cucumber.js, from environment variables.`,
    });
  }
  const area = /front/i.test(String(entry.area || '')) ? 'front end' : 'back end';
  return { handle, username: entry.username, password: entry.password, area };
}

// The sessions of the accounts that logged in during this run, by site, area
// and username: the cookies of the browser after a login through the form. A
// scenario that logs in as an account that already has a session takes it
// over instead of filling in the login form again, which is quicker.
// `worldParameters.reuseSessions: false` in cucumber.js turns it off.
const SESSIONS = new Map();

function sessionKey(world, user) {
  return `${siteRoot(world)}|${user.area}|${String(user.username).toLowerCase()}`;
}

function reuseSessions(world) {
  return !(world.parameters && world.parameters.reuseSessions === false);
}

/** The login form of the back end. */
function backEndLoginForm(world) {
  return world.page.locator('form.tl_login_form').filter({ visible: true }).first();
}

/** The member login of the front end: the login module's form (a visitor's), or its logout form (a member's). */
function memberLogin(world) {
  return world.page.locator('.mod_login').filter({ visible: true }).first();
}

const BACK_END_LOGIN_HINT = 'The back end logs in at /contao/login (worldParameters.backEndPath): the fields "Username" and "Password" and the "Login" button. Check launchUrl in cucumber.js and the account in worldParameters.users.';
const MEMBER_LOGIN_HINT = 'Members log in with the login module of a front-end page (worldParameters.memberLoginPath, /member-login): the fields "Username" and "Password" and the "Login" button.';

/** The account the back end on screen shows as logged in (the profile button), or ''. */
async function backEndAccount(world) {
  return clean(await world.page.locator('#profileButton, #tmenu .profile button').first().textContent({ timeout: 1000 }).catch(() => ''));
}

/** Whether somebody is logged in to the back end: its start page shows the back end, not the login form. */
async function backEndSignedIn(world) {
  await open(world, siteUrl(world, backEndPath(world)));
  return !onBackEndLogin(world) && Boolean(await backEndAccount(world));
}

/** Whether a member is logged in on the front end: the member login page shows the logout form. */
async function memberSignedIn(world) {
  await open(world, siteUrl(world, memberLoginPath(world)));
  return world.page.locator('.mod_login.logout, .mod_login form[action*="logout"]').first().isVisible().catch(() => false);
}

/**
 * Send the login form of the back end with a username and a password, as a
 * visitor: the browser forgets the session it had first. Returns the error the
 * login page shows, or '' when the back end let the account in.
 */
async function submitBackEndLogin(world, username, password) {
  await world.page.context().clearCookies();
  world.__sessionKey = null;
  const here = onBackEndLogin(world) ? world.page.url() : siteUrl(world, backEndPath(world) + '/login');
  await open(world, here);
  const form = backEndLoginForm(world);
  try {
    await form.waitFor({ state: 'visible', timeout: budget(world) });
  } catch (err) {
    throw friendly({ message: `The login form of the back end did not appear at ${here} (${world.page.url()}).`, cause: err, hint: BACK_END_LOGIN_HINT });
  }
  await form.locator('input[name="username"]').fill(username);
  await form.locator('input[name="password"]').fill(password);
  await Promise.all([
    world.page.waitForNavigation({ timeout: budget(world), waitUntil: 'load' }).catch(() => {}),
    form.locator('button[type="submit"], input[type="submit"]').first().click(),
  ]);
  await world.page.waitForLoadState('load', { timeout: budget(world) }).catch(() => {});
  if (!onBackEndLogin(world) && inBackEnd(world)) return '';
  const errors = (await pageMessages(world)).filter((m) => m.kind === 'error').map((m) => m.text);
  return errors.join(' ') || `the login page came back with no message (${world.page.url()})`;
}

/**
 * Send the member login of the front end with a username and a password, on
 * the page on screen when it has the login form, else on the member login
 * page. Returns the error the login shows, or '' when the member is logged in.
 */
async function submitMemberLogin(world, username, password) {
  let form = world.page.locator('.mod_login.login form, .mod_login form:has(input[type="password"])').filter({ visible: true }).first();
  if (!(await form.count())) {
    await open(world, siteUrl(world, memberLoginPath(world)));
    form = world.page.locator('.mod_login.login form, .mod_login form:has(input[type="password"])').filter({ visible: true }).first();
  }
  try {
    await form.waitFor({ state: 'visible', timeout: budget(world) });
  } catch (err) {
    throw friendly({ message: `No member login form is on ${world.page.url()}.`, cause: err, hint: MEMBER_LOGIN_HINT });
  }
  await form.locator('input[name="username"]').fill(username);
  await form.locator('input[name="password"]').fill(password);
  await Promise.all([
    world.page.waitForNavigation({ timeout: budget(world), waitUntil: 'load' }).catch(() => {}),
    form.locator('button[type="submit"], input[type="submit"]').first().click(),
  ]);
  await world.page.waitForLoadState('load', { timeout: budget(world) }).catch(() => {});
  if (await world.page.locator('.mod_login.logout, .mod_login form[action*="logout"]').first().isVisible().catch(() => false)) return '';
  const errors = (await pageMessages(world)).filter((m) => m.kind === 'error').map((m) => m.text);
  return errors.join(' ') || `the page came back with no message and no logout button (${world.page.url()})`;
}

/** Take over the session an account opened earlier in this run. */
async function restoreSession(world, user) {
  const key = sessionKey(world, user);
  const cookies = SESSIONS.get(key);
  if (!cookies || !reuseSessions(world)) return false;
  const context = world.page.context();
  await context.clearCookies();
  await context.addCookies(cookies);
  const yes = user.area === 'front end' ? await memberSignedIn(world) : await backEndSignedIn(world);
  if (yes && (user.area === 'front end' || (await backEndAccount(world)) === user.username)) {
    world.__sessionKey = key;
    return true;
  }
  // The session ended since (a logout, a changed password): log in again.
  SESSIONS.delete(key);
  await context.clearCookies();
  return false;
}

/**
 * Log in as an account of the users registry, by its handle: take over its
 * session when it has one from earlier in the run, else log in through the
 * login form of its area and keep the session for the next scenario.
 */
async function logInAs(world, handle) {
  const user = resolveUser(world, handle);
  if (await restoreSession(world, user)) return user;
  let error;
  if (user.area === 'front end') {
    await world.page.context().clearCookies();
    error = await submitMemberLogin(world, user.username, user.password);
  } else {
    error = await submitBackEndLogin(world, user.username, user.password);
  }
  if (error) {
    throw friendly({
      message: `Could not log in as "${handle}" (${user.username}, ${user.area}): ${error}`,
      hint: user.area === 'front end' ? MEMBER_LOGIN_HINT : BACK_END_LOGIN_HINT,
    });
  }
  if (reuseSessions(world)) {
    const key = sessionKey(world, user);
    SESSIONS.set(key, await world.page.context().cookies());
    world.__sessionKey = key;
  }
  return user;
}

/** Forget the session of the browser in the session cache: it ended (a logout). */
function forgetSession(world) {
  if (world.__sessionKey) SESSIONS.delete(world.__sessionKey);
  world.__sessionKey = null;
}

module.exports = {
  budget,
  escapeRegExp,
  clean,
  listed,
  siteRoot,
  siteUrl,
  sitePath,
  backEndPath,
  memberLoginPath,
  currentPath,
  inBackEnd,
  onBackEndLogin,
  open,
  backEndAction,
  eventually,
  MODULES,
  menuEntries,
  backEndTitle,
  recordRows,
  records,
  recordHas,
  findRecord,
  openOperations,
  menuItems,
  recordOperations,
  TOGGLES,
  toggleState,
  runOperation,
  globalOperation,
  globalOperations,
  findField,
  fieldError,
  richTextFrame,
  pageMessages,
  documentStatus,
  resolveUser,
  SESSIONS,
  sessionKey,
  reuseSessions,
  backEndLoginForm,
  memberLogin,
  BACK_END_LOGIN_HINT,
  MEMBER_LOGIN_HINT,
  backEndAccount,
  backEndSignedIn,
  memberSignedIn,
  submitBackEndLogin,
  submitMemberLogin,
  restoreSession,
  logInAs,
  forgetSession,
};
