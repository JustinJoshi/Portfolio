#!/usr/bin/env python3
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
FREE = ROOT / "free" / "index.html"
THANKS = ROOT / "free" / "thanks" / "index.html"
KIT = ROOT / "free" / "kit" / "index.html"


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = []

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))

    handle_startendtag = handle_starttag


def parse(path):
    page = Page()
    page.feed(path.read_text(encoding="utf-8"))
    return page.tags


def local_paths(tags, page_path):
    for _, attrs in tags:
        for key in ("href", "src"):
            value = attrs.get(key)
            if not value:
                continue
            url = urlparse(value)
            if url.scheme or url.netloc or value.startswith("#"):
                continue
            if url.path.startswith("/"):
                target = ROOT / url.path.lstrip("/")
            else:
                target = page_path.parent / url.path
            if url.path.endswith("/"):
                target = target / "index.html"
            yield value, target


def check():
    errors = []
    for path in (FREE, THANKS, KIT):
        if not path.is_file():
            errors.append(f"missing page: {path.relative_to(ROOT)}")
    if errors:
        return errors

    free = parse(FREE)
    thanks = parse(THANKS)
    kit = parse(KIT)
    kit_text = KIT.read_text(encoding="utf-8")

    forms = [a for t, a in free if t == "form" and a.get("name") == "free-signup"]
    if len(forms) != 1:
        errors.append(f"expected one form named free-signup, found {len(forms)}")
    else:
        form = forms[0]
        expected = {
            "method": "POST",
            "data-netlify": "true",
            "netlify-honeypot": "bot-field",
            "action": "/free/thanks/",
        }
        for key, value in expected.items():
            if form.get(key) != value:
                errors.append(f"form {key} is {form.get(key)!r}, want {value!r}")

    fields = [(t, a) for t, a in free if t in ("input", "textarea")]

    def named(name):
        return [(t, a) for t, a in fields if a.get("name") == name]

    if not named("bot-field"):
        errors.append("honeypot input bot-field missing")

    email = named("email")
    if not any(t == "input" and a.get("type") == "email" and "required" in a for t, a in email):
        errors.append("required email input missing")

    radios = [a for t, a in named("owns_business") if a.get("type") == "radio"]
    values = sorted(a.get("value") for a in radios)
    if values != ["no", "yes"]:
        errors.append(f"owns_business radios are {values}, want ['no', 'yes']")
    if not all("required" in a for a in radios):
        errors.append("owns_business radios must be required")

    hand = named("hand_to_ai")
    if not any(t == "textarea" and "required" in a for t, a in hand):
        errors.append("required textarea hand_to_ai missing")
    question = "What would you hand to AI in your business tomorrow?"
    if question not in FREE.read_text(encoding="utf-8"):
        errors.append("hand_to_ai question text missing")

    if not any(a.get("id") == "free-video" for _, a in thanks):
        errors.append("thanks page has no #free-video")

    if not any(t == "a" and a.get("href") == "/free/kit/" for t, a in thanks):
        errors.append("thanks page does not link to /free/kit/")

    kit_ids = {a.get("id") for _, a in kit}
    for wanted in ("kit-steps", "kit-prompts", "kit-video", "kit-studio"):
        if wanted not in kit_ids:
            errors.append(f"kit page has no #{wanted}")
    pres = [t for t, _ in kit if t == "pre"]
    if len(pres) < 2:
        errors.append(f"kit page has {len(pres)} <pre> blocks, want at least 2")
    if not any(t == "meta" and a.get("name") == "robots" and a.get("content") == "noindex" for t, a in kit):
        errors.append("kit page has no robots noindex meta")
    for banned in ("/home/", "$"):
        if banned in kit_text:
            errors.append(f"kit page contains {banned!r}")

    for path, tags in ((FREE, free), (THANKS, thanks), (KIT, kit)):
        for value, target in local_paths(tags, path):
            if not target.exists():
                errors.append(f"{path.relative_to(ROOT)}: {value} does not exist")

    return errors


def main():
    errors = check()
    for error in errors:
        print(f"FAIL {error}")
    if errors:
        return 1
    print("ok: free page form, thanks page and kit page check out")
    return 0


if __name__ == "__main__":
    sys.exit(main())
