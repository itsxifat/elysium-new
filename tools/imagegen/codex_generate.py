"""
Generates Elysium's product photos and banners with the image tool in OpenAI Codex (the `codex`
CLI, signed in with a ChatGPT account). Uses the same product list as make_jobs.py and writes the
same file names, so `npm run db:reset` picks the images up.

Each product is a chain: the first photo is generated fresh, and every later photo of that product
(the close-up, other colours) is generated from it as a reference, so one product keeps one model,
one cut and one backdrop. Chains run in parallel.

    python codex_generate.py                      # everything that doesn't exist yet
    python codex_generate.py --only banner-hero,linen-panjabi-black-1   # redo these (and nothing else)
    python codex_generate.py --list               # print the jobs and prompts
    python codex_generate.py --workers 3

Needs Pillow. Set CODEX_BIN if `codex` isn't on PATH (the VS Code extension ships one under
~/.vscode/extensions/openai.chatgpt-*/bin/).
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

from make_jobs import BANNERS, PRODUCTS, STILL, slug

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]

PORTRAIT = (1024, 1365)  # 3:4, the product card and gallery ratio
WIDE = (1536, 864)  # 16:9

# How each colour is described. The image model follows plain words well, so the aim is accuracy.
COLOUR = {
    "Black": "true deep black",
    "Ivory": "warm ivory",
    "Stone": "light stone beige",
    "Charcoal": "dark charcoal grey",
    "Grey melange": "heather grey melange",
    "White": "crisp white",
    "Ecru": "natural ecru",
    "Pale grey": "pale grey",
    "Oat": "oatmeal beige",
}

PERSON = {
    "woman": "a Bangladeshi woman in her late twenties with dark hair",
    "man": "a Bangladeshi man in his early thirties with short dark hair",
}

FRAMING = {
    "feet": "full-length, head to toe, with a little floor and space above the head",
    "knees": "three-quarter length, head to just below the knees, with a little space above the head",
    "hips": "head to mid-thigh, with a little space above the head",
}

STYLE = (
    "Premium fashion e-commerce catalogue photograph for a minimalist Bangladeshi clothing label. "
    "Photorealistic: natural skin texture, true-to-life fabric colour, weave and drape. "
    "Seamless light warm-grey studio backdrop, soft diffused key light with a gentle shadow, "
    "full-frame camera, 85mm lens. No text, no logos, no watermark, no props."
)

RULES = (
    "Use your image generation tool to create exactly one image. Do not write code or run any shell commands. "
    "When the image is saved, reply with only its absolute file path."
)


def garment(template: str, colour: str) -> str:
    return template.format(c=COLOUR[colour])


def product_chains() -> list[list[dict]]:
    chains = []
    for name, person, noun, template, crop, colours in PRODUCTS:
        s = slug(name)
        chain = []
        first = None
        for c in colours:
            look = garment(template, c)
            black = " It must read as true black, not grey." if c == "Black" else ""
            shot1 = {"id": f"{s}-{slug(c)}-1", "out": f"public/images/products/{s}/{slug(c)}-1.jpg", "size": PORTRAIT}
            if first is None:
                shot1["prompt"] = (
                    f"{STYLE}\n\n{PERSON[person][0].upper() + PERSON[person][1:]} wears {look}.{black} "
                    f"The {noun} is the product: show its cut, collar and length clearly. "
                    f"Framing: {FRAMING[crop]}. Calm, natural pose. Portrait orientation."
                )
                first = shot1
            else:
                shot1["ref"] = first["id"]
                shot1["prompt"] = (
                    f"{STYLE}\n\nThe attached image is this product in another colour. Make a new photo of the same model "
                    f"wearing the identical {noun} (same cut, collar, length and fabric) in {COLOUR[c]} instead, with "
                    f"any matching pieces in the same colour.{black} Same backdrop and lighting, a slightly different "
                    f"natural pose. Framing: {FRAMING[crop]}. Portrait orientation."
                )
            shot2 = {
                "id": f"{s}-{slug(c)}-2",
                "out": f"public/images/products/{s}/{slug(c)}-2.jpg",
                "size": PORTRAIT,
                "ref": shot1["id"],
                "prompt": (
                    f"{STYLE}\n\nThe attached image is the main photo of this {noun}. Make a close-up detail photo of the "
                    f"same model wearing exactly the same outfit in the same colour ({COLOUR[c]}), framed from the chin to "
                    f"the hips, so the fabric texture, collar, buttons and stitching are clear.{black} Same backdrop and "
                    f"lighting. Portrait orientation."
                ),
            }
            chain += [shot1, shot2]
        chains.append(chain)

    for name, noun, template, colours in STILL:
        s = slug(name)
        chain = []
        for c in colours:
            item = garment(template, c)
            shot1 = {
                "id": f"{s}-{slug(c)}-1",
                "out": f"public/images/products/{s}/{slug(c)}-1.jpg",
                "size": PORTRAIT,
                "prompt": (
                    f"Premium still-life product photograph for a minimalist Bangladeshi clothing label: {item}, softly "
                    f"folded on a pale limestone surface. Soft natural window light from the left, "
                    f"realistic texture and true-to-life colour. Minimal, no props, no text, no logos. Portrait orientation."
                ),
            }
            if chain:
                shot1["ref"] = chain[0]["id"]
                shot1["prompt"] += f" Match the attached photo's surface, light and composition, with the {noun} in {COLOUR[c]}."
            shot2 = {
                "id": f"{s}-{slug(c)}-2",
                "out": f"public/images/products/{s}/{slug(c)}-2.jpg",
                "size": PORTRAIT,
                "ref": shot1["id"],
                "prompt": (
                    f"{STYLE}\n\nThe attached image shows this {noun}. Photograph {PERSON['woman']} in a simple top in a "
                    f"neutral tone, with exactly this {noun} ({COLOUR[c]}) draped over her shoulders. Framing: head to "
                    f"waist. Calm, natural pose. Portrait orientation."
                ),
            }
            chain += [shot1, shot2]
        chains.append(chain)
    return chains


BANNER_PROMPTS = {
    "hero": "Luxury fashion campaign photograph. A Bangladeshi woman in a long ivory linen kurta with matching wide trousers stands in a sunlit minimalist courtyard with pale lime-plastered walls and soft palm-leaf shadows. She stands in the right third of the frame; the left half is calm, empty wall for headline text. Late morning light, muted warm palette, 35mm film look, photorealistic.",
    "lookbook": "Editorial fashion photograph. A Bangladeshi man in a black linen panjabi and black trousers walks past an old red-brick wall with deep shadows, in the right third of the frame; the left side is quiet wall. Warm late-afternoon light, muted tones, fine film grain, photorealistic.",
    "women": "Fashion editorial photograph for a minimalist Bangladeshi clothing label. A Bangladeshi woman in her late twenties with dark hair wears an ivory linen kurta with matching wide trousers and walks slowly through a sunlit colonnade of pale lime-plastered arches, with soft palm-leaf shadows on the wall. Three-quarter length, looking away from the camera, centred, with a little space above her head. Warm late-morning light, muted ivory and sand palette, 35mm film look, photorealistic.",
    "men": "Fashion editorial photograph for a minimalist Bangladeshi clothing label. A Bangladeshi man in his early thirties with short dark hair wears a charcoal wool blazer over a black panjabi and stands against an old dark red-brick wall in deep evening shade. Three-quarter length, looking away from the camera, centred, with a little space above his head. Low, soft directional light, deep muted tones; the panjabi reads as true black, not grey. 35mm film look, photorealistic.",
    "collection-01": "Fashion editorial photograph. A Bangladeshi woman in a black linen kurta and a Bangladeshi man in an ivory panjabi stand apart in an empty pale concrete gallery, soft daylight, minimal monochrome palette, photorealistic.",
    "collection-01-wide": "Wide fashion editorial photograph. Two Bangladeshi models, one in black and one in ivory minimal clothing, stand apart in an empty pale concrete gallery with tall windows, soft daylight, minimal monochrome palette, generous negative space, photorealistic.",
    "the-winter-edit": "Fashion photograph. A Bangladeshi man in a charcoal wool blazer with an oatmeal cashmere shawl over his shoulders on a quiet Dhaka rooftop on a misty winter morning, soft fog, muted tones, photorealistic.",
    "the-winter-edit-wide": "Wide fashion photograph. A Bangladeshi woman in a black wool blazer with a charcoal shawl beside a quiet lake on a misty winter morning, bare trees, muted grey tones, she stands in the right third of the frame, photorealistic.",
    "essentials": "Still-life photograph of neatly folded white and black cotton shirts and t-shirts stacked on a light oak table, soft window light, minimal, premium clothing brand, no text or labels, photorealistic.",
    "essentials-wide": "Wide still-life photograph of folded white, grey and black cotton t-shirts and shirts in neat stacks along a long light oak table, soft window light, minimal, premium clothing brand, no text or labels, photorealistic.",
    "the-festive-edit": "Fashion photograph. A Bangladeshi man in an ivory linen panjabi in a courtyard at dusk with warm string lights softly out of focus behind him, warm glow, elegant festive evening, photorealistic.",
    "the-festive-edit-wide": "Wide fashion photograph. A Bangladeshi woman in a black silk kurta and a Bangladeshi man in an ivory panjabi in a lantern-lit courtyard at dusk, warm glow, soft bokeh, elegant and minimal festive evening, photorealistic.",
    # Hero slider: model in the right third, and the left half quiet, because the text panel sits
    # bottom-left. No reference image: with the current hero attached, Codex copied its wall and pose.
    "hero-winter": "Luxury fashion campaign photograph. A Bangladeshi man in his early thirties wears a charcoal wool blazer over a black panjabi, with an oatmeal cashmere shawl over one shoulder, on a quiet old Dhaka rooftop on a misty winter morning. He stands in the right third of the frame; the left half is soft fog, pale sky and a low plastered parapet, calm and empty for headline text. Soft diffused winter light, muted grey and oat palette, 35mm film look, photorealistic.",
    "hero-festive": "Luxury fashion campaign photograph. A Bangladeshi woman in her late twenties wears a long black silk-blend kurta with wide black trousers and walks slowly through an old courtyard at dusk, past a carved wooden doorway, with a few warm brass lanterns glowing softly out of focus. She is seen full length in the right third of the frame; the left half is deep, softly lit shadow and plain old wall, calm and empty for headline text. Warm low lantern light; the black reads as true black, not grey. Elegant festive evening, 35mm film look, photorealistic.",
    "hero-essentials": "Luxury fashion campaign photograph. A Bangladeshi man in his late twenties wears a crisp white cotton shirt with rolled sleeves and relaxed black trousers and sits on the steps of a pale grey concrete staircase in a modern Dhaka building, in clean, cool morning light. He is in the right third of the frame; the left half is plain grey concrete wall and steps, calm and empty for headline text. Cool, bright, minimal palette, 35mm film look, photorealistic.",
}

def banner_jobs() -> list[dict]:
    jobs = []
    for name, size, _ in BANNERS:
        wide = size[0] > size[1]
        jobs.append({
            "id": f"banner-{name}",
            "out": f"public/images/banners/{name}.jpg",
            "size": WIDE if wide else PORTRAIT,
            "prompt": BANNER_PROMPTS[name] + " No text, no logos, no watermark. " + ("Landscape orientation." if wide else "Portrait orientation."),
        })
    return jobs


# ------------------------------------------------------------------ running Codex

def codex_bin() -> str:
    if os.environ.get("CODEX_BIN"):
        return os.environ["CODEX_BIN"]
    found = shutil.which("codex")
    if found:
        return found
    exts = sorted(Path.home().glob(".vscode/extensions/openai.chatgpt-*/bin/*/codex.exe"), key=lambda p: p.stat().st_mtime)
    if exts:
        return str(exts[-1])
    sys.exit("Codex CLI not found. Install it or set CODEX_BIN.")


print_lock = threading.Lock()


def log(msg: str) -> None:
    with print_lock:
        print(time.strftime("%H:%M:%S"), msg, flush=True)


def fit(src: Path, dest: Path, size: tuple[int, int]) -> None:
    """Scale to cover `size`, then crop. Portraits lose a little more from the bottom than the top."""
    im = Image.open(src).convert("RGB")
    w, h = size
    scale = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    dx, dy = im.width - w, im.height - h
    top = round(dy * (0.4 if h > w else 0.5))
    im = im.crop((dx // 2, top, dx // 2 + w, top + h))
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest, "JPEG", quality=88, optimize=True, progressive=True)


def generate(job: dict, ref: Path | None, binary: str) -> Path:
    with tempfile.TemporaryDirectory(prefix="elysium-codex-") as work:
        last = Path(work) / "last.txt"
        cmd = [binary, "exec"]
        if ref is not None:
            cmd += ["-i", str(ref)]
        cmd += ["--skip-git-repo-check", "--ephemeral", "-s", "read-only", "-c", 'model_reasoning_effort="low"', "-C", work, "-o", str(last)]
        prompt = f"{RULES}\n\n{job['prompt']}"
        run = subprocess.run(cmd, input=prompt, text=True, encoding="utf-8", capture_output=True, timeout=900)
        reply = last.read_text(encoding="utf-8", errors="replace") if last.exists() else ""
        m = re.search(r"[A-Za-z]:\\[^\r\n\"'`<>|*?]+?\.(?:png|jpe?g|webp)", reply)
        if run.returncode != 0 or not m or not Path(m.group(0)).exists():
            tail = (run.stderr or run.stdout or reply).strip().splitlines()[-3:]
            raise RuntimeError(f"exit {run.returncode}: {' | '.join(tail)[:300]}")
        return Path(m.group(0))


stop = threading.Event()  # set when Codex reports a usage or rate limit


def run_chain(chain: list[dict], todo: set[str], binary: str) -> list[str]:
    failed = []
    for job in chain:
        if job["id"] not in todo:
            continue
        if stop.is_set():
            failed.append(job["id"])
            continue
        if job.get("ref_path"):
            ref = ROOT / job["ref_path"]
        else:
            ref = ROOT / next(j["out"] for j in chain if j["id"] == job["ref"]) if job.get("ref") else None
        if ref is not None and not ref.exists():
            log(f"! {job['id']}: skipped, its reference {job.get('ref') or job['ref_path']} is missing")
            failed.append(job["id"])
            continue
        for attempt in (1, 2):
            t = time.time()
            try:
                png = generate(job, ref, binary)
                fit(png, ROOT / job["out"], job["size"])
                log(f"{job['id']} -> {job['out']} ({time.time() - t:.0f}s)")
                break
            except Exception as e:  # noqa: BLE001
                log(f"! {job['id']} attempt {attempt}: {e}")
                if re.search(r"usage limit|rate limit|quota", str(e), re.I):
                    stop.set()
                    break
        else:
            failed.append(job["id"])
            continue
        if not (ROOT / job["out"]).exists() or stop.is_set():
            failed.append(job["id"])
    return failed


def main() -> None:
    args = sys.argv[1:]
    chains = product_chains() + [[j] for j in banner_jobs()]
    jobs = [j for c in chains for j in c]
    if "--list" in args:
        for j in jobs:
            print(f"{j['id']}  ->  {j['out']}  {j['size']}  ref={j.get('ref', '-')}\n  {j['prompt']}\n")
        return
    only = set(args[args.index("--only") + 1].split(",")) if "--only" in args else None
    workers = int(args[args.index("--workers") + 1]) if "--workers" in args else 3
    todo = only if only is not None else {j["id"] for j in jobs if not (ROOT / j["out"]).exists()}
    unknown = (only or set()) - {j["id"] for j in jobs}
    if unknown:
        sys.exit(f"Unknown ids: {', '.join(sorted(unknown))}")
    log(f"{len(todo)} of {len(jobs)} images to generate, {workers} at a time")
    binary = codex_bin()
    # Longest chains first, so they don't finish last on their own.
    ordered = sorted((c for c in chains if any(j["id"] in todo for j in c)), key=lambda c: -sum(j["id"] in todo for j in c))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        failed = [f for r in pool.map(lambda c: run_chain(c, todo, binary), ordered) for f in r]
    if failed:
        log(f"{len(failed)} failed: {','.join(failed)}")
        sys.exit(1)
    log("done")


if __name__ == "__main__":
    main()
