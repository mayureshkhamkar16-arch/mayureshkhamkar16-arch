# Bloom 🌸

Asks for a name, then grows a garden and knits a sweater with that name on it, with a song playing.

## Deploy on Hostinger
1. hPanel → File Manager → `public_html` (or a subfolder like `public_html/bloom`).
2. Upload everything in this folder (including `.htaccess`).
3. Upload your song as `assets/audio/song.mp3`. To use another file name or title, edit the two lines at the top of `index.php`.
4. Open `https://yourdomain.com/?name=Her%20Name`. She sees "Hey Her Name, it's ready for you". Tapping the button starts the song.

Needs PHP 8.0+. There's no database and nothing to build.
