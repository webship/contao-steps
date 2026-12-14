'use strict';

// The sessions of the two areas of the site: back-end users and front-end
// members. Logging in by a handle of the users registry or with a username
// and a password, logging out, and whether somebody is logged in.
//
// Accounts are configuration, not test data: they are listed in cucumber.js
// (`worldParameters.users`, each with its `area`: 'back end' or 'front end')
// and created once by the build of the site. A feature never creates or
// deletes users or members.

const { When, Then, Given } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  clean,
  siteUrl,
  backEndPath,
  memberLoginPath,
  currentPath,
  inBackEnd,
  onBackEndLogin,
  open,
  eventually,
  resolveUser,
  backEndLoginForm,
  memberLogin,
  BACK_END_LOGIN_HINT,
  MEMBER_LOGIN_HINT,
  backEndAccount,
  backEndSignedIn,
  memberSignedIn,
  submitBackEndLogin,
  submitMemberLogin,
  logInAs,
  forgetSession,
} = require('./contao-helpers');

/**
 * Log in as an account of the users registry (`worldParameters.users` in
 * cucumber.js), by its handle: a back-end user logs in to the back end and
 * ends on its dashboard, a member logs in with the member login of the front
 * end. An account that logged in earlier in the run takes its session over.
 *
 * Example #1: Given I am a logged in user with the "administrator" user
 * Example #2: Given we are a logged in user with the "editor" user
 * Example #3: Given I am a logged in user with "member"
 * Example #4: And I am a logged in user with the "editor" user
 * Example #5: Given we are a logged in user with the "member" user
 */
Given(/^(I am |we are )*a logged in user with( the)* "([^"]*)"( user)*$/, { timeout: 120000 }, async function (pronounCase, theCase, handle, userCase) {
  const user = await logInAs(this, handle);
  if (user.area === 'back end' && !inBackEnd(this)) await open(this, siteUrl(this, backEndPath(this)));
});

/**
 * Log in through the login form of the account's area as a person does: a
 * new session, never one taken over. For the scenarios that test the form
 * itself; the step fails when the site refuses the login.
 *
 * Example #1: When I log in as "editor" with the login form
 * Example #2: When we log in as "administrator" with the login form
 * Example #3: And I log in as "member" with the login form
 * Example #4: When I log in as "administrator" with the login form
 * Example #5: And we log in as "editor" with the login form
 */
When(/^(I |we )*log in as "([^"]*)" with the login form$/, { timeout: 120000 }, async function (pronounCase, handle) {
  const user = resolveUser(this, handle);
  const error = user.area === 'front end'
    ? await submitMemberLogin(this, user.username, user.password)
    : await submitBackEndLogin(this, user.username, user.password);
  if (error) {
    throw friendly({
      message: `The login form refused "${handle}" (${user.username}): ${error}`,
      hint: user.area === 'front end' ? MEMBER_LOGIN_HINT : BACK_END_LOGIN_HINT,
    });
  }
});

/**
 * Send the login form of the back end with a username and a password, as a
 * visitor. The step does not expect the login to succeed: assert the outcome
 * with the next step (the error of the login page, or the dashboard).
 *
 * Example #1: When I log in to the back end with the username "editor" and the password "wrong-password"
 * Example #2: When we log in to the back end with the username "nobody" and the password "Whatever-123!"
 * Example #3: And I log in to the back end with the username "Editor" and the password "wrong-password"
 * Example #4: When I log in to the back end with the username "administrator" and the password "not-the-password"
 * Example #5: When we log in to the back end with the username "no-such-user" and the password "Nothing-1!"
 */
When(/^(I |we )*log in to the back end with the username "([^"]*)" and the password "([^"]*)"$/, { timeout: 120000 }, async function (pronounCase, username, password) {
  await submitBackEndLogin(this, username, password);
});

/**
 * Send the member login of the front end with a username and a password: on
 * the page on screen when it shows the member login (a protected page sends a
 * visitor to one), else on the member login page (`memberLoginPath`). The step
 * does not expect the login to succeed.
 *
 * Example #1: When I log in as a member with the username "member" and the password "wrong-password"
 * Example #2: When we log in as a member with the username "nobody" and the password "Whatever-123!"
 * Example #3: And I log in as a member with the username "member" and the password "dD.123123ddd"
 * Example #4: When I log in as a member with the username "Member" and the password "wrong-password"
 * Example #5: When we log in as a member with the username "no-such-member" and the password "Nothing-1!"
 */
When(/^(I |we )*log in as a member with the username "([^"]*)" and the password "([^"]*)"$/, { timeout: 120000 }, async function (pronounCase, username, password) {
  await submitMemberLogin(this, username, password);
});

/**
 * Log out as a person does: in the back end, the "Logout" entry of the user
 * menu; on the front end, the "Logout" button of the member login. The step
 * ends the session on the server, so no later scenario takes it over.
 *
 * Example #1: When I log out
 * Example #2: When we log out
 * Example #3: And I log out
 * Example #4: Then I log out
 * Example #5: Given I log out
 */
When(/^(I |we )*log out$/, { timeout: 60000 }, async function (pronounCase) {
  const page = this.page;
  forgetSession(this);
  if (inBackEnd(this) && !onBackEndLogin(this)) {
    const button = page.locator('#profileButton').first();
    await button.click();
    const logout = page.locator('#profileMenu').getByRole('link', { name: /^\s*log ?out\s*$/i }).first();
    await Promise.all([page.waitForURL(/\/login/, { timeout: budget(this) }).catch(() => {}), logout.click()]);
    if (onBackEndLogin(this)) return;
    throw friendly({ message: `Logging out of the back end stopped at ${page.url()}, not on its login page.`, hint: 'The back end ends a session with the "Logout" entry of the menu under the username, top right.' });
  }
  let button = page.locator('.mod_login.logout button[type="submit"], .mod_login form[action*="logout"] button').filter({ visible: true }).first();
  if (!(await button.count())) {
    await open(this, siteUrl(this, memberLoginPath(this)));
    button = page.locator('.mod_login.logout button[type="submit"], .mod_login form[action*="logout"] button').filter({ visible: true }).first();
  }
  if (!(await button.count())) {
    throw friendly({ message: `No member is logged in: ${page.url()} shows no "Logout" button of a member login.`, hint: MEMBER_LOGIN_HINT });
  }
  await Promise.all([page.waitForNavigation({ timeout: budget(this), waitUntil: 'load' }).catch(() => {}), button.click()]);
  await page.waitForLoadState('load').catch(() => {});
});

/**
 * Assert that somebody is, or nobody is, logged in to the back end. The step
 * opens the back end: it shows its login form to a visitor.
 *
 * Example #1: Then I should be logged in to the back end
 * Example #2: Then I should not be logged in to the back end
 * Example #3: Then we should be logged in to the back end
 * Example #4: And we should not be logged in to the back end
 * Example #5: But I should not be logged in to the back end
 */
Then(/^(I |we )*should( not)* be logged in to the back end$/, async function (pronounCase, notCase) {
  const yes = await backEndSignedIn(this);
  if (notCase && yes) {
    throw friendly({ message: `Expected nobody to be logged in to the back end, but it shows the account "${await backEndAccount(this)}".`, hint: 'Log out first (I log out), or start as a visitor (I am an anonymous user).' });
  }
  if (!notCase && !yes) {
    throw friendly({ message: `Expected to be logged in to the back end, but ${backEndPath(this)} shows ${onBackEndLogin(this) ? 'its login form' : `the page ${currentPath(this)}`}.`, hint: 'Log in first (I am a logged in user with the "..." user).' });
  }
});

/**
 * Assert the account the back end shows as logged in, in the menu under the
 * username at the top right.
 *
 * Example #1: Then the back end should show "editor" as the logged in user
 * Example #2: Then the back end should show "administrator" as the logged in user
 * Example #3: And the back end should show "editor" as the logged in user
 * Example #4: Then the back end should show "administrator" as the logged in user
 * Example #5: But the back end should show "editor" as the logged in user
 */
Then(/^the back end should show "([^"]*)" as the logged in user$/, async function (username) {
  await eventually(this, () => backEndAccount(this), (shown) => shown === username, (shown) => ({
    message: `Expected the back end to show "${username}" as the logged in user, but it shows ${shown ? `"${shown}"` : `no user (the page is ${this.page.url()})`}.`,
    hint: 'The username is the label of the button of the user menu, top right of every back-end page.',
  }));
});

/**
 * Assert that a member is, or no member is, logged in on the front end. The
 * step opens the member login page (`memberLoginPath`): it shows the logout
 * button to a member and the login form to a visitor.
 *
 * Example #1: Then I should be logged in as a member
 * Example #2: Then I should not be logged in as a member
 * Example #3: Then we should be logged in as a member
 * Example #4: And we should not be logged in as a member
 * Example #5: But I should not be logged in as a member
 */
Then(/^(I |we )*should( not)* be logged in as a member$/, async function (pronounCase, notCase) {
  const yes = await memberSignedIn(this);
  if (Boolean(notCase) === yes) {
    throw friendly({
      message: notCase
        ? `Expected no member to be logged in, but ${memberLoginPath(this)} shows the "Logout" button of a member.`
        : `Expected a member to be logged in, but ${memberLoginPath(this)} shows the member login form.`,
      hint: MEMBER_LOGIN_HINT,
    });
  }
});

/**
 * Assert that the page shows, or does not show, a login form: the back end's
 * own login form on a back-end page, the member login of the front end on a
 * front-end page.
 *
 * Example #1: Then I should see the login form
 * Example #2: Then I should not see the login form
 * Example #3: And we should see the login form
 * Example #4: Then we should not see the login form
 * Example #5: But I should see the login form
 */
Then(/^(I |we )*should( not)* see the login form$/, async function (pronounCase, notCase) {
  const form = inBackEnd(this)
    ? backEndLoginForm(this)
    : this.page.locator('.mod_login.login form, .mod_login form:has(input[type="password"])').filter({ visible: true }).first();
  try {
    await form.waitFor({ state: notCase ? 'hidden' : 'visible', timeout: budget(this) });
  } catch {
    throw friendly({
      message: notCase
        ? `Expected no login form, but ${this.page.url()} shows one.`
        : `Expected a login form, but ${this.page.url()} ("${clean(await this.page.title())}") shows none.`,
      hint: inBackEnd(this) ? BACK_END_LOGIN_HINT : MEMBER_LOGIN_HINT,
    });
  }
});

/**
 * Assert what the member login on screen says to the member logged in
 * ("You are logged in as member.").
 *
 * Example #1: Then the member login should say "You are logged in as member."
 * Example #2: And the member login should say "You are logged in as member."
 * Example #3: Then the member login should say "logged in as member"
 * Example #4: But the member login should say "You are logged in as"
 * Example #5: Then the member login should say "as member"
 */
Then(/^the member login should say "([^"]*)"$/, async function (text) {
  const box = memberLogin(this);
  await eventually(this, async () => clean(await box.innerText({ timeout: 500 }).catch(() => '')), (seen) => seen.includes(text), (seen) => ({
    message: `Expected the member login to say "${text}", but it says ${seen ? `"${seen}"` : `nothing (no member login is on ${this.page.url()})`}.`,
    hint: MEMBER_LOGIN_HINT,
  }));
});
