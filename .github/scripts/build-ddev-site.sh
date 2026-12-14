#!/usr/bin/env bash
# Builds the site the suite runs against: the Managed Edition of the content
# management system (its official Composer project, with the news, events,
# FAQ, listing, comments and newsletter bundles), installed with its own
# console in a DDEV project of type php, and the test content of
# site/test-data.php: a theme with a page layout, a page tree, articles, a
# news archive with 12 news, a calendar with 4 coming events, a contact form,
# a member login and a protected page, the error pages, a back-end group for
# editors and a front-end group for members.
#
# Settings (environment variables, all optional):
#   PROJECT_NAME      the DDEV project name                         (default contaosteps)
#   SITE_DIR          the project folder                            (default a new temporary folder)
#   APP_VERSION       the release line of the Managed Edition       (default 5.7, the long-term support line; 6.0 works too)
#   PHP_VERSION       the PHP of the web container                  (default 8.4)
#   ACCOUNT_PASSWORD  the password of the accounts below            (default dD.123123ddd)
#   MEMORY_LIMIT      the memory cap of the web container           (default 1024m; the database gets 512m)
#   COMPOSER_GITHUB_TOKEN  optional: Composer in the web container reaches GitHub with this token, not anonymously
#                     (CI passes the workflow's own token). It goes in through stdin, is never printed, and is
#                     removed when the script ends.
#   ACCOUNTS_ONLY     1: build nothing, give the accounts of the site in SITE_DIR
#                     back their address, password and group
#   COUNTS_ONLY       1: build nothing, print how many records each table of the
#                     site in SITE_DIR holds (a run must leave them as it found them)
#
# The accounts are configuration: this script creates them and cucumber.js names
# them; the features never create or delete users or members.
#   administrator  administrator@example.com  back end, administrator
#   editor         editor@example.com         back end, the "Editors" group (articles, news, events, files)
#   member         member@example.com         front end, the "Members" group
#
# Nothing is installed that the Managed Edition does not bring: no paid
# extension, no trial, no sign-in to any service.
set -euo pipefail

PROJECT_NAME="${PROJECT_NAME:-contaosteps}"
APP_VERSION="${APP_VERSION:-5.7}"
PHP_VERSION="${PHP_VERSION:-8.4}"
ACCOUNT_PASSWORD="${ACCOUNT_PASSWORD:-dD.123123ddd}"
MEMORY_LIMIT="${MEMORY_LIMIT:-1024m}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE_DIR="${SITE_DIR:-$(mktemp -d)}"

# The test data, written through the app's own database connection
# (site/test-data.php). The password goes through a file only the owner can
# read, removed right after.
test_data() {
  local files="$1" content="$2"
  mkdir -p var
  ( umask 077
    python3 -c 'import json,sys; print(json.dumps({"password": sys.argv[1], "files": sys.argv[2] == "1", "content": sys.argv[3] == "1"}))' \
      "$ACCOUNT_PASSWORD" "$files" "$content" > var/test-data.json )
  cp "$REPO_DIR/site/test-data.php" var/test-data.php
  ddev exec php var/test-data.php var/test-data.json < /dev/null
  rm -f var/test-data.json var/test-data.php
}

counts() {
  ddev mysql -N -e "
    SELECT 'pages', COUNT(*) FROM tl_page
    UNION ALL SELECT 'articles', COUNT(*) FROM tl_article
    UNION ALL SELECT 'content elements', COUNT(*) FROM tl_content
    UNION ALL SELECT 'news', COUNT(*) FROM tl_news
    UNION ALL SELECT 'events', COUNT(*) FROM tl_calendar_events
    UNION ALL SELECT 'forms', COUNT(*) FROM tl_form
    UNION ALL SELECT 'form fields', COUNT(*) FROM tl_form_field
    UNION ALL SELECT 'files', COUNT(*) FROM tl_files
    UNION ALL SELECT 'users', COUNT(*) FROM tl_user
    UNION ALL SELECT 'user groups', COUNT(*) FROM tl_user_group
    UNION ALL SELECT 'members', COUNT(*) FROM tl_member
    UNION ALL SELECT 'member groups', COUNT(*) FROM tl_member_group
    UNION ALL SELECT 'published', CONCAT((SELECT COUNT(*) FROM tl_page WHERE published = 1), '/', (SELECT COUNT(*) FROM tl_article WHERE published = 1), '/', (SELECT COUNT(*) FROM tl_news WHERE published = 1), '/', (SELECT COUNT(*) FROM tl_calendar_events WHERE published = 1))
    UNION ALL SELECT 'page titles', MD5(GROUP_CONCAT(CONCAT_WS('|', id, pid, title, alias, sorting) ORDER BY id)) FROM tl_page
    UNION ALL SELECT 'article titles', MD5(GROUP_CONCAT(CONCAT_WS('|', id, pid, title, sorting) ORDER BY id)) FROM tl_article
    UNION ALL SELECT 'news headlines', MD5(GROUP_CONCAT(CONCAT_WS('|', id, headline, alias) ORDER BY id)) FROM tl_news
    UNION ALL SELECT 'event titles', MD5(GROUP_CONCAT(CONCAT_WS('|', id, title, alias) ORDER BY id)) FROM tl_calendar_events
    UNION ALL SELECT 'file paths', MD5(GROUP_CONCAT(path ORDER BY path)) FROM tl_files" < /dev/null
  echo "files on disk	$(cd files && find . -type f ! -name '.*' | sort | md5sum | cut -c1-32)"
}

mkdir -p "$SITE_DIR"
cd "$SITE_DIR"

if [ "${ACCOUNTS_ONLY:-}" = "1" ]; then
  test_data 0 0
  exit 0
fi
if [ "${COUNTS_ONLY:-}" = "1" ]; then
  counts
  exit 0
fi

# Node.js 24, the line of the Webship Workspace (the site itself needs none).
ddev config --project-type=php --docroot=public --project-name="$PROJECT_NAME" --php-version="$PHP_VERSION" --nodejs-version=24
rmdir public 2>/dev/null || true
# A memory cap, so a build on a shared machine never takes more than its share.
cat > .ddev/docker-compose.memory.yaml <<YAML
services:
  web:
    mem_limit: ${MEMORY_LIMIT}
  db:
    mem_limit: 512m
YAML
ddev start -y < /dev/null

# A token for GitHub, when one is given: written to Composer's global auth.json in the web container from stdin (never
# on a command line, which ddev exec echoes when a command fails), and removed when the script ends.
if [ -n "${COMPOSER_GITHUB_TOKEN:-}" ]; then
  python3 -c 'import json, os; print(json.dumps({"github-oauth": {"github.com": os.environ["COMPOSER_GITHUB_TOKEN"]}}))' \
    | ddev exec 'home="$(composer config --global home)" && mkdir -p "$home" && umask 077 && cat > "$home/auth.json"'
  trap '( cd "${SITE_DIR}" && ddev exec '"'"'rm -f "$(composer config --global home)/auth.json"'"'"' < /dev/null ) || true' EXIT
  echo "Composer reaches GitHub with the token given."
fi

# The Managed Edition, with Composer in the web container; its own setup
# (contao-setup) runs at the end of the install.
ddev composer create-project --no-interaction --prefer-dist "contao/managed-edition:${APP_VERSION}.*" < /dev/null

# The database of the DDEV project, and the mail catcher of DDEV (Mailpit) for
# the mail the site sends.
cat >> .env.local <<'ENV'
DATABASE_URL=mysql://db:db@db:3306/db
MAILER_DSN=smtp://localhost:1025
ENV

# The database schema, with the app's own migrations; then the administrator.
ddev exec vendor/bin/contao-console contao:migrate --no-interaction --with-deletes < /dev/null
( umask 077; printf '%s' "$ACCOUNT_PASSWORD" > var/administrator-password )
ddev exec bash -c 'vendor/bin/contao-console contao:user:create --no-interaction --username=administrator --name=Administrator --email=administrator@example.com --password="$(cat var/administrator-password)" --language=en --admin' < /dev/null
rm -f var/administrator-password

# The files of files/content into the file manager, then the content and the
# other accounts.
test_data 1 0
ddev exec vendor/bin/contao-console contao:filesync < /dev/null
test_data 0 1
ddev exec vendor/bin/contao-console cache:clear --no-warmup < /dev/null > /dev/null
ddev exec vendor/bin/contao-console cache:warmup < /dev/null > /dev/null

SITE_URL="$(ddev describe -j < /dev/null | python3 -c "import json,sys; print(json.load(sys.stdin)['raw']['primary_url'])")"
if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$SITE_URL" >> "$GITHUB_ENV"
fi
echo "The site is at $SITE_URL (the back end at $SITE_URL/contao)."
