# spamdizzle

[Deutsch](README.md)

A self-learning spam filter for IMAP mailboxes. It runs on your NAS or workstation, not on the mail server, as a
[container](#with-docker) or directly with Python 3.8 or later. It needs no database server and no extra packages.
It uses about 100 MB of memory, so a Raspberry Pi from model 3 on should do as well, but nobody has tried that yet.

| Plain (the default) | With Dieter (`--morespam`) |
|---|---|
| ![The overview in the plain look](docs/overview-serious.png) | ![The same overview with Dieter the tin: 109 of 534 emails gobbled up, below it every email as a symbol sorted by its spam score](docs/overview.png) |

Both looks do the same thing; you switch between them in the settings. The emails in the pictures are made up.
The built-in game also runs [in your browser, with nothing to install](https://gegenschuss.github.io/spamdizzle/).

- **Learns from your folders** what is spam and what isn't. There are no built-in rules.
- **Correcting means moving:** drag an email into the spam folder, or from there back to the inbox.
- **Web interface** with an overview, the reasons behind every decision, mailboxes and settings, on your phone too.
  In English, German, Spanish, French and Portuguese.
- **Never deletes your mail.** Spam goes to the spam folder, and only once you end trial mode.
- **Reacts at once:** the server announces new mail via IDLE.
- **Several machines** may filter the same mailbox at the same time.
- **Protects contacts:** anyone you have written to, or who is in your [address book](#address-book), does not end up in
  spam unless the sender is proven to be fake. Set `auth_server` for this if `check` recommends a value. The protection
  ends once you have dragged more of that contact's emails into the spam folder than you kept after reading, or
  immediately with `block`.
- **Warns about lookalikes:** an email from `rnueller.example`, when you only know `mueller.example`, counts as unsure. In a test with
  imitated senders, 390 of 431 were spotted, with no false alarm among 522 genuine emails.
- **Remembers senders:** if someone has sent you wanted mail and never spam, their mail stays in the inbox, provided the
  server confirms the sender is genuine. If the content is almost certainly spam (0.99 or more), it takes two wanted
  emails. Dragging one email from that sender into the spam folder ends this, merely deleting it does not.
- **Stays private:** the filter talks to your mail server only. An address book and outage alerts via ntfy are added only if you
  switch them on. No cloud, no statistics, no update check. More under [Security](#security-in-brief).

The web interface, the commands and the log speak five languages. The comments in the code are in German.

Contents: [Setup](#setup) · [Security](#security-in-brief) · [Web interface](#web-interface) · [Address book](#address-book) · [Commands](#commands) ·
[What it learns from](#what-it-learns-from) · [Importing mail](#importing-mail-to-start-with) ·
[Several mailboxes](#several-mailboxes-one-filter) · [Several machines](#several-machines-one-mailbox) ·
[Moving](#moving-to-another-machine) · [Uninstalling](#uninstalling) · [Limits](#limits) · [Alternatives](#alternatives) ·
[Accuracy](#accuracy) · [Internals](#internals) · [License](#license)

## How it works

1. Fetch a new, unread email, unless one of the machines has already judged it.
2. If the sender is in `block`, it is spam. If the sender is in `allow`, is a contact, or is a known sender verified as genuine,
   the email stays. If an email from a known sender clearly looks like spam all the same, it counts as unsure. A single address in
   `allow` beats its domain in `block`. The filter hardly ever blocks anyone by itself: only if this very address has sent spam at
   least twice, verified as genuine and sorted or confirmed by you or your provider, and never anything wanted, is a faint
   suspicion enough. To be sure of never hearing from someone again, add them to `block`.
3. Otherwise a score from 0 to 1 decides. Three methods contribute to it: a support vector machine over all words and
   features, a comparison with the most similar emails learned so far, and classic word statistics:

| Score | Result |
| --- | --- |
| 0.9 or more (`spam_threshold`) | goes to the spam folder |
| 0.5 or more (`unsure_threshold`) | stays in the inbox, counts as unsure and waits for you in the web interface |
| below that | stays in the inbox |

If you would rather have fewer borderline emails in the inbox, give a mailbox an extra folder (`maybe_folder`, in the web
interface “Set aside unsure mail”). Unsure emails go there, provided nothing wanted has ever come from the sender's domain. In
the eleven-month test described below, only 8 instead of 16 out of 100 spam emails still reached the inbox. The folder held
95 spam emails and 15 wanted ones, so you do have to look inside. That is why it is off by default. It needs a server that
stores custom flags (IMAP keywords).

Wanted newsletters can have a folder of their own as well (`news_folder`). It takes everything that can be unsubscribed from
and is not an invoice, appointment, code or reply and does not come from a contact. If something is in the wrong place, drag it
to the right folder: from then on, this applies to that sender, on both machines. The filter learns from the folder as it does
from the inbox, that is, only once an email has been read. This folder needs a server that stores custom flags, too.

If mail arrives within an hour from 25 or more domains that have never sent anything wanted, it is probably a mail bomb:
fraudsters sign an address up for hundreds of mailing lists so that a single email gets lost. The filter then warns you
in the overview and, if you like, with a message. While it lasts, mail from strangers counts as unsure, except when the
subject is about money, orders or passwords. In three years of real mail, never more than nine strangers wrote within an
hour, spam included. For a mailbox that always gets mail from many strangers, the threshold is four times the usual
number.

If the filter was undecided about an email and learns something similar as spam later on, it judges the email again as long as
it is unread. The bar is higher then, 0.95 instead of 0.9. That is how it also catches the first emails of a wave.
For the extra folder this works both ways: if an email no longer looks suspicious, it goes back to the inbox. After three days
that was true of 9 of the 15 wanted emails in the test, and of one spam email.

Filtering only starts once 100 spam emails (`min_trained`) and 100 wanted ones from the mailbox in question
have been learned. A mailbox you add later therefore waits until the filter knows it.

## Setup

There are two ways, and both can do the same: [with Docker](#with-docker), the easier one on a NAS, or [without](#without-docker),
which only takes Python. Either way the filter starts in trial mode and changes nothing in your mailbox until you switch it to
“Active”.

### With Docker

The filter runs sealed off: without root, unable to change its own program, and all it sees of the machine is a single volume named
`spamdizzle`. That holds the settings, the passwords and everything it has learned.

**Synology (DSM 7.2 or later), no command line needed:**

1. Download [compose.yaml](compose.yaml). You can change language, time zone and port in it, but you don't have to.
2. In Container Manager, under Project, click “Create”, choose a name and an empty folder, and upload the file.
3. Once the container is running, its log shows the password. Open `http://NAS:8377/` in your browser, sign in, add your mailboxes
   and watch for a few days.

**Anywhere else:** in the folder with `compose.yaml`

```sh
docker compose up -d
docker logs spamdizzle                       # shows the password on the first start
docker exec spamdizzle spamdizzle status     # this is how all the commands below work
```

- **Build it yourself:** if the whole project is next to `compose.yaml` (on GitHub “Code > Download ZIP”), Docker builds the image
  from it when it finds no ready-made one. On a Synology, choose that folder.
- **Who can reach it:** port 8377 is open to your whole home network, protected by the password but not encrypted. With
  `"127.0.0.1:8377:8377"` under `ports` it only answers on the machine itself, for example behind DSM's reverse proxy.
- **Updating:** `docker compose pull && docker compose up -d`, or `docker compose up -d --build` if you build it yourself. Settings and
  learned data are kept.
- **Moving from an installation without Docker:** there, run `spamdizzle export --with-passwords move.zip`, stop the old filter (both
  want port 8377), start the container and load the file in the settings. Mailboxes, passwords and learned data are then in place.
  Finally switch to “Active” and delete the file.
- **Getting rid of it:** `docker compose down -v`, or delete the project and then the volume `spamdizzle` in Container Manager. Settings
  and learned data go with the volume, your emails don't.

### Without Docker

You need Linux, macOS or Synology DSM 7, plus Python 3.8 or later with SQLite 3.24 or later (included in DSM 7). Git is
convenient but not required. On Windows it only works with Docker, which has not been
tried there yet.

The install script only writes to your home directory: the program to `~/.local/share/spamdizzle`, a link to it in `~/.local/bin`,
the configuration to `~/.config/spamdizzle` and, with systemd, a service for your user. It needs no root, downloads nothing and
starts nothing the first time. How to remove it all again is under [Uninstalling](#uninstalling).

**Preparing a Synology:** switch on the SSH service under Control Panel > Terminal & SNMP and the user home service under Control
Panel > User & Group > Advanced, and install “Git Server” from the Package Center. Then, from your own computer,
`ssh YOUR-NAME@NAS`. DSM only lets accounts of the “administrators” group in via SSH; root is not needed. It works without Git
too: on GitHub choose “Code > Download ZIP”, unpack it on the NAS and run `sh deploy/install.sh` there.

On each machine, as a normal user (not root):

1. Fetch and install it. At the end you see the address and password of the web interface:
   ```sh
   git clone https://github.com/Gegenschuss/spamdizzle.git
   cd spamdizzle
   deploy/install.sh              # --morespam: colourful, with Dieter and a game, --lang en: fix the language
   ```
2. Start the filter:
   - **Workstation:** `systemctl --user enable --now spamdizzle`, plus `loginctl enable-linger` so that it runs without
     anyone being logged in. Log: `journalctl --user -u spamdizzle`.
   - **Synology:** create a task in the DSM Task Scheduler; `install.sh` shows the values. It begins at the next
     quarter of an hour. Clicking “Run” yourself only helps for a moment: while that run lasts, DSM skips the next scheduled
     start, and the filter is then missing for a few minutes. The task starts it every 15 minutes for 895 seconds. That way it comes back by itself after a restart, a crash or a DSM update, and DSM reports
     problems by email, the same one once a day at most. During the handover it is away for a few seconds.
     Log: `~/.local/state/spamdizzle/filter.log`, four files of 1 MB at most.
   - **Without systemd:** `spamdizzle run`, or `spamdizzle run --for 895` from cron every 15 minutes.
3. Add your mailboxes in the web interface. It checks the connection and shows what the filter will learn from.
   If the filter runs on a NAS, the address shown, `127.0.0.1`, only answers there. With Tailscale on the NAS, open
   `http://NAS:8377/` on your own computer. On the home network, run `~/.local/bin/spamdizzle listen 192.168.1.20` on the NAS,
   with its own address, then open `http://192.168.1.20:8377/`. There is more under [Web interface](#web-interface).
4. Leave it in trial mode for a few days. The mailbox is not changed during that time, and the overview shows what the filter
   would have filtered out. If you are happy with it, switch from “Trial mode” to “Active” at the top right (with Dieter,
   from “Just sniff” to “Eat”). Spam it has found so far that is still unread is moved right away.

It works without a browser too: edit `~/.config/spamdizzle/config.ini`, then run `check`, `learn` and `evaluate`, none of
which change anything in the mailbox. After trial mode, set `active = yes`.

Changes take effect immediately when made in the web interface, and after about ten seconds when the file was edited by
hand. If it contains a mistake, the filter keeps running with the old values and says so.
At startup there are no old values: it does not start then, and systemd does not try again either. `spamdizzle status` names
the mistake; afterwards run `systemctl --user restart spamdizzle`.
On a Synology it starts anew every 15 minutes. A mistake in the file therefore stops it by then at the latest, web interface
included, and once corrected it is back at the next quarter of an hour. `filter.log` names the reason too.

To update, run `git pull` (without Git: download and unpack the ZIP again), then `deploy/install.sh` again. Configuration and learned data are kept. [CHANGELOG.md](CHANGELOG.md) lists what is new. If the new version evaluates emails
differently, `status` and the log say so: it learns the folders again and keeps what is no longer there. Repeat an import
with `import --replace` in that case. You can also go back to an older version. If it doesn't know one of your settings yet, it
names it when starting, and you have to take it out of the configuration.

## Security in brief

- **Where the passwords are:** in plain text in `~/.config/spamdizzle/config.ini`. Only the user running the filter (and root) may
  read that file. If others can read it, the filter refuses to start. If you would rather keep the password in a keyring, enter a
  command that prints it instead of `password`: `password_command = secret-tool lookup service spamdizzle`.
- **What the filter may do in the mailbox:** anything your mail app may do, because IMAP has no half permissions. What it does: read
  emails, flag them (`sf-…`) and move them between the inbox, the spam folder and the folders you name. It sends nothing. If you
  ask it to, it puts a weekly report or an outage alert into the inbox, and deletes the duplicate of these emails of its own if
  two machines were at it at the same time. It does not delete your mail.
- **What goes out:** the connection to the mail server, always encrypted and with the certificate checked. Only if you switch it on:
  reading the address book once a day, and outage alerts via ntfy with the name of the mailbox and the machine. Nothing else.
- **What the install script does:** it copies the program to `~/.local/share/spamdizzle`, creates the configuration and, with
  systemd, sets up a service for your user. No root, no sudo, nothing fetched from the internet.
- **The web interface** only answers on the machine itself at first. Its password is in the configuration too. It never shows
  credentials, and it only accepts a different mail server together with the password entered again.
- **Found a hole?** Please report it privately, see [SECURITY.md](SECURITY.md).

## Web interface

The default is **serious mode**: plain, no jokes. If that is too serious for you, bring in Dieter, a tin of luncheon meat that eats
spam, comments on the situation and doesn't mind being poked. What the filter actually did is still stated next to it in plain
words. Switch at any time in the settings, or right at installation with `deploy/install.sh --morespam`; with Docker, use
`MORESPAM` in `compose.yaml`.

![The dressing room: Dieter in a top hat and cape in front of the mirror, next to the hat shelf, with padlocks on what is yet to be earned](docs/wardrobe.png)

- **Overview:** every email of the last 30 days between wanted (letter), unsure (egg) and spam (meat), plus mail per day,
  the state of the mailboxes and where the spam comes from.
- **Emails:** list and search, with the reasons in words. “Spam” and “Wanted” move the email in the mailbox, and both machines
  learn from it. The arrow keys, `S` and `W` make it faster. If a learned email does not fit its kind, the filter asks about
  it under “Doubts” (with Dieter: “Tummy rumbles”). That is how you find what your provider or an earlier filter sorted wrongly.
  “Check an email” (with Dieter: “Sniff test”) judges a single email you drop in, without keeping it.
- **Mailboxes:** add, check, change, rename, remove. The switch keeps a single one in trial mode. If you like, a weekly report is
  waiting in that inbox every Monday from seven o'clock, provided the filter is active there: figures and the closest calls.
  Nothing is sent for this: the filter puts the email there itself, and only once, even with two machines.
- **Settings:** strictness, with a preview of what it would have changed for your recent mail, block and allow lists,
  timing, colour (seven suggestions or your own; light, dark or like the device), language, address book, moving, legal notice.
  If you like, you get a message when a mailbox is down for more than three hours: as an email in another mailbox, or on your
  phone via [ntfy](https://ntfy.sh). It contains the reason and the names of the mailbox and the
  machine, nothing from your emails.
- **Help, privacy, legal notice:** how everything works, what is stored and who runs this installation. These three pages are
  available without signing in.

The interface is only accessible with a password, loads nothing from the internet and never shows stored passwords.
You set a new password in the settings or, if you have forgotten it, with `spamdizzle password`. Without a password in the
configuration it does not start.

At first it only answers on the machine itself, at `http://127.0.0.1:8377/`. From other devices:

- **SSH to a workstation:** `ssh -L 8377:127.0.0.1:8377 COMPUTER`, then open the same address. This does not work on a Synology,
  because DSM forbids such forwarding by default.
- **Tailscale on a Synology:** works without any setup, `http://NAS:8377/`. The package passes requests from the tailnet on
  to the machine itself, so the interface is visible to all devices in the tailnet there, with a password of course.
  If nothing answers, Tailscale has its own network device there: run `spamdizzle listen` with the Tailscale address of the NAS.
- **Tailscale on a workstation:** `spamdizzle listen $(tailscale ip -4)`, the connection is encrypted. Or
  `tailscale serve --bg 8377`, then via HTTPS.
- **Synology:** Control Panel > Login Portal > Advanced > Reverse Proxy, source HTTPS, destination `http://localhost:8377`.
- **On the home network:** `spamdizzle listen 192.168.1.20` with the address of the machine. The password then travels unencrypted.
  `spamdizzle listen 127.0.0.1` takes it back.

On a phone you can add it to the home screen; it then opens like an app.

Do not make it reachable from the internet: anyone with the password can see the senders and subjects of your mail. For other
people's mailboxes this can be restricted, see [below](#mailboxes-of-family-and-colleagues).

### Dressing room, medals and Tin Frenzy

All of this comes with Dieter only, not in serious mode.

The first time it starts, the tin's name is drawn at random, separately for everyone with a password of their own: Klaus, Helga,
Rainer, whoever happens to be free. In the **dressing room** you change everything, from the name down to the socks: Klaus
with a feather boa, Helga with a full beard. You can keep your own costumes and pass them on as a short text, and the photo
studio turns the result into a picture (PNG up to 2048 pixels, or SVG), for example as an avatar. The tin never changes clothes by
itself. Only on a few special days, such as Christmas or Halloween, does it get a matching hat on top, and only if its head is bare.

![The medals: tin lids on colourful ribbons, the missing ones as dashed outlines](docs/medals.png)

The wardrobe has to be earned: each of the 20 **medals** brings a costume and new pieces, presented with confetti
made of shredded spam. Only what the filter really did counts, from the first spam eaten to 10,000 good emails let through. The
hardest one takes all the others plus a thousand working days.

[![The game Tin Frenzy: a tray of luncheon meat, crowns, pumps, casino chips and phishing fish, with magic commands and a terminal beside it](docs/tin-frenzy.png)](https://gegenschuss.github.io/spamdizzle/)

**[Play Tin Frenzy in your browser](https://gegenschuss.github.io/spamdizzle/)**, with nothing to install and no account. Your game is saved in the browser.

For a break there is **Tin Frenzy**: three games in the belly of a tin, built from everything that turns up in spam. There is no
play button, just a sign on the tin saying "Keep hands out of mouth!". Every chapter has a game of its own, a drawn world map
of its own that you can drag and zoom, and 36 levels. Start with whichever you like:

- **The Spam Sea: Triple Treat.** Line up three of a kind and away they go. Spam emails, chain letters and aspic get in the way.
  You tell Dieter which kind is spam, and after a few rows Dieter eats it without being asked. Sometimes Grandma's letter goes too.
- **Cliché Springs: Meat Inspection.** Here you are the filter. The mail arrives on a conveyor belt: spam gets eaten, Grandma's
  letter goes through. There are standing orders too, and they keep changing.
- **Digestion: Meatball Cannon.** Aim, fire, clear the board. Whatever one meatball hits turns into a subject line all by itself.
  If it is about to miss, a well-timed burp helps.

![The first world map: islands, a lighthouse, an iceberg and a volcano in the Spam Sea, with the levels as stops in between](docs/world-map.png)

Once you have finished twelve levels, there is also a dish of the day: one round from one of the three games, the same
for everyone, light on Mondays and tough on Sundays. Only the first plate counts, and you can pass the result on to show
off.

Finish a chapter and you can go on playing its game endlessly. After the first and then every third round the canteen opens there: pick one of
two side dishes, and it helps you until the run is over. Finish all three chapters and **The Big Mash** is served: Click
Fraud, one single level with twelve spam companies that you click into bankruptcy one after the other. Soon Grandma, interns
and a whole data centre are clicking along. The business is yours to keep: it goes on working while you are away, and by the
end there is a ridiculous amount going on. Between the levels, a tin, a letterbox and a prince with money troubles go
looking for whoever is really sending all that spam. None of the three sees the answer coming.

The magic commands have names like EXPUNGE and SEARCH, but they don't actually run anywhere and touch no mailbox. Before every
spell comes one of fifty mini-games, three seconds long, playable with mouse, finger or keyboard. How it goes decides how strong
the spell is. Every boss gets its final blow in a mini-game of its own, too: the modem loses its plugs, and the Viking
choir gets its mouths stuffed in time to the beat. Every real spam email the filter eats brings fresh supplies.

The games adapt to you, as many such games do, except that these admit it: in Triple Treat a pointer shows whether it is
currently cheating for you or against you. It all comes with everything else mobile games like to throw in: winning streak, prize wheel,
piggy bank, monthly pass, surprise tins, holidays and an advert whose X runs away. Here none of it costs anything, nobody has
to wait, the shop only pretends to take money, and the prize wheel tells you itself that it is rigged.

Every login has three saved games. They live on the server, so you can carry on where you left off on any device. If you like,
you can compare your high score with the other logins on the same machine. The game runs in the browser only: if it gets stuck,
the filter keeps working. If you just want the tin, turn the game off in the settings.

![The finale: hundreds of helpers clicking an unsubscribe button, a black hole eating the mail, and below them the shelf with Grandma, interns, a bot farm and a time machine](docs/click-fraud.png)

![A scene from the story: Dieter and a fish wearing a headset who says: To confirm, simply click on this hook](docs/story.png)

## Address book

In the settings you can subscribe to an address book via CardDAV. Anyone in it counts as a contact, even if you have never
written to them. The filter syncs once a day, read-only, and remembers nothing but the email addresses. If the server is down,
the last synced version stays in use.

| Provider | Address | Password |
| --- | --- | --- |
| Synology Contacts | shown there under “CardDAV account” | that of the DSM account |
| iCloud | `contacts.icloud.com` | app-specific, created at account.apple.com |
| Nextcloud | that of the server | app password from the security settings |

Google requires its own app sign-in for address books, which is not supported here. Encryption is mandatory unless the server
runs on the same machine (`http://localhost:...`). For a self-signed certificate, set `ca_file` in the section
`[addressbook:NAME]` of the configuration.

## Commands

| Command | Purpose |
| --- | --- |
| `check` | show the connection, folders and capabilities of the server |
| `learn` | learn from the folders once |
| `evaluate` | test run on the more recent part of your own mail: detected spam and false alarms for each threshold |
| `run` | continuous operation with the web interface: filter and keep learning (`--once` one pass, `--for S` stop after S seconds) |
| `status` | what has been learned, and the latest decisions |
| `explain NO` | give the reasons for a decision from `status`, or for an `.eml` file |
| `password` | set and show a new password for the web interface |
| `listen ADDRESS` | set which address of the machine the [web interface](#web-interface) answers on |
| `export FILE` | write everything learned and the settings to a file, for [moving](#moving-to-another-machine) |
| `restore FILE` | load such a file here |
| `import` | learn raw emails to start with (`--spam PATH --ham PATH`), plus known senders (`--senders FILE`) |

If the terminal can't find `spamdizzle`, it is at `~/.local/bin/spamdizzle`. `--account NAME` limits `check`, `learn`, `evaluate`
and `explain` to one mailbox. `evaluate --max N` uses fewer or more emails, `status --last N` shows more decisions, and `explain -`
reads the email from standard input. `-v` (log wanted mail, too), `--log FILE`, `--config` and `--state` go before the
command. `spamdizzle COMMAND --help` explains the rest.

## What it learns from

| Folder | counts as |
| --- | --- |
| Spam folder, put there by you or your provider | spam, at once |
| Spam folder, put there by the filter | spam, after `confirm_days` without objection at the earliest. It does not count against the sender, and anything new only counts once it has also come from a second domain. If someone confirms it, even later, all of it counts |
| Inbox or `news_folder`, read for `ham_days` | wanted |
| Archive and your own `ham_folders` | wanted |
| Inbox, taken back from the spam folder or `maybe_folder` | wanted, at once |
| `maybe_folder` | nothing, until you drag the email to the inbox or the spam folder |

Corrections in the web interface are learned immediately, those made in a mail app usually within a minute, at the latest after 15 minutes.

Five things keep the learned data clean:

- **Drag missed spam into the spam folder**, or delete it. If it stays in the inbox after being read, it counts as wanted
  after `ham_days`.
- **Look into the spam folder once a week.** What the filter moved there and nobody takes back is learned as spam after
  `confirm_days`. If you take it back later, the filter relearns.
- **List your filing folders.** The filter never gets to know newsletters, receipts and notifications that you delete after
  reading or file elsewhere, and easily takes them for advertising. `check` names the folders it does not use: if a folder
  holds only wanted mail, add its name to `ham_folders`. In trial mode, `status` shows what would have been moved.
- **Turn off the spam filter in your mail app**, such as the junk filter in Apple Mail or Thunderbird. The filter takes
  whatever they move for your decision and learns it at once, including their mistakes.
- **Don't mark newsletters as spam if you buy from that shop.** The filter remembers the sender, too. In a test with real mail,
  49 of 63 order and service emails (picked by subject) from the same address then ended up as spam, and still 7 of 23 when it already knew two of
  them. Unsubscribe instead, or turn on the newsletter folder (`news_folder`).

## Importing mail to start with

`import` reads folders with `.eml` or `.emlx` files, Maildir and mbox, including mailboxes exported from Apple Mail.
Duplicate, contradictory and empty emails are dropped, `--dry-run` only counts. The import is kept in a layer of its own and
can be exchanged with `--replace` without losing what the filter learned by itself. It is needed once on each machine.

`--senders` takes a text file with one address per line: senders that were wanted in the past. Whatever was learned about
them from emails takes precedence.

```sh
spamdizzle import --spam privat/spam --ham privat/wanted --senders privat/senders.txt
```

The folder `privat` is meant for your own emails; Git ignores it.

**Make sure the emails are sorted correctly.** A few in the wrong pile are enough to halve detection. The filter looks for them itself
and asks in the web interface, the most conspicuous first. In tests with one per cent of the emails deliberately swapped,
89 to 93% of those were among the first 60 questions.

**Switching from another filter:** what you need are the emails themselves, one folder for each kind. Exports that contain only
word counts cannot be used.

## Several mailboxes, one filter

All mailboxes run in one process, each with its own connection: if one fails, the others keep running. They learn together, and
contacts and known senders apply everywhere. Measured on four weeks of real mail:

| Mailbox | together: detected, wrong | separate: detected, wrong |
| --- | --- | --- |
| large, lots of spam | 253 of 264, 0 of 295 | 244 of 264, 1 of 295 |
| medium, little learned | 76 of 93, 1 of 128 | 74 of 93, 2 of 128 |
| small | 12 of 17, 0 of 186 | 8 of 17, 0 of 186 |

So learning together finds more spam in every mailbox, with fewer mistakes. If you want to keep mailboxes separate anyway,
start the filter a second time with `--config` and `--state`.

### Mailboxes of family and colleagues

So that you don't see other people's mail when you filter for them, there are two settings per mailbox:

- **Belongs to someone else** (`private = yes`): the web interface shows only figures for it. Senders and subjects of wanted
  mail are not logged, not even by the system, and what is already there is deleted. The filter still learns from them: whoever has
  the database or a transfer file could piece both together again from the clues.
- **Separate login** (`web_password`): a second password for the same address. It shows only this mailbox, and emails can be marked
  as spam or wanted there. Everything else stays hidden. The password is shown once.

This applies per machine, so set it on both. Technically, whoever runs the machine can always get into the mailboxes, because
their passwords are stored there. The privacy page of the web interface has more on this.

## Several machines, one mailbox

Each machine has its own learned data but learns from the same folders. What has been judged is recorded on the email as an
IMAP keyword (`sf-ham`, `sf-unsure`, `sf-claim`, `sf-spam`, `sf-maybe`, `sf-news`) and applies to all of them. Before moving an email, a machine
reserves it so that it doesn't end up in the spam folder twice. `status` then shows “other machine” on the
other one. The exact interplay is described at the top of `spamdizzle/engine.py`.

If a machine joins later, give it what has been learned by [moving](#moving-to-another-machine) it. From the folders alone it learns
less if it was almost only the filter that filled the spam folder, because the filter only half trusts its own finds. In a test with
1,749 spam emails it then recognised 371 of 570 new ones. If 30% of them had been sorted by hand, it was 401, and with all of
them 417. The same applies if the learned data is lost and there is no backup.

Both configurations should be the same, above all `active`, `allow` and `block`. The web interface only changes that of its own
machine.

## Moving to another machine

One file contains everything learned, the settings and the log. It also saves a second machine the learning and the import. The
easiest way is the settings page of the web interface: export here, load there, enter the mailbox passwords, done. On the
command line:

```sh
spamdizzle export move.zip          # old machine, even while it is running
spamdizzle restore move.zip         # new machine, stop the filter first
```

- **Passwords** are not included, and neither is the ntfy address for outage alerts: enter that again on the new machine.
  `export --with-passwords` adds both, and the file is then as confidential as the mailboxes
  themselves. Even without them it contains senders and subjects, so delete it after moving.
- **Loading replaces** what the new machine has learned so far. The old state is kept next to it as `vorher.db` for 90 days.
  What it has moved itself since the export then counts as the other machine's work in the log.
  Mailboxes already set up there remain unchanged.
- **Filtering only starts** when you switch it on on the new machine.
- Both machines need a version that evaluates emails the same way, otherwise `restore` rejects the file.
- **As a backup** on another disk the same file works too, preferably with `--with-passwords`. `restore` brings it back. The
  filter itself makes a daily backup of what it has learned on the same disk.

## Uninstalling

With Docker, see [above](#with-docker). Without:

```sh
systemctl --user disable --now spamdizzle      # Synology: delete the task instead, cron: remove the line with "crontab -e"
pkill -u "$(id -un)" -f 'spamdizzle.* run'     # without systemd: it would keep running. Also hits a second one with --config
pgrep -u "$(id -un)" -fl 'spamdizzle.* run'    # shows nothing once it has stopped
rm -f ~/.config/systemd/user/spamdizzle.service ~/.local/bin/spamdizzle
rm -r ~/.local/share/spamdizzle                # the program
rm -r ~/.config/spamdizzle ~/.local/state/spamdizzle      # settings with passwords and everything learned
```

No emails are lost. In the mailboxes, the invisible flags `sf-…` stay on the emails, where they bother nobody, and so do the
folders for unsure mail and newsletters if you had set them up. `loginctl disable-linger` withdraws the permission to run
without anyone being logged in, if nothing else needs it.

## Limits

- Runs on Linux, macOS and Synology DSM, not on Windows.
- Sign-in only with username and password or app password. Microsoft 365 and Outlook.com require OAuth and therefore don't
  work, Gmail only works with an app password.
- If the server cannot store custom flags (`check` shows this), each machine remembers for itself what is done. Spam may
  then occasionally end up in the spam folder twice, the spam folder is only learned from after `confirm_days`, and an email
  you take back at once may be moved again by the second machine. Whatever the other machine has moved, each one then takes for
  your decision and learns all of it, mistakes included.
- If the spam folder is emptied faster than `confirm_days`, the filter learns nothing from its own hits, but still learns from
  your corrections.
- Only unread emails that are neither flagged nor answered and at most `max_age_days` old are touched.
- If you take back an email your provider has only just filtered out, the filter may move it once more. It stays the second time.
- If the server can only copy and delete instead of moving (`check` shows “no” first after “MOVE / IDLE”), the same spam may be in the spam folder
  twice after a crash at the wrong moment.
- Some programs upload an email again when you take it back instead of moving it, for example between two accounts. The filter
  then doesn't recognise it and may move it again as long as it is unread.
- If the server refuses to move an email (when storage is full, for example), the spam stays in the inbox.

## Alternatives

As of December 2026, based on information from the projects. When something else suits you better:

| Need | Better choice | The price |
| --- | --- | --- |
| Outlook.com, Gmail via OAuth | [spamd](https://github.com/pulbhaba/spamd) (C), [mailguard](https://github.com/thomasbeckert-mab/mailguard) | both still young (like this one), mailguard needs Docker |
| Online block lists, fuzzy checksums | Rspamd via [imap-spamfilter](https://github.com/marcelverdult/imap-spamfilter) or [rspamd-iscan](https://github.com/fho/rspamd-iscan) | your own Rspamd server, four containers for the first one |
| Several users with their own sign-in | mailguard | Docker, rules and lists instead of word statistics |
| Your own mail server | Rspamd directly on the server | requires access to the server |
| SpamAssassin rules | [isbg](https://gitlab.com/isbg/isbg) | needs SpamAssassin, last version from 2020 |

This filter is made for the case in between: a normal IMAP mailbox at a provider, a single program on your own hardware, and several
machines at the same time.

## Accuracy

Measured on real mail from several business mailboxes. For each day the filter only knew the emails of the days before and
kept learning, with the same waiting times as in operation (`confirm_days`, `ham_days`):

| `spam_threshold` | 9 to 24 December 2026: detected, wrong | February to December 2026: detected, wrong |
| --- | --- | --- |
| 0.80 | 90.9%, 0 of 955 | 88.1%, 4 of 2,538 |
| **0.90** | **88.4%, 0 of 955** | **84.5%, 1 of 2,538** |
| 0.95 | 84.9%, 0 of 955 | 79.8%, 1 of 2,538 |

So few mistakes only give an upper limit: at 0.90, at most 0.19% of wanted mail is hit in the long run, calculated with 95%
confidence from the one in 2,538. None in 955 only means: at most 0.31%.

That is the first verdict. The second look at mail that is still unread raises detection over the eleven months to 86.8% after one
day and 87.7% after three, still with 1 of 2,538.

Word statistics alone, as used by most learning filters, reached 67.8% and 14 of 2,538 at 0.90.

This applies with a few thousand learned emails. Starting with only 100 of each kind and learning from there on, it reached 80
to 82% and 1 to 3 false alarms over the same eleven months (four runs with different starting sets). Below that the filter
does not judge anything yet (`min_trained`). If far more spam than wanted mail has been learned, it becomes more careful by itself.

What slips through is mostly advertising and cold sales emails from new senders. What counts as spam or wanted is the classification
from daily use, corrected and without unclear cases. The outliers of this very filter helped with the corrections, and which
features are any good was tried out on the same mail. So the figures are probably a little too favourable.

For comparison, the public SpamAssassin corpus (6,046 emails, early 2000s, English, five-fold cross-validation): at 0.90,
97% are detected and, depending on how the emails are split, 4 to 6 of 4,150 moved by mistake.

`evaluate` measures what applies to your own mailbox: it judges the more recent emails, each one only with what the filter
would have learned by then, starting once half of each kind was there. For the mail described above this gives 88%, with one of
1,493 moved by mistake.

## Internals

Three methods judge together (`spamdizzle/model.py`): a linear support vector machine, a comparison with the five most similar
learned emails of each kind, and the word statistics by Robinson and Fisher as in SpamBayes (`spamdizzle/bayes.py`). All of it is
written from scratch and needs no maths library: 5,000 emails are learned in less than three seconds on a current computer.
The model is recalculated after learning, using at most a twentieth of the time. Peculiarities such as a failed DMARC check,
hidden text, mismatched link targets, the delivery route or the provider's verdict (`X-Spam-Flag`, `X-Spamd-Bar` and the like)
are normal features whose weight is learned (`spamdizzle/tokenizer.py`). In addition there is the way an email is built: the
order of the headers, template and fonts, the shape of the links, the salutation, a faked reply or your own name as the
sender. Anyone can rewrite a text in seconds these days, but hardly anyone changes their mailing software.

The usual tricks lead nowhere: invisible characters between the letters are dropped, Cyrillic letters in the middle of a word
are noticed, and whatever is only in the plain text version of an HTML email, where nobody reads it, is not counted.

But anyone can also write harmless text visibly below their spam. That is why the filter also trains on every email a second time
without the words in the body, and from 1,000 learned wanted emails also without those in the subject and the sender name. And the methods judge a second time without reading those words; the stricter opinion counts if it is very sure
(from 1,000 learned wanted emails). In a test, wanted mail from the same mailbox was appended to spam, about 1,000 characters on average.
The filter still recognised 56 instead of 10 out of 100 of these; without the appended text it is 72. With 3,000 characters, only 32
are left. But a spammer can hardly get hold of that mail: with 3,000 characters from elsewhere, be it a public collection of English
emails, a German encyclopedia or a novel, it was 64 to 66.

One process per machine (`spamdizzle/service.py`) runs the mailboxes and the web interface (`spamdizzle/web.py`,
`spamdizzle/static/`).

`demo/build.py TARGET` builds the game's demo page from the same files; it needs no server. On GitHub,
`.github/workflows/demo.yml` does this.

Everything is written in German, and every German text is the key to its translation in `spamdizzle/static/en.json` and so
on. Another language needs such a file, the three long pages and an entry in `spamdizzle/language.py`.
`python3 tests/test_language.py en` names what a language is still missing.
Commands and log follow the language of the terminal (`LANG`), or `language` in the configuration if it is set. If neither is
set, they speak German.

Files: configuration in `~/.config/spamdizzle/`, learned data in `~/.local/state/spamdizzle/`. Both are readable only by your
own user. The database contains the learned words and senders, all addresses you have written to, and the log of the last
90 days including subjects.

Once a day the filter puts a backup next to it (`sicherung.db`, without the log). If the learned data is damaged after a power
cut or a disk fault, the filter restores it from there the next time it starts and tells you in the web interface. The damaged
state is kept as `beschaedigt.db` for 90 days.

Tests: `DOVECOT=/usr/sbin/dovecot tests/run.sh` (Dovecot 2.3, started as a normal user in `/tmp`), and `tests/docker.sh` for the container. Without `DOVECOT`,
only the tests that need no mail server run; without Node, those of the game are skipped. `tests/lint.sh` checks the
source with ruff, eslint and shellcheck, if they are installed.

## How it came about

spamdizzle was written in December 2026, together with an AI assistant (Claude). Every commit says so, too. The figures under
[Accuracy](#accuracy) come from tests on archived mail, not from months of operation. That is why everything starts in trial mode:
watch the filter for a few days before you let it move anything.

## License

[MIT](LICENSE). The fonts Barlow and Shrikhand are under the SIL Open Font License, the texts are next to the fonts.

SPAM® is a registered trademark of Hormel Foods Corporation for canned meat. This project has nothing to do with Hormel Foods,
“spam” here means unwanted email. Dieter is entirely fictional.
