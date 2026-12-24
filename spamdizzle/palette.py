"""Farben der Weboberfläche: aus einer gewählten Farbe wird ein ganzer Anstrich, hell und dunkel.

Übernommen wird der Farbton, die Helligkeit stellt sich so ein, dass jeder Text lesbar bleibt. Blau, Gelb und Rot der
Mails ändern sich nie, denn sie heißen überall erwünscht, unsicher und Spam. Gerechnet wird in OKLCH, dort sind gleich
helle Farben auch fürs Auge gleich hell (Björn Ottosson, https://bottosson.github.io/posts/oklab/).
"""

import math
import re

HEX = re.compile(r"#[0-9a-f]{6}")
THEMES = ("auto", "light", "dark")


def _linear(color):
    out = []
    for i in (1, 3, 5):
        v = int(color[i:i + 2], 16) / 255
        out.append(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4)
    return out


def _to_oklch(color):
    r, g, b = _linear(color)
    l, m, s = (x ** (1 / 3) for x in (.4122214708 * r + .5363325363 * g + .0514459929 * b,
                                      .2119034982 * r + .6806995451 * g + .1073969566 * b,
                                      .0883024619 * r + .2817188376 * g + .6299787005 * b))
    a, b = 1.9779984951 * l - 2.4285922050 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .8086757660 * s
    return .2104542553 * l + .7936177850 * m - .0040720468 * s, math.hypot(a, b), math.atan2(b, a)


def _hex(light, chroma, hue):
    """Passt eine Farbe nicht auf den Bildschirm, wird sie blasser statt anders"""
    while True:
        a, b = chroma * math.cos(hue), chroma * math.sin(hue)
        l, m, s = ((light + x * a + y * b) ** 3 for x, y in ((.3963377774, .2158037573), (-.1055613458, -.0638541728),
                                                            (-.0894841775, -1.2914855480)))
        rgb = (4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
               -.0041960863 * l - .7034186147 * m + 1.7076147010 * s)
        if chroma < .002 or all(-.0005 <= v <= 1.0005 for v in rgb):
            break
        chroma *= .94
    out = "#"
    for v in rgb:
        v = min(1, max(0, v))
        out += "%02x" % round(255 * (12.92 * v if v <= .0031308 else 1.055 * v ** (1 / 2.4) - .055))
    return out


def contrast(one, two):
    """Kontrast nach WCAG, 1 bis 21"""
    a, b = sorted(sum(w * v for w, v in zip((.2126, .7152, .0722), _linear(c))) for c in (one, two))
    return (b + .05) / (a + .05)


def _until(light, step, chroma, hue, against, enough):
    """Von der gewünschten Helligkeit aus so weit gehen, bis der Kontrast reicht"""
    while not contrast(_hex(light, chroma, hue), against) >= enough and 0 < light < 1:
        light += step
    return _hex(light, chroma, hue)


def _shades(color, serious):
    """-> (hell, dunkel), jeweils {variable: farbe}"""
    light, chroma, hue = _to_oklch(color)
    c = min(1.0, chroma / .1)   # Grau bleibt Grau
    deep = _hex(.235, .055 * c, hue)
    if serious:
        band = _until(min(.42, max(.28, light)), -.01, min(chroma, .13), hue, "#ffffff", 10)
        top = {"band": band, "band-ink": "#ffffff", "band-ink-2": _until(.84, .01, .05 * c, hue, band, 6),
               "band-line": _hex(_to_oklch(band)[0] + .13, min(chroma, .1), hue), "band-deep": _hex(_to_oklch(band)[0] - .1, min(chroma, .07), hue)}
        day = {"plane": _hex(.957, .009 * c, hue), "hover": _hex(.978, .006 * c, hue), "picked": _hex(.93, .028 * c, hue),
               "ink-2": _until(.49, -.01, .045 * c, hue, "#e9ebf0", 4.6), "line": _hex(.89, .016 * c, hue), "field": _until(.66, -.01, .045 * c, hue, "#e9ebf0", 3),
               "solid": band, "on-solid": "#ffffff"}
        night = {"plane": _hex(.19, .03 * c, hue), "paper": _hex(.245, .04 * c, hue), "hover": _hex(.285, .045 * c, hue), "picked": _hex(.35, .06 * c, hue),
                 "ink-2": _hex(.76, .04 * c, hue), "line": _hex(.345, .045 * c, hue), "field": _hex(.57, .05 * c, hue),
                 "solid": _hex(.92, .03 * c, hue), "on-solid": deep}
    else:
        band = _until(max(.8, light), .01, min(max(chroma, .06 * c), .13), hue, deep, 8)
        yellow = abs(math.degrees(hue) % 360 - 95) < 20 and chroma > .06   # Senf auf Senf sieht man nicht
        label = "#ffb1bd" if yellow else "#ffd21f"
        top = {"band": band, "band-ink": deep, "band-ink-2": _until(.4, -.01, .1 * c, hue, band, 5), "band-line": _hex(.7, .1 * c, hue), "label": label}
        day = {"plane": _hex(.962, .016 * c, hue), "hover": _hex(.982, .008 * c, hue), "picked": "#ffe3b0" if not yellow else "#ffdbe1",
               "ink-2": _until(.48, -.01, .075 * c, hue, "#eceaea", 4.6), "line": _hex(.89, .035 * c, hue), "field": _until(.66, -.01, .06 * c, hue, "#eceaea", 3),
               "solid": deep, "on-solid": "#ffffff"}
        night = {"plane": _hex(.185, .03 * c, hue), "paper": _hex(.245, .045 * c, hue), "hover": _hex(.285, .05 * c, hue), "picked": _hex(.36, .07, math.radians(80)),
                 "ink-2": _hex(.78, .055 * c, hue), "line": _hex(.35, .05 * c, hue), "field": _hex(.58, .07 * c, hue),
                 "solid": label, "on-solid": deep}
    day.update(top, ink=deep, deep=deep, paper="#ffffff")
    night.update(top, ink=_hex(.95, .02 * c, hue), deep=deep)
    return day, night


def defaults(css):
    """Die Farben, die in einem Stylesheet stehen: (hell, dunkel)"""
    day = re.search(r":root \{(.*?)\}", css, re.S)
    night = re.search(r"@media \(prefers-color-scheme: dark\) \{\s*:root \{(.*?)\}", css, re.S)
    return tuple(dict(re.findall(r"--([\w-]+): *([^;]+);", m.group(1))) if m else {} for m in (day, night))


def stylesheet(plain, color, theme, serious):
    """Was über dem Anstrich aus app.css und dieter.css liegt. plain: deren Farben, von defaults()"""
    if not color and theme == "auto":
        return ""
    day, night = (dict(part, **new) for part, new in zip((plain[0], dict(plain[0], **plain[1])), _shades(color, serious) if color else ({}, {})))
    rule = lambda values, scheme: ":root { color-scheme: %s; %s }\n" % (scheme, " ".join("--%s: %s;" % one for one in sorted(values.items())))
    if theme != "auto":
        return rule(night if theme == "dark" else day, theme)
    return rule(day, "light dark") + "@media (prefers-color-scheme: dark) {\n%s}\n" % rule(night, "light dark")
