# Features

The suite of the pack, run against the test site that [`.github/scripts/build-ddev-site.sh`](../../.github/scripts/build-ddev-site.sh)
builds. Each feature carries a tag of its own, so `CUCUMBER_TAGS=@news npx cucumber-js` runs one lane.

| Feature | Tag | What it covers |
| --- | --- | --- |
| [`session.feature`](session.feature) | `@session` | the back-end login form, a refused login, logging out; the member login and logout; a protected page |
| [`back-end-access.feature`](back-end-access.feature) | `@access` | the menu of the administrator and of an editor; the modules and the record an editor is refused |
| [`site-structure.feature`](site-structure.feature) | `@pages` | the page tree; a page unpublished and published again; a page added and deleted |
| [`articles.feature`](articles.feature) | `@articles` | an article refused without a title; an article with a text element, seen on the page and deleted |
| [`news.feature`](news.feature) | `@news` | the news of the archive, their order and the search of the list; a date refused, a news item saved and deleted |
| [`events.feature`](events.feature) | `@events` | the events of the calendar and the form of one |
| [`files.feature`](files.feature) | `@files` | the file tree; a file uploaded into a folder and deleted |
| [`administration.feature`](administration.feature) | `@administration` | the fields of a form, the users and groups, the members and groups, purging data |
| [`front-end.feature`](front-end.feature) | `@front-end` | the navigation and the breadcrumb, the news and event lists with their pages and readers, the contact form, the 404 page |

Scenarios tagged `@critical` are the ones to keep when time is short: `CUCUMBER_TAGS=@critical npx cucumber-js`.

What a scenario adds, it deletes; the suite leaves the site as it found it. The assertions that must fail are in
[`../must-fail/`](../must-fail).
