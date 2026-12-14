<?php

/*
 * The test data of the site the suite runs against, written through the app's
 * own database connection after the kernel has booted.
 *
 *   php test-data.php <settings.json>
 *
 * The settings file (written by the build script, removed after) holds:
 *   password  the password of the three accounts
 *   files     true: only write the files of files/content (the build syncs
 *             them into the file manager before the content is made)
 *   content   true: make the site (theme, layout, modules, pages, articles,
 *             news, events, the contact form, the groups); false: only give the
 *             accounts back their address, password and groups
 *
 * The accounts:
 *   administrator  a back-end administrator (made by contao:user:create)
 *   editor         a back-end user in the "Editors" group: articles, news,
 *                  events and files of the "content" folder, nothing else
 *   member         a front-end member in the "Members" group
 *
 * Run again with content=true on a site that has its theme, it leaves the
 * content as it is and only resets the accounts.
 */

declare(strict_types=1);

use Contao\Controller;
use Contao\DataContainer;
use Contao\ManagerBundle\HttpKernel\ContaoKernel;
use Symfony\Component\Console\Input\ArgvInput;

$projectDir = getcwd();
require $projectDir.'/vendor/autoload.php';

$settings = json_decode((string) file_get_contents($argv[1] ?? ''), true, 512, JSON_THROW_ON_ERROR);
$password = (string) $settings['password'];
$withContent = (bool) ($settings['content'] ?? false);

$kernel = ContaoKernel::fromInput($projectDir, new ArgvInput(['test-data.php']));
$kernel->boot();
$container = $kernel->getContainer();
$container->get('contao.framework')->initialize();

/** @var Doctrine\DBAL\Connection $db */
$db = $container->get('database_connection');
$now = time();
$hash = password_hash($password, PASSWORD_DEFAULT);

/**
 * Keeps the keys of a row that are columns of the table: a column a release
 * of the app does not have (or no longer has) is left out.
 */
function columnsOf(Doctrine\DBAL\Connection $db, string $table, array $row): array
{
    static $columns = [];
    $columns[$table] ??= array_map('strtolower', array_keys($db->createSchemaManager()->listTableColumns($table)));

    return array_filter($row, static fn ($key) => \in_array(strtolower((string) $key), $columns[$table], true), ARRAY_FILTER_USE_KEY);
}

function insert(Doctrine\DBAL\Connection $db, string $table, array $row): int
{
    $row += ['tstamp' => time()];
    $db->insert($table, columnsOf($db, $table, $row));

    return (int) $db->lastInsertId();
}

function idOf(Doctrine\DBAL\Connection $db, string $sql, array $params = []): int
{
    return (int) $db->fetchOne($sql, $params);
}

if (!empty($settings['files'])) {
    // The files the editor may manage: files/content, with one picture.
    $folder = $projectDir.'/files/content';
    if (!is_dir($folder)) {
        mkdir($folder, 0775, true);
    }
    if (\function_exists('imagecreatetruecolor')) {
        $image = imagecreatetruecolor(640, 360);
        imagefill($image, 0, 0, imagecolorallocate($image, 0x1e, 0x87, 0xf0));
        imagestring($image, 5, 250, 170, 'Sample picture', imagecolorallocate($image, 255, 255, 255));
        imagepng($image, $folder.'/sample-picture.png');
    } else {
        file_put_contents($folder.'/sample-picture.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC'));
    }
    file_put_contents($folder.'/sample-document.txt', "A sample document of the test site.\n");

    // The icon a browser asks every site for (/favicon.ico): without one, each page of the front end would log a
    // failed request in the browser console.
    if (\function_exists('imagecreatetruecolor') && !is_file($projectDir.'/public/favicon.ico')) {
        $icon = imagecreatetruecolor(32, 32);
        imagefill($icon, 0, 0, imagecolorallocate($icon, 0x1e, 0x87, 0xf0));
        imagepng($icon, $projectDir.'/public/favicon.ico');
    }

    echo "The files of files/content are written.\n";

    exit(0);
}

$hasTheme = (bool) $db->fetchOne("SELECT COUNT(*) FROM tl_theme WHERE name = 'Webship Test Theme'");

if ($withContent && !$hasTheme) {
    // The theme, its modules and its layout (the classic layout: a header
    // with the main navigation, the main column with the breadcrumb and the
    // articles, a footer).
    $theme = insert($db, 'tl_theme', ['name' => 'Webship Test Theme', 'author' => 'Webship']);
    $navigation = insert($db, 'tl_module', ['pid' => $theme, 'name' => 'Main navigation', 'type' => 'navigation', 'levelOffset' => 0, 'showLevel' => 1, 'navigationTpl' => 'nav_default']);
    $breadcrumb = insert($db, 'tl_module', ['pid' => $theme, 'name' => 'Breadcrumb', 'type' => 'breadcrumb']);
    $footer = insert($db, 'tl_module', ['pid' => $theme, 'name' => 'Footer', 'type' => 'html', 'html' => '<p>Webship test site</p>']);
    $layout = insert($db, 'tl_layout', [
        'pid' => $theme,
        'name' => 'Default',
        'type' => 'default',
        'rows' => '3rw',
        'cols' => '1cl',
        'framework' => serialize(['layout.css', 'responsive.css']),
        'template' => 'fe_page',
        'viewport' => 'width=device-width,initial-scale=1.0',
        'modules' => serialize([
            ['mod' => (string) $navigation, 'col' => 'header', 'enable' => '1'],
            ['mod' => (string) $breadcrumb, 'col' => 'main', 'enable' => '1'],
            ['mod' => '0', 'col' => 'main', 'enable' => '1'],
            ['mod' => (string) $footer, 'col' => 'footer', 'enable' => '1'],
        ]),
    ]);

    // The member group first: the protected page needs it.
    $members = insert($db, 'tl_member_group', ['name' => 'Members']);

    // The pages.
    $sorting = 0;
    $page = static function (int $pid, array $row) use ($db, &$sorting): int {
        $sorting += 128;

        return insert($db, 'tl_page', $row + ['pid' => $pid, 'sorting' => $sorting, 'type' => 'regular', 'published' => 1, 'robots' => 'index,follow']);
    };
    $root = $page(0, ['title' => 'Webship Test Site', 'alias' => 'webship-test-site', 'type' => 'root', 'language' => 'en', 'fallback' => 1, 'includeLayout' => 1, 'layout' => $layout, 'useSSL' => 1, 'adminEmail' => 'administrator@example.com', 'dateFormat' => 'Y-m-d', 'timeFormat' => 'H:i', 'datimFormat' => 'Y-m-d H:i']);
    $home = $page($root, ['title' => 'Home', 'alias' => 'index']);
    $news = $page($root, ['title' => 'News', 'alias' => 'news']);
    $newsReader = $page($news, ['title' => 'News article', 'alias' => 'news-article', 'hide' => 1]);
    $events = $page($root, ['title' => 'Events', 'alias' => 'events']);
    $eventReader = $page($events, ['title' => 'Event', 'alias' => 'event', 'hide' => 1]);
    $about = $page($root, ['title' => 'About', 'alias' => 'about']);
    $team = $page($about, ['title' => 'Team', 'alias' => 'team']);
    $contact = $page($root, ['title' => 'Contact', 'alias' => 'contact']);
    $thanks = $page($contact, ['title' => 'Thank you', 'alias' => 'thank-you', 'hide' => 1]);
    $login = $page($root, ['title' => 'Member login', 'alias' => 'member-login']);
    $membersArea = $page($root, ['title' => 'Members area', 'alias' => 'members-area', 'protected' => 1, 'groups' => serialize([(string) $members])]);
    $page($root, ['title' => 'Log in first', 'alias' => 'log-in-first', 'type' => 'error_401', 'robots' => 'noindex,nofollow']);
    $page($root, ['title' => 'Access denied', 'alias' => 'access-denied', 'type' => 'error_403', 'robots' => 'noindex,nofollow']);
    $notFound = $page($root, ['title' => 'Page not found', 'alias' => 'page-not-found', 'type' => 'error_404', 'robots' => 'noindex,nofollow']);

    // The news archive (its reader page), 12 news, the newest first; the list
    // shows 5 a page.
    $archive = insert($db, 'tl_news_archive', ['title' => 'News', 'jumpTo' => $newsReader]);
    for ($n = 1; $n <= 12; ++$n) {
        $date = $now - (13 - $n) * 86400;
        insert($db, 'tl_news', [
            'pid' => $archive,
            'headline' => \sprintf('Sample news %02d', $n),
            'alias' => \sprintf('sample-news-%02d', $n),
            'author' => idOf($db, "SELECT id FROM tl_user WHERE username = 'administrator'"),
            'date' => $date,
            'time' => $date,
            'teaser' => \sprintf('<p>The teaser of sample news %02d.</p>', $n),
            'published' => 1,
            'source' => 'default',
        ]);
    }

    // The calendar (its reader page) and 4 coming events, a week apart.
    $calendar = insert($db, 'tl_calendar', ['title' => 'Events', 'jumpTo' => $eventReader]);
    $day = strtotime('today', $now);
    for ($n = 1; $n <= 4; ++$n) {
        $start = $day + $n * 7 * 86400;
        insert($db, 'tl_calendar_events', [
            'pid' => $calendar,
            'title' => \sprintf('Sample event %02d', $n),
            'alias' => \sprintf('sample-event-%02d', $n),
            'author' => idOf($db, "SELECT id FROM tl_user WHERE username = 'administrator'"),
            'startDate' => $start,
            'endDate' => null,
            'startTime' => $start,
            'endTime' => $start,
            'location' => 'Online',
            'teaser' => \sprintf('<p>The teaser of sample event %02d.</p>', $n),
            'published' => 1,
            'source' => 'default',
        ]);
    }

    // The modules of the pages.
    $newsList = insert($db, 'tl_module', ['pid' => $theme, 'name' => 'News list', 'type' => 'newslist', 'news_archives' => serialize([(string) $archive]), 'numberOfItems' => 0, 'perPage' => 5, 'news_metaFields' => serialize(['date']), 'news_template' => 'news_latest', 'news_order' => 'order_date_desc']);
    $newsRead = insert($db, 'tl_module', ['pid' => $theme, 'name' => 'News reader', 'type' => 'newsreader', 'news_archives' => serialize([(string) $archive]), 'news_metaFields' => serialize(['date']), 'news_template' => 'news_full']);
    $eventList = insert($db, 'tl_module', ['pid' => $theme, 'name' => 'Event list', 'type' => 'eventlist', 'cal_calendar' => serialize([(string) $calendar]), 'cal_format' => 'next_all', 'cal_order' => 'ascending', 'cal_template' => 'event_list']);
    $eventRead = insert($db, 'tl_module', ['pid' => $theme, 'name' => 'Event reader', 'type' => 'eventreader', 'cal_calendar' => serialize([(string) $calendar]), 'cal_template' => 'event_full']);
    $memberLogin = insert($db, 'tl_module', ['pid' => $theme, 'name' => 'Member login', 'type' => 'login', 'jumpTo' => $membersArea, 'redirectBack' => 1]);

    // The contact form: three mandatory fields; a sent form leads to the
    // "Thank you" page and stores nothing.
    $form = insert($db, 'tl_form', ['title' => 'Contact', 'alias' => 'contact', 'jumpTo' => $thanks, 'method' => 'POST']);
    $fieldSorting = 0;
    foreach ([
        ['type' => 'text', 'name' => 'name', 'label' => 'Name', 'mandatory' => 1],
        ['type' => 'text', 'name' => 'email', 'label' => 'E-mail address', 'mandatory' => 1, 'rgxp' => 'email'],
        ['type' => 'textarea', 'name' => 'message', 'label' => 'Message', 'mandatory' => 1],
        ['type' => 'submit', 'slabel' => 'Send'],
    ] as $field) {
        $fieldSorting += 128;
        insert($db, 'tl_form_field', $field + ['pid' => $form, 'sorting' => $fieldSorting]);
    }

    // An article per page, with its content elements.
    $article = static function (int $pid, string $title, array $elements) use ($db): int {
        $id = insert($db, 'tl_article', ['pid' => $pid, 'sorting' => 128, 'title' => $title, 'alias' => strtolower(preg_replace('/[^a-z0-9]+/i', '-', $title)), 'inColumn' => 'main', 'published' => 1, 'author' => 1]);
        $sorting = 0;
        foreach ($elements as $element) {
            $sorting += 128;
            insert($db, 'tl_content', $element + ['pid' => $id, 'ptable' => 'tl_article', 'sorting' => $sorting]);
        }

        return $id;
    };
    $headline = static fn (string $text, string $unit = 'h1'): array => ['type' => 'headline', 'headline' => serialize(['unit' => $unit, 'value' => $text])];
    $text = static fn (string $html): array => ['type' => 'text', 'text' => $html];
    $module = static fn (int $id): array => ['type' => 'module', 'module' => $id];

    $article($home, 'Home', [$headline('Welcome to the Webship test site'), $text('<p>This site is made by the build of the step pack. Its content is test data.</p>')]);
    $article($news, 'News', [$headline('News'), $module($newsList)]);
    $article($newsReader, 'News article', [$module($newsRead)]);
    $article($events, 'Events', [$headline('Events'), $module($eventList)]);
    $article($eventReader, 'Event', [$module($eventRead)]);
    $article($about, 'About', [$headline('About'), $text('<p>The about page of the test site.</p>')]);
    $article($team, 'Team', [$headline('Team'), $text('<p>The team page of the test site.</p>')]);
    $article($contact, 'Contact', [$headline('Contact'), ['type' => 'form', 'form' => $form]]);
    $article($thanks, 'Thank you', [$headline('Thank you'), $text('<p>Your message has been sent.</p>')]);
    $article($login, 'Member login', [$headline('Member login'), $module($memberLogin)]);
    $article($membersArea, 'Members area', [$headline('Members area'), $text('<p>Only members see this page.</p>'), $module($memberLogin)]);
    $article(idOf($db, "SELECT id FROM tl_page WHERE alias = 'log-in-first'"), 'Log in first', [$headline('Log in first'), $module($memberLogin)]);
    $article(idOf($db, "SELECT id FROM tl_page WHERE alias = 'access-denied'"), 'Access denied', [$headline('Access denied'), $text('<p>You may not open this page.</p>')]);
    $article($notFound, 'Page not found', [$headline('Page not found'), $text('<p>The page you asked for does not exist.</p>')]);

    // The back-end group of the editor: the content of the site, nothing of
    // its structure, its layout, its forms or its accounts.
    $tables = ['tl_article', 'tl_content', 'tl_news', 'tl_calendar_events', 'tl_files'];
    foreach (['tl_page', 'tl_article', 'tl_content', 'tl_news_archive', 'tl_news', 'tl_calendar', 'tl_calendar_events', 'tl_files', 'tl_form', 'tl_form_field'] as $table) {
        Controller::loadDataContainer($table);
    }
    $alexf = [];
    $cud = [];
    foreach ($tables as $table) {
        foreach (array_keys($GLOBALS['TL_DCA'][$table]['fields'] ?? []) as $field) {
            // A field is excluded (an editor needs it allowed) when the
            // app says so: by default in this release line, or by its own flag.
            $excluded = method_exists(DataContainer::class, 'isFieldExcluded')
                ? DataContainer::isFieldExcluded($table, $field)
                : !empty($GLOBALS['TL_DCA'][$table]['fields'][$field]['exclude']);
            if ($excluded) {
                $alexf[] = $table.'::'.$field;
            }
        }
        foreach ($GLOBALS['TL_DCA'][$table]['config']['permissions'] ?? [] as $operation) {
            $cud[] = $table.'::'.$operation;
        }
    }
    $elements = [];
    foreach ($GLOBALS['TL_CTE'] ?? [] as $group) {
        foreach (array_keys($group) as $type) {
            $elements[] = $type;
        }
    }
    $contentFolder = $db->fetchOne("SELECT uuid FROM tl_files WHERE path = 'files/content'");
    $group = [
        'name' => 'Editors',
        'modules' => serialize(['article', 'news', 'calendar', 'files']),
        'elements' => serialize($elements),
        'pagemounts' => serialize([(string) $root]),
        'alpty' => serialize(['regular']),
        'filemounts' => serialize($contentFolder ? [$contentFolder] : []),
        'fop' => serialize(['f1', 'f2', 'f3']),
        'news' => serialize([(string) $archive]),
        'newp' => serialize(['create', 'delete']),
        'calendars' => serialize([(string) $calendar]),
        'calendarp' => serialize(['create', 'delete']),
        'alexf' => serialize($alexf),
    ];
    $group['cud'] = serialize($cud);
    insert($db, 'tl_user_group', $group);

    // Articles follow the access rights of their page: the site's pages
    // belong to the administrator and the "Editors" group, and the group may
    // edit, move and delete their articles (not the pages).
    $db->update('tl_page', columnsOf($db, 'tl_page', [
        'includeChmod' => 1,
        'cuser' => idOf($db, "SELECT id FROM tl_user WHERE username = 'administrator'"),
        'cgroup' => idOf($db, "SELECT id FROM tl_user_group WHERE name = 'Editors'"),
        'chmod' => serialize(['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'g4', 'g5', 'g6']),
    ]), ['id' => $root]);
}

// The accounts. The administrator exists (contao:user:create); the editor and
// the member are made here, or given back their address, password and group.
$editors = idOf($db, "SELECT id FROM tl_user_group WHERE name = 'Editors'");
$members = idOf($db, "SELECT id FROM tl_member_group WHERE name = 'Members'");

$db->update('tl_user', columnsOf($db, 'tl_user', ['email' => 'administrator@example.com', 'password' => $hash, 'disable' => 0, 'locked' => 0, 'loginAttempts' => 0, 'tstamp' => $now]), ['username' => 'administrator']);

$editor = [
    'username' => 'editor',
    'name' => 'Editor',
    'email' => 'editor@example.com',
    'password' => $hash,
    'language' => 'en',
    'admin' => 0,
    'groups' => serialize([(string) $editors]),
    'inherit' => 'group',
    'disable' => 0,
    'pwChange' => 0,
    'dateAdded' => $now,
];
if ($db->fetchOne("SELECT id FROM tl_user WHERE username = 'editor'")) {
    $db->update('tl_user', columnsOf($db, 'tl_user', $editor + ['tstamp' => $now, 'locked' => 0, 'loginAttempts' => 0]), ['username' => 'editor']);
} else {
    insert($db, 'tl_user', $editor);
}

$member = [
    'firstname' => 'Member',
    'lastname' => 'Account',
    'email' => 'member@example.com',
    'username' => 'member',
    'password' => $hash,
    'login' => 1,
    'groups' => serialize([(string) $members]),
    'disable' => 0,
    'language' => 'en',
    'dateAdded' => $now,
];
if ($db->fetchOne("SELECT id FROM tl_member WHERE username = 'member'")) {
    $db->update('tl_member', columnsOf($db, 'tl_member', $member + ['tstamp' => $now, 'locked' => 0, 'loginAttempts' => 0]), ['username' => 'member']);
} else {
    insert($db, 'tl_member', $member);
}

echo "The accounts administrator, editor and member are ready.\n";
