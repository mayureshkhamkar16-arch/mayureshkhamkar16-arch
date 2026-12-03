<?php
declare(strict_types=1);

// ---- Config: change these two lines only ----
const SONG_FILE  = 'assets/audio/song.mp3';   // upload your "3rd of December" mp3 here
const SONG_TITLE = '3rd of December';
// ---------------------------------------------

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');
header("Content-Security-Policy: default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; media-src 'self'; script-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");

/** Keep letters (any script), marks, spaces, dot, apostrophe, hyphen. Max 20 chars. */
function clean_name(string $raw): string
{
    $name = preg_replace("/[^\p{L}\p{M}\s.'\-]/u", '', $raw) ?? '';
    $name = trim(preg_replace('/\s+/u', ' ', $name) ?? '');
    return mb_substr($name, 0, 20);
}

$name   = clean_name((string)($_GET['name'] ?? ''));
$e      = static fn(string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
$title  = $name !== '' ? "A little something for {$name} ✿" : 'A little something for you ✿';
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
  <link rel="stylesheet" href="assets/css/style.css?v=1">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🌸</text></svg>">
</head>
<body data-name="<?= $e($name) ?>">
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
      <p id="nameError" class="error" role="alert" hidden>Just your name, pretty please ✿</p>
      <button class="btn" type="submit">
        <span>Open it</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-4.4-9.3-8.9C1 8.7 3.2 5 6.7 5c2 0 3.3 1 5.3 3 2-2 3.3-3 5.3-3 3.5 0 5.7 3.7 4 7.1C19 16.6 12 21 12 21z"/></svg>
      </button>
      <p class="hint">sound on 🎧</p>
    </form>
  </main>

  <!-- Step 2: the gift builds itself -->
  <section id="gift" class="gift" hidden aria-live="polite">
    <h2 class="for-name"><span class="for">for</span> <span id="giftName" class="script"></span></h2>
    <div class="stage">
      <svg id="garden" class="garden" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMax meet" aria-hidden="true"></svg>
      <canvas id="sweater" class="sweater" role="img" aria-label="A hand-knit sweater with your name on it"></canvas>
    </div>
    <p id="note" class="note">tap anywhere for a little magic</p>
    <div class="actions">
      <button id="again" class="btn btn-ghost" type="button">Try another name</button>
      <button id="share" class="btn" type="button">Send it to someone</button>
    </div>
  </section>

  <button id="music" class="music" type="button" aria-pressed="false" hidden>
    <span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>
    <span class="music-title"><?= $e(SONG_TITLE) ?></span>
    <span class="sr-only">Toggle music</span>
  </button>
  <div id="toast" class="toast" role="status" hidden></div>

  <?php if ($hasSong): ?>
    <audio id="song" src="<?= $e(SONG_FILE) ?>" preload="auto" loop></audio>
  <?php endif; ?>
  <script src="assets/js/app.js?v=1" defer></script>
</body>
</html>
