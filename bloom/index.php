<?php
declare(strict_types=1);

// ---- Config: change these two lines only ----
const SONG_FILE  = 'assets/audio/song.mp3';   // upload your "3rd of December" mp3 here
const SONG_TITLE = '3rd of December';
// ---------------------------------------------

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');
header("Content-Security-Policy: default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self'; script-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");

/** Keep letters (any script), marks, spaces, dot, apostrophe, hyphen. Max 20 chars. */
function clean_name(string $raw): string
{
    $name = preg_replace("/[^\p{L}\p{M}\s.'\-]/u", '', $raw) ?? '';
    $name = trim(preg_replace('/\s+/u', ' ', $name) ?? '');
    return mb_substr($name, 0, 20);
}

/** One line, no control chars, max 160 chars. Rendered with textContent only. */
function clean_msg(string $raw): string
{
    $msg = preg_replace('/[\p{Cc}\s]+/u', ' ', $raw) ?? '';
    return mb_substr(trim($msg), 0, 160);
}

$name   = clean_name((string)($_GET['name'] ?? ''));
$msg    = clean_msg((string)($_GET['msg'] ?? ''));
$from   = clean_name((string)($_GET['from'] ?? ''));
$e      = static fn(string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
$title  = $name !== '' ? "A little something for {$name}" : 'A little something for you';
$hasSong = is_file(__DIR__ . '/' . SONG_FILE);
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title><?= $e($title) ?></title>
  <meta name="description" content="Flowers and a hand-knit sweater that make themselves, just for you.">
  <meta name="robots" content="noindex">
  <meta name="theme-color" content="#fbeff0">
  <meta property="og:type" content="website">
  <meta property="og:title" content="<?= $e($title) ?>">
  <meta property="og:description" content="Tap to open. Sound on.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,600;1,9..144,400&family=Dancing+Script:wght@600&display=swap">
  <link rel="stylesheet" href="assets/css/style.css?v=5">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><g fill='%23e48499'><circle cx='16' cy='8' r='6'/><circle cx='24' cy='16' r='6'/><circle cx='16' cy='24' r='6'/><circle cx='8' cy='16' r='6'/></g><circle cx='16' cy='16' r='5' fill='%23f3c35f'/></svg>">
</head>
<body data-name="<?= $e($name) ?>" data-msg="<?= $e($msg) ?>" data-from="<?= $e($from) ?>">
  <div class="grain" aria-hidden="true"></div>
  <canvas id="petals" class="petals" aria-hidden="true"></canvas>

  <!-- Step 1: ask the name -->
  <main id="intro" class="intro">
    <form id="nameForm" class="card" autocomplete="off" novalidate>
      <p class="eyebrow">someone made you something</p>
      <h1 class="headline">
        <?php if ($name !== ''): ?>
          Hey <em><?= $e($name) ?></em>,<br>it's ready for you
        <?php else: ?>
          But first,<br><em>what's your name?</em>
        <?php endif; ?>
      </h1>
      <label class="field" for="nameInput">
        <span class="sr-only">Your name</span>
        <input id="nameInput" name="name" type="text" maxlength="20" required
               placeholder="Type your name" value="<?= $e($name) ?>" enterkeyhint="go">
      </label>
      <p id="nameError" class="error" role="alert" hidden>Just your name, pretty please</p>
      <button class="btn" type="submit">
        <span>Open it</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-4.4-9.3-8.9C1 8.7 3.2 5 6.7 5c2 0 3.3 1 5.3 3 2-2 3.3-3 5.3-3 3.5 0 5.7 3.7 4 7.1C19 16.6 12 21 12 21z"/></svg>
      </button>
      <p class="hint">turn your sound on</p>
    </form>
  </main>

  <!-- Step 2: the gift builds itself -->
  <section id="gift" class="gift" hidden aria-live="polite">
    <h2 class="for-name"><span class="for">for</span> <span id="giftName" class="script"></span></h2>
    <div class="stage">
      <svg id="garden" class="garden" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMax meet" aria-hidden="true"></svg>
      <canvas id="sweater" class="sweater" role="img" aria-label="A hand-knit sweater with your name on it"></canvas>
    </div>
    <div class="after">
      <div class="swatches" role="group" aria-label="Pick your yarn colour">
        <button type="button" class="swatch" data-theme="rose" aria-pressed="true" aria-label="Rose"></button>
        <button type="button" class="swatch" data-theme="lavender" aria-pressed="false" aria-label="Lavender"></button>
        <button type="button" class="swatch" data-theme="sage" aria-pressed="false" aria-label="Sage"></button>
        <button type="button" class="swatch" data-theme="cocoa" aria-pressed="false" aria-label="Cocoa"></button>
        <button type="button" class="swatch" data-theme="midnight" aria-pressed="false" aria-label="Midnight"></button>
      </div>
      <p class="note">tap anywhere to plant a flower</p>
      <button id="envelope" class="envelope" type="button">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 6.5 12 13l8.5-6.5"/></svg>
        there's a note for you
      </button>
      <div class="actions">
        <button id="save" class="btn" type="button">
          <span>Download it</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m0 0-4.5-4.5M12 14l4.5-4.5M4.5 15.5v2A2.5 2.5 0 0 0 7 20h10a2.5 2.5 0 0 0 2.5-2.5v-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <button id="share" class="btn btn-ghost" type="button">Make one for someone</button>
      </div>
      <button id="again" class="link" type="button">try another name</button>
    </div>
  </section>

  <dialog id="letter" class="sheet letter" aria-labelledby="letterTitle">
    <p class="eyebrow" id="letterTitle">a little note</p>
    <p id="letterText" class="letter-text"></p>
    <p class="sig letter-sig"></p>
    <form method="dialog"><button class="btn" type="submit">Close</button></form>
  </dialog>

  <dialog id="yay" class="yay" aria-labelledby="yayTitle">
    <svg id="yayBloom" class="yay-bloom" aria-hidden="true"></svg>
    <svg id="yayGarden" class="yay-garden" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMax meet" aria-hidden="true"></svg>
    <canvas id="confetti" class="confetti" aria-hidden="true"></canvas>
    <div class="yay-inner">
      <p class="eyebrow" id="yayTitle">saved to your device</p>
      <figure class="polaroid">
        <img id="yayImg" alt="Your sweater and flowers keepsake" width="1080" height="1350">
        <figcaption id="yayCap" class="script"></figcaption>
      </figure>
      <p id="yayLine" class="yay-line" aria-live="polite"></p>
      <p class="sig yay-sig"></p>
      <div class="actions">
        <button id="yayNext" class="btn btn-ghost" type="button">Another one</button>
        <form method="dialog"><button class="btn" type="submit">Close</button></form>
      </div>
    </div>
  </dialog>

  <dialog id="maker" class="sheet" aria-labelledby="makerTitle">
    <form id="makerForm" novalidate>
      <p class="eyebrow">make one for someone</p>
      <h2 id="makerTitle" class="sheet-title">Who's it for?</h2>
      <label class="field">
        <span class="label">Their name</span>
        <input id="makerName" type="text" maxlength="20" required autocomplete="off">
      </label>
      <label class="field">
        <span class="label">Your note <small>(optional)</small></span>
        <textarea id="makerMsg" maxlength="160" rows="3" placeholder="A kind word, a wish, a little advice…"></textarea>
      </label>
      <label class="field">
        <span class="label">From <small>(your name, optional)</small></span>
        <input id="makerFrom" type="text" maxlength="20" autocomplete="off">
      </label>
      <p id="makerError" class="error" role="alert" hidden>Add their name first</p>
      <div class="actions">
        <button class="btn btn-ghost" type="button" data-close>Cancel</button>
        <button class="btn" type="submit">Share the link</button>
      </div>
    </form>
  </dialog>

  <button id="music" class="music" type="button" aria-pressed="false" hidden>
    <span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>
    <span class="music-title"><?= $e(SONG_TITLE) ?></span>
    <span class="sr-only">Toggle music</span>
  </button>
  <div id="toast" class="toast" role="status" hidden></div>

  <?php if ($hasSong): ?>
    <audio id="song" src="<?= $e(SONG_FILE) ?>" preload="auto" loop></audio>
  <?php endif; ?>
  <script src="assets/js/app.js?v=5" defer></script>
</body>
</html>
