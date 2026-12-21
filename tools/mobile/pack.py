"""Package the reviewed mobile results with the same paths used by the reader."""
from collections import Counter
from hashlib import sha256
from pathlib import Path, PurePosixPath
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile
import json
import sys

repo = Path(__file__).resolve().parents[2]
root = repo / 'test-results/mobile'
result = Path(sys.argv[1]) if len(sys.argv) == 2 else root / 'report/Проверки-506.zip'
files = json.loads((root / 'files.json').read_text(encoding='utf-8'))
checksums = {}
names = set()
kinds = Counter()


def put(archive, path, name, expected=None):
    if (not path.resolve().is_relative_to(repo) or path.is_symlink()
            or not path.is_file() or PurePosixPath(name).is_absolute()
            or any(p in ('', '.', '..') for p in name.split('/'))
            or any(c in name for c in ('\\', ':', '\r', '\n'))):
        raise ValueError(name)
    data = path.read_bytes()
    digest = sha256(data).hexdigest()
    if expected and (expected['bytes'] != len(data) or expected['sha256'] != digest):
        raise ValueError(f'Changed after verification: {name}')
    if name in checksums and checksums[name] == digest:
        return
    if name.casefold() in names:
        raise ValueError(f'Archive name collision: {name}')
    names.add(name.casefold())
    checksums[name] = digest
    ext = path.suffix.lower()
    kinds[ext] += 1
    packed = ext in ('.png', '.jpg', '.webp', '.mp4', '.webm', '.woff2')
    archive.writestr(name, data, ZIP_STORED if packed else ZIP_DEFLATED)


def run():
    if (repo / 'docs/implementation/acceptance.json').read_bytes() != (root / 'observations.json').read_bytes():
        raise ValueError('The archive and journal must refer to the same run')
    with ZipFile(result, 'x', compresslevel=6, allowZip64=True) as archive:
        put(archive, root / 'report/archive.html', 'Проверка-листа.html')
        for row in files:
            name = row['name']
            put(archive, (repo if row['code'] else root) / name, name, row)
        for name in ['observations.json', 'files.json', 'audit.json']:
            put(archive, root / name, name)
        # Keep timed-out attempts separate from the completed measurements.
        for path in sorted((root / 'retries').rglob('*')):
            if path.is_file():
                put(archive, path, path.relative_to(root).as_posix())
        # Keep the reference bytes needed for replay separate from this run's
        # acceptance counts. Historical failures are deliberately preserved.
        for name in ['featureart/recheck/views.json', 'featureart/recheck/source.json',
                     'featureart/recheck/inspection.png', 'featureart/history/matches.json',
                     'review/grid/checks.json']:
            put(archive, root / name, name)
        previous = sorted((root / 'review/grid/history').glob('*/*'))
        if len(previous) != 12:
            raise ValueError('The reference grid must include four measurements and eight images')
        for path in previous:
            put(archive, path, path.relative_to(root).as_posix())
        for folder in ['docs/mobile', 'docs/implementation', 'tools/mobile']:
            for path in sorted((repo / folder).rglob('*')):
                if path.is_file() and '__pycache__' not in path.parts:
                    put(archive, path, path.relative_to(repo).as_posix())
        for path in sorted((root / 'report/check').glob('*')):
            put(archive, path, path.relative_to(root).as_posix())
        archive.writestr('SHA256SUMS.txt', ''.join(digest + '  ' + name + '\n'
                         for name, digest in sorted(checksums.items())), ZIP_DEFLATED)
    with ZipFile(result, 'r') as archive:
        for name, digest in checksums.items():
            if sha256(archive.read(name)).hexdigest() != digest:
                raise ValueError(name)
        if len(archive.infolist()) != len(checksums) + 1:
            raise ValueError('Unexpected number of entries')
    print(result, result.stat().st_size, 'bytes, verified', len(checksums), 'files')
    print(kinds)


if __name__ == '__main__':
    run()
