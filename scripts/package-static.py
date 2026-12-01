"""Package the tested Vite output for a plain static host."""

from hashlib import sha256
from os import replace
from pathlib import Path
from stat import S_IFREG
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
release = root / "release" / "orbital-static.zip"
files = {p.relative_to(dist).as_posix(): p for p in sorted(dist.rglob("*")) if p.is_file()}
required = {"index.html", "orbital.svg", "docs/licenses/sky.md", "docs/licenses/earth.md", "docs/licenses/planetary.md", "docs/licenses/dependencies.md"}
if missing := required.difference(files):
    raise SystemExit("Production build is missing " + ", ".join(sorted(missing)))

release.parent.mkdir(exist_ok=True)
with NamedTemporaryFile(dir=release.parent, delete=False) as staging:
    temporary = Path(staging.name)
try:
    with ZipFile(temporary, "w") as archive:
        for name, source in files.items():
            entry = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = (S_IFREG | 0o644) << 16
            archive.writestr(entry, source.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(temporary) as archive:
        if set(archive.namelist()) != files.keys():
            raise SystemExit("Archive file list differs from dist/")
        for name, source in files.items():
            if archive.read(name) != source.read_bytes():
                raise SystemExit("Archive differs from the production build at " + name)
    replace(temporary, release)
finally:
    temporary.unlink(missing_ok=True)

print(f"{release.name}: {len(files)} files, {release.stat().st_size:,} bytes")
print(f"SHA-256 {sha256(release.read_bytes()).hexdigest()}")
