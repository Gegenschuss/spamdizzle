"""Import eines fremden Mailbestands in eine eigene Schicht."""

import mailbox
import os

from . import tokenizer
from .store import CORPUS, LIVE


class CorpusError(Exception):
    pass


def _emlx(data):
    """Apple Mail: erste Zeile ist die Länge, hinter der Mail hängt eine plist."""
    first, _, rest = data.partition(b"\n")
    return rest[:int(first)] if first.strip().isdigit() else data


def iter_raw(path):
    """Alle Mails unter path: Ordner mit .eml/.emlx/mbox, Maildir oder mbox-Datei."""
    path = os.path.normpath(path)
    if os.path.isfile(path) and not path.lower().endswith((".eml", ".emlx")):
        if path.lower().endswith(".plist"):
            raise CorpusError("%s: Wortzählungen (.plist) lassen sich nicht übernehmen, "
                              "nur Rohmails (.eml, .emlx, mbox, Maildir)" % path)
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
                yield _emlx(f.read(tokenizer.MAX_BYTES + 20))
            else:
                yield f.read(tokenizer.MAX_BYTES)


def import_corpus(store, spam_paths, ham_paths, replace=False, dry_run=False):
    """Bereinigt und lernt. Verworfen wird, was dem Filter schaden würde."""
    report = dict.fromkeys(("spam", "ham", "doppelt", "widersprüchlich", "unbrauchbar", "schon bekannt"), 0)
    sources = [("spam", p) for p in spam_paths] + [("ham", p) for p in ham_paths]

    labels = {}
    for label, path in sources:   # erster Durchgang: Widersprüche und leere Quellen finden
        found = 0
        for raw in iter_raw(path):
            found += 1
            labels.setdefault(tokenizer.message_key(tokenizer.parse(raw)), set()).add(label)
        if not found:
            raise CorpusError("%s: keine Mails gefunden, nichts geändert" % path)
    if replace and not dry_run:
        store.reset(CORPUS)
    done = set()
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
                usable = tokenizer.sender(msg)[1] and not tokenizer.is_empty(msg)
                tokens = tokenizer.tokenize(msg)
            except Exception:
                usable = False
            if not usable:
                report["unbrauchbar"] += 1
                continue
            known = store.learned_as(key)
            if known and (known[1] == LIVE or not replace):   # die eigenen Ordner haben Vorrang
                report["schon bekannt"] += 1
                continue
            report[label] += 1
            if not dry_run:
                store.learn(key, tokens, label, CORPUS)
    return report
