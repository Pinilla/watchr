# Watchr

Two people swipe on movies and TV shows, each on their own phone, whenever they like. A title they both say yes to lands on a shared list of matches.

## Set it up with Claude

Install [Claude Code](https://claude.com/claude-code), open it in an empty folder, and paste this prompt. On Windows, run Claude Code inside WSL.

```text
Set up watchr from https://github.com/Pinilla/watchr on this computer for me.
Read its README first. Ask me when a step needs a choice, and ask before you
install system software, change the firewall or use sudo.

1. Check that git and Node 24 or later are installed. If not, help me install them. Clone the repo.
2. Run `npm install`, then `npm test`. Stop and tell me if a test fails. Offer to run `npm run sample` so I can try it with made-up titles first.
3. Walk me through getting a free API Read Access Token from themoviedb.org. Have me put it in a file named `.env` myself as `TMDB_TOKEN=...`, so it stays out of this chat. Check that git ignores the file, and add it to `.git/info/exclude` if it doesn't.
4. Ask me for a username for each person. Give me this command to run myself for each one: `read -rs P && echo "$P" | node src/add-user.ts <username>; unset P`. Then start the app with `node --env-file=.env src/server.ts`.
5. Check that http://127.0.0.1:3600 answers, and have me open it. Set PORT if something else uses 3600.
6. Ask how I want to open it, and set up only that:
   - Only on this computer. This already works.
   - From other devices on my home network. Set HOST=0.0.0.0, allow the port in the firewall for the local network only, and give me the address to open.
   - From anywhere. Keep HOST=127.0.0.1 and put a reverse proxy with HTTPS in front, on a domain I own. deploy/ has an example systemd unit and nginx block. Replace the example.com names, the certificate paths and the path to Node.
7. Ask if it should start when the computer starts, and set that up if I say yes.
8. Finish by telling me the address, how to stop, start and update it, and what to back up.

Things to know:
- A match needs a yes from every account, so only add people who will swipe.
- Ask for a few movies and shows we both like, and write them to starters.json in the data folder as the "Running" section shows. They set the first cards.
- Titles take a few minutes to load after the first start.
- What to back up: the `data` folder, or wherever WATCHR_DATA points.
```

## Swiping

Swipe right or press Yes to want a title, left or No to pass. On a computer, the left and right arrow keys do the same. "Seen it" asks whether you liked it and takes the title out of your cards. Undo brings back the last card, and can be pressed again for the one before it. Tap a description to read all of it. The IMDb rating links to the title's IMDb page.

A show's card says "canceled", "ended", "still going" or "Complete miniseries", from TMDB's status for it. TMDB doesn't say whether a canceled show wraps up its story, and it files a few canceled shows as ended.

A match needs a yes from every account. The person who swipes second sees it at once, and the other gets a badge on "Matches". On the matches page, "We watched it" asks for a rating and moves the title to Watched.

## Which cards come first

`src/deck.ts` orders the cards from:

- titles TMDB lists as similar to ones you liked or want
- genres and themes shared with those titles, minus the ones shared with titles you passed on or disliked
- the IMDb rating, or TMDB's if IMDb has none
- a small step down for movies over 2 hours 10 minutes

Every third card is one the other person already said yes to, without saying so. A card never shows a title that's unreleased, already swiped, in `watched.json`, or tagged on TMDB with a word such as gore, slasher or zombie. People add those tags by hand, so an untagged gory title can get through.

Until there are enough swipes to go on, `starters.json` sets the taste.

## Titles

Titles, descriptions, actors and posters come from [TMDB](https://www.themoviedb.org), and ratings from IMDb's [free data files](https://datasets.imdbws.com). This product uses the TMDB API but is not endorsed or certified by TMDB. Information courtesy of IMDb (https://www.imdb.com). Used with permission.

The app looks for more titles at startup, every hour and after swipes: everything similar to a title someone wants, then TMDB's best rated when someone has fewer than 60 cards left. It fetches a title again after 150 days, since TMDB allows six months of storage, or after 14 days for a show that's still going, and downloads the ratings file again after 7 days.

## Accounts

Each person logs in with a username and password. Passwords are stored as scrypt hashes. To add a person or change a password, pipe the password into the script, then restart the app:

```sh
echo 'their password' | WATCHR_DATA=./data node src/add-user.ts <username>
```

## Running

Node 24 runs the TypeScript directly. The app has no runtime dependencies. oxlint and Prettier are dev dependencies for formatting only.

```sh
npm run sample   # made-up titles and two accounts, no TMDB token needed
npm start
npm test
npm run format
```

| Variable       | Meaning                                          |
| -------------- | ------------------------------------------------ |
| `TMDB_TOKEN`   | TMDB's API Read Access Token. No titles load without it |
| `WATCHR_DATA`  | Data folder, default `./data`                    |
| `PORT`, `HOST` | Default `3600` on `127.0.0.1`                    |

You can put two files in the data folder:

- `starters.json`, a list such as `[{ "kind": "tv", "name": "Dark", "year": 2017 }]`. Kind is `movie` or `tv`.
- `watched.json`, titles to leave out, as `{ "movies": [{ "tmdb": "329865" }], "shows": [{ "imdb": "tt5753856", "tvdb": "334824" }] }`. The app reads it again when it changes.

The app writes the rest: `users.json`, `secret` (signs login cookies), `swipes.json`, `last-looks.json` (when each person last opened the matches), `titles.json`, `starter-keys.json`, `well-rated.json` and `imdb-ratings.tsv.gz`. `node src/list-ratings.ts` prints every swipe and rating by name.

`deploy/` has an example systemd unit, nginx block and deploy script for a Linux server. They expect Node in `/opt/node`, the app in `/opt/watchr` and a system user named `watchr`.
