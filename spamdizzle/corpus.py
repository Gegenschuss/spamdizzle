"""Import eines fremden Mailbestands in eine eigene Schicht."""

import mailbox
import os

from . import tokenizer
from .store import CORPUS

BATCH = 200   # Mails je Transaktion


class CorpusError(Exception):
    pass


def emlx(data):
    """Apple Mail: erste Zeile ist die Länge, hinter der Mail hängt eine plist."""
    first, _, rest = data.partition(b"\n")
    return rest[:int(first)] if first.strip().isdigit() and len(first) < 20 else data


def iter_raw(path):
    """Alle Mails unter path: Ordner mit .eml/.emlx/mbox, Maildir oder mbox-Datei."""
    path = os.path.normpath(path)
    if os.path.isfile(path) and not path.lower().endswith((".eml", ".emlx")):
        if path.lower().endswith(".plist"):
            raise CorpusError("%s: Wortzählungen (.plist) lassen sich nicht übernehmen, "
                              "nur die Mails selbst (.eml, .emlx, mbox, Maildir)" % path)
        with open(path, "rb") as f:
            if f.read(5) != b"From ":
                raise CorpusError("%s: weder mbox noch .eml/.emlx" % path)
        box = mailbox.mbox(path, create=False)
        try:
            for key in box.iterkeys():
                yield box.get_bytes(key)[:tokenizer.MAX_BYTES]
        finally:
            box.close()
        return
    if os.path.isfile(path):
        files = [path]
    elif os.path.isdir(path):
        files = []
        for root, _, names in os.walk(path):
            maildir = os.path.basename(root) in ("cur", "new")
            for n in names:
                if n.lower() == "mbox" or n.lower().endswith(".mbox"):   # so exportiert z. B. Apple Mail
                    yield from iter_raw(os.path.join(root, n))
                elif not n.startswith(".") and (maildir or n.lower().endswith((".eml", ".emlx"))):
                    files.append(os.path.join(root, n))
    else:
        raise CorpusError("%s gibt es nicht" % path)
    for name in sorted(files):
        with open(name, "rb") as f:
            if name.lower().endswith(".emlx"):
                yield emlx(f.read(tokenizer.MAX_BYTES + 20))
            else:
                yield f.read(tokenizer.MAX_BYTES)


def read_senders(path):
    """Textdatei mit einer Adresse je Zeile, # leitet einen Kommentar ein."""
    try:
        with open(path, encoding="utf-8-sig") as f:
            lines = [line.split("#")[0].strip() for line in f]
    except (OSError, UnicodeDecodeError) as e:
        raise CorpusError("%s: nicht lesbar (%s)" % (path, e)) from None
    for line in lines:
        if line and tokenizer.addresses(line) != [line.lower()]:
            raise CorpusError("%s: keine E-Mail-Adresse: %s" % (path, line[:80]))
    return {line.lower() for line in lines if line}


def import_corpus(store, spam_paths, ham_paths, replace=False, dry_run=False, sender_files=()):
    """Bereinigt und lernt. Verworfen wird, was dem Filter schaden würde."""
    report = dict.fromkeys(("spam", "ham", "doppelt", "widersprüchlich", "unbrauchbar", "schon bekannt"), 0)
    senders = set().union(*map(read_senders, sender_files))
    sources = [("spam", p) for p in spam_paths] + [("ham", p) for p in ham_paths]

    labels = {}
    for label, path in sources:   # erster Durchgang: Widersprüche und leere Quellen finden
        found = 0
        for raw in iter_raw(path):
            found += 1
            labels.setdefault(tokenizer.message_key(tokenizer.parse(raw, headers_only=True)), set()).add(label)
        if not found:
            raise CorpusError("%s: keine Mails gefunden, nichts geändert" % path)
    if replace and not dry_run:
        store.reset(CORPUS)
    done, ready = set(), []
    for label, path in sources:
        for raw in iter_raw(path):
            msg = tokenizer.parse(raw)
            key = tokenizer.message_key(msg)
            if len(labels[key]) > 1:
                report["widersprüchlich"] += 1
                continue
            if key in done:
                report["doppelt"] += 1
                continue
            done.add(key)
            try:
                tokens = tokenizer.tokenize(msg)
                usable = tokenizer.sender(msg)[1] and tokenizer.EMPTY not in tokens
            except Exception:
                usable = False
            if not usable:
                report["unbrauchbar"] += 1
                continue
            known = store.learned_as(key)
            if known and (known[1] != CORPUS or not replace):   # die eigenen Ordner haben Vorrang
                report["schon bekannt"] += 1
                continue
            report[label] += 1
            if not dry_run:
                ready.append((key, tokens, label))
            if len(ready) == BATCH:
                store.learn_all(ready, CORPUS)
                ready = []
    if ready:
        store.learn_all(ready, CORPUS)
    if not dry_run:
        store.renew_model()
    if sender_files:   # zuletzt: was die Mails über einen Absender sagen, hat Vorrang
        report["Absender"] = len(senders) if dry_run else store.add_senders(senders)
    return report
