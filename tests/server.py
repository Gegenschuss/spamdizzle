"""Startet für die Tests einen echten Dovecot (2.3) als normaler Nutzer in einem Temp-Ordner."""

import getpass
import grp
import imaplib
import os
import random
import shutil
import socket
import ssl
import subprocess
import tempfile
import time

CONF = """
base_dir = {root}/run
state_dir = {root}/state
log_path = {root}/dovecot.log
protocols = imap
default_vsz_limit = 0
auth_failure_delay = 0
auth_username_chars =
ssl = yes
ssl_cert = <{root}/cert.pem
ssl_key = <{root}/key.pem
default_login_user = {user}
default_internal_user = {user}
default_internal_group = {group}
first_valid_uid = 1
first_valid_gid = 0
mail_uid = {uid}
mail_gid = {gid}
mail_location = maildir:{root}/mail/%u
imap_capability = {capability}
service imap-login {{
  chroot =
  inet_listener imap {{
    address = 127.0.0.1
    port = {plain}
  }}
  inet_listener imaps {{
    address = 127.0.0.1
    port = {port}
    ssl = yes
  }}
}}
service anvil {{
  chroot =
  unix_listener anvil-auth-penalty {{
    mode = 0
  }}
}}
service stats {{
  chroot =
}}
passdb {{
  driver = static
  args = password=geheim
}}
userdb {{
  driver = static
  args = uid={uid} gid={gid} home={root}/home/%u
}}
namespace inbox {{
  inbox = yes
  separator = /
  mailbox Junk {{
    auto = create
    {junk}
  }}
  mailbox "Gesendete Objekte" {{
    auto = create
  }}
  mailbox Archive {{
    auto = create
    special_use = \\Archive
  }}
}}
"""


def retry(connect):
    """Dovecot verliert auf macOS etwa jede fünfte Verbindung bei der internen Übergabe direkt nach dem
    Login, unter Last mehr. Nur dieser Moment wird wiederholt, spätere Abbrüche fallen auf."""
    for left in range(39, -1, -1):
        try:
            return connect()
        except imaplib.IMAP4.abort as e:
            if not left or "EOF" not in str(e):
                raise
            time.sleep(min(0.1 * (40 - left), 1))


def free_port():
    """Unterhalb der Ports, die das System selbst an Verbindungen vergibt."""
    while True:
        port = random.SystemRandom().randrange(20000, 32000)
        with socket.socket() as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                pass


# Wartet auf eine Zeile. Kommt stattdessen das Ende der Leitung, ist der Test tot, und Dovecot liefe sonst für immer weiter
GUARD = 'read -r done || { kill "$1" 2>/dev/null; sleep 1; rm -rf "$2"; }'


class Dovecot:
    def __init__(self, capability="", special_use=True):
        self.root = tempfile.mkdtemp(prefix="dc", dir="/tmp")   # kurzer Pfad wegen der Unix-Sockets
        self.port, self.plain = free_port(), free_port()
        self.ca = os.path.join(self.root, "cert.pem")
        for name in ("run", "state", "mail", "home"):
            os.mkdir(os.path.join(self.root, name))
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj",
                        "/CN=localhost", "-addext", "subjectAltName=DNS:localhost", "-keyout",
                        self.root + "/key.pem", "-out", self.ca], check=True, stderr=subprocess.DEVNULL)
        conf = os.path.join(self.root, "dovecot.conf")
        with open(conf, "w") as f:
            f.write(CONF.format(root=self.root, user=getpass.getuser(), group=grp.getgrgid(os.getgid()).gr_name,
                                uid=os.getuid(), gid=os.getgid(), port=self.port, plain=self.plain,
                                capability=capability, junk="special_use = \\Junk" if special_use else ""))
        self.process = subprocess.Popen([os.environ["DOVECOT"], "-F", "-c", conf])
        self.guard = subprocess.Popen(["/bin/sh", "-c", GUARD, "sh", str(self.process.pid), self.root], stdin=subprocess.PIPE,
                                      start_new_session=True)
        for _ in range(30):
            try:
                self.client("probe").logout()
                return
            except (OSError, imaplib.IMAP4.error):
                if self.process.poll() is not None:
                    break
                time.sleep(0.2)
        log = open(self.root + "/dovecot.log").read() if os.path.exists(self.root + "/dovecot.log") else ""
        self.stop()
        raise RuntimeError("Dovecot startet nicht\n" + log)

    def client(self, user):
        """Unabhängiger Zugriff, spielt im Test den Nutzer mit seinem Mailprogramm."""
        def connect():
            socket.setdefaulttimeout(10)
            m = imaplib.IMAP4_SSL("localhost", self.port, ssl_context=ssl.create_default_context(cafile=self.ca))
            m.login(user, "geheim")
            m.noop()
            return m
        return retry(connect)

    def stop(self):
        if os.environ.get("KEEP_LOG"):
            shutil.copy(self.root + "/dovecot.log", "%s.%d" % (os.environ["KEEP_LOG"], self.port))
        self.process.terminate()
        self.process.wait(10)
        shutil.rmtree(self.root, ignore_errors=True)
        self.guard.communicate(b"done\n")
