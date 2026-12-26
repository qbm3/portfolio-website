# chukkaemmanuel portfolio

A static site. Words and pictures live in `content/`, and `build.mjs` turns them into the pages.

## Change something

1. Edit a file in `content/`:
   - `site.json`: name, opening sentence, email, social links, CV
   - `about.json`: About page text, portrait and the moving photos
   - `gallery.json`: gallery pictures and their categories (a category with no pictures stays hidden)
   - `projects/<name>.json`: one file per project
2. Put new pictures in `assets/img/` (WebP, PNG or JPEG).
3. Run `node build.mjs` (Node 20 or newer, nothing to install), then commit everything.

Pages such as `index.html`, `gallery/`, `about/` and `work/` are made by the build. Don't edit them by hand.

To see the site on your computer, run `npx serve` in this folder.

## Add a project

Copy a file in `content/projects/`, give it a short lowercase name, and fill it in. `order` sets its place. `video` is a short film of the site scrolling (MP4, 1280 by 800, about 10 seconds, no sound) in `assets/video/`, and `poster` is its first frame as a picture. `images` are the still pictures further down the project page. A project with `"comingSoon": true` shows as a placeholder card.

## Credits

- Neue Montreal by Pangram Pangram, free for personal and portfolio use
- Google Sans Code by Google, SIL Open Font License
- [GSAP](https://gsap.com), [Lenis](https://lenis.dev) and [OGL](https://github.com/oframe/ogl)
- About page photos belong to Shalom. One match photo is by Narcissus Studio (credited in the picture)
