"""Keep internal project names out of the site and bundled materials."""
import re
import unicodedata
from hashlib import sha256
from html import unescape
from pathlib import Path
from urllib.parse import unquote
from zipfile import ZipFile

# Only digests are part of the public repository.
PRIVATE = {
    '1e472435015f87c06c589ed108f1daa96e737c992481d3b1d1b7cd02b3d0338c',
    'e6f83f6ca28e8b7fe886f39079c12b10aa2065441685ac000d823382d114af6a',
}
WORDS = re.compile(r'(?<![a-z0-9])[a-z]{4,5}(?![a-z0-9])')
MEDIA = re.compile(rb'data:[^,\s]{1,100};base64,[A-Za-z0-9+/=]+')
ESCAPE = re.compile(r'\\(?:u([0-9a-f]{4})|x([0-9a-f]{2}))')


def check_text(name, text):
    for _ in range(4):
        normalized = unicodedata.normalize('NFKC', text).casefold()
        if not normalized.isascii():
            normalized = ''.join(c for c in normalized if unicodedata.category(c) != 'Cf')
        for word in set(WORDS.findall(normalized)):
            if sha256(word.encode()).hexdigest() in PRIVATE:
                raise ValueError(f'Internal name in {name}. Use public terminology.')
        decoded = unquote(unescape(ESCAPE.sub(lambda m: chr(int(m[1] or m[2], 16)), normalized)))
        if decoded == normalized:
            return
        text = decoded


def check_file(name, raw):
    check_text('public path', name)
    if Path(name).suffix.lower() in {'.html', '.css', '.js', '.json', '.svg', '.xml', '.txt', '.py',
                                     '.csv', '.vtt', '.md', '.yml', '.mjs', '.webmanifest'}:
        check_text(name, MEDIA.sub(b'', raw).decode('utf-8-sig'))


def check_release(root):
    for path in root.rglob('*'):
        if not path.is_file():
            continue
        name = path.relative_to(root).as_posix()
        check_file(name, path.read_bytes())
        if path.suffix == '.zip':
            with ZipFile(path) as archive:
                for entry in archive.infolist():
                    check_file(entry.filename, archive.read(entry))
