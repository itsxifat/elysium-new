"""
Writes jobs.json: two photos per product colour (full look and a worn close-up) and the store banners.
Output paths match what prisma/seed.ts looks for, so re-running the seed picks up new images.

    python make_jobs.py
"""

import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


# How each colour is described to the model.
COLOUR = {
    "Black": "jet-black",
    "Ivory": "ivory white",
    "Stone": "light beige",
    "Charcoal": "dark charcoal grey",
    "Grey melange": "heather grey",
    "White": "pure white",
    "Ecru": "ecru cream",
    "Pale grey": "pale light grey",
    "Oat": "oatmeal beige",
}
DARK = {"Black", "Charcoal"}

# Light words in the backdrop bleed into dark garments (a "black" kurta comes out ivory), so the
# backdrop depends on the garment's tone. On a pale grey backdrop "black" still drifts to mid-grey,
# so black pieces get a warm grey backdrop, black styling pieces and an "all-black" cue.
def studio(colour: str) -> str:
    backdrop = "plain warm grey studio backdrop" if colour in DARK else "plain off-white studio backdrop"
    return f"{backdrop}, soft light, realistic fabric, sharp focus, luxury catalogue"


def styled(garment: str, colour: str) -> str:
    look = garment.format(c=COLOUR[colour])
    if colour == "Black":
        look = re.sub(r"\bplain\b", "black", look)
    return look


def stated(noun: str, colour: str) -> str:
    """The colour stated again after the garment: CLIP weighs repetition, and dark colours drift otherwise."""
    verb = "are" if noun.endswith("s") else "is"
    if colour == "Black":
        return f"monochrome all-black look, the {noun} {verb} pitch black"
    return f"the {noun} {verb} {COLOUR[colour]}"


FRAME = {
    "feet": "full body from head to toe, standing straight",
    "knees": "three-quarter length shot from head to knees",
    "hips": "shot from head to mid-thigh",
}

# name, person, item noun, garment ({c} = the variant colour, repeated on matching pieces), crop, colours
PRODUCTS = [
    ("Linen Column Kurta", "woman", "kurta", "a {c} long straight linen kurta with band collar and side slits, with matching {c} wide trousers", "feet", ["Ivory", "Black"]),
    ("Silk-Blend Long Kurta", "woman", "kurta", "a {c} long fluid silk-blend kurta with mandarin collar, with matching {c} trousers", "feet", ["Black", "Stone"]),
    ("Relaxed Tailored Blazer", "woman", "blazer", "a {c} relaxed single-breasted wool blazer over a plain t-shirt and trousers", "hips", ["Black", "Ivory"]),
    ("Wide-Leg Linen Trousers", "woman", "trousers", "{c} high-waisted wide-leg linen trousers with a front pleat, and a tucked-in plain top", "feet", ["Black", "Stone"]),
    ("Fine Merino Crew Neck", "woman", "sweater", "a {c} fine-knit merino crew neck sweater tucked into trousers", "hips", ["Ivory", "Grey melange", "Black"]),
    ("Poplin Oversized Shirt", "woman", "shirt", "a {c} oversized cotton poplin shirt with a long curved hem, over trousers", "hips", ["White", "Black"]),
    ("Cropped Cotton Jacket", "woman", "jacket", "a {c} boxy cropped heavy cotton jacket with stand collar, over a plain top", "hips", ["Black"]),
    ("Linen Panjabi", "man", "panjabi", "a {c} knee-length linen panjabi with band collar, with pyjama trousers", "feet", ["Ivory", "Black", "Stone"]),
    ("Textured Cotton Panjabi", "man", "panjabi", "a {c} knee-length textured cotton panjabi with a short placket, with pyjama trousers", "knees", ["White", "Charcoal"]),
    ("Unstructured Wool Blazer", "man", "blazer", "a {c} unstructured wool blazer over a plain t-shirt and trousers", "hips", ["Charcoal", "Black"]),
    ("Linen Camp-Collar Shirt", "man", "shirt", "a {c} short-sleeved linen camp-collar shirt, untucked, with trousers", "hips", ["Ecru", "Black"]),
    ("Oxford Button-Down Shirt", "man", "shirt", "a {c} cotton oxford button-down shirt tucked into trousers", "hips", ["White", "Pale grey"]),
    ("Pleated Tailored Trousers", "man", "trousers", "{c} pleated tailored trousers with turn-ups, and a tucked-in plain shirt", "feet", ["Black", "Stone"]),
    ("Wool Overshirt", "man", "overshirt", "a {c} brushed wool overshirt with two chest pockets over a plain t-shirt", "hips", ["Charcoal", "Ecru"]),
    ("Knitted Cotton Polo", "man", "polo shirt", "a {c} knitted cotton polo shirt with open collar, tucked into trousers", "hips", ["Black", "Ivory"]),
    ("Heavyweight Cotton T-Shirt", "man", "t-shirt", "a {c} boxy heavyweight cotton t-shirt with trousers", "hips", ["White", "Black", "Grey melange"]),
]

# Accessories: a still life, then worn.
STILL = [
    ("Handwoven Cotton Stole", "stole", "a {c} handwoven cotton stole with fine fringed edges", ["Ivory", "Black"]),
    ("Cashmere-Blend Shawl", "shawl", "a {c} cashmere-blend shawl", ["Charcoal", "Oat"]),
]

PORTRAIT = [896, 1152]
WIDE = [1344, 768]

BANNERS = [
    ("hero", WIDE, "luxury fashion campaign photo, a Bangladeshi woman in a long ivory linen kurta standing on the right of the frame in a sunlit minimalist courtyard, pale concrete walls, palm leaf shadows, plain light wall along the top, calm muted palette, 35mm film"),
    ("lookbook", WIDE, "editorial fashion photo, a Bangladeshi man in a black linen panjabi walking past a red-brick wall with large circular openings, on the right of the frame, warm late afternoon light, deep shadows, muted tones, film grain"),
    ("women", PORTRAIT, "fashion editorial portrait of a Bangladeshi woman in an ivory linen kurta and wide trousers, three-quarter length, looking away from the camera, plain warm-grey studio backdrop, soft light, minimal luxury"),
    ("men", PORTRAIT, "fashion editorial portrait of a Bangladeshi man in a charcoal wool blazer over a black panjabi, three-quarter length, looking away from the camera, dark charcoal studio backdrop, soft directional light, minimal luxury"),
    ("collection-01", PORTRAIT, "fashion editorial photo, a Bangladeshi woman in a black linen kurta and a man in an ivory panjabi standing apart in an empty pale concrete gallery, soft daylight, minimal, monochrome palette"),
    ("collection-01-wide", WIDE, "wide fashion editorial photo, two Bangladeshi models in black and ivory minimal clothing standing apart in an empty pale concrete gallery with tall windows, soft daylight, minimal, monochrome palette"),
    ("the-winter-edit", PORTRAIT, "fashion photo of a Bangladeshi man in a charcoal wool blazer with an oatmeal cashmere shawl over his shoulders, misty winter morning on a quiet Dhaka rooftop, soft fog, muted tones"),
    ("the-winter-edit-wide", WIDE, "wide fashion photo, a Bangladeshi woman in a black wool blazer and a charcoal shawl on a misty winter morning by a quiet lake, soft fog, bare trees, muted grey tones, on the right of the frame"),
    ("essentials", PORTRAIT, "still life photo of neatly folded white and black cotton shirts and t-shirts stacked on a light oak table, soft window light, minimal, premium clothing brand"),
    ("essentials-wide", WIDE, "wide still life photo of folded white, grey and black cotton t-shirts and shirts arranged in neat stacks on a long light oak table, soft window light, minimal, premium clothing brand"),
    ("the-festive-edit", PORTRAIT, "fashion photo of a Bangladeshi man in an ivory linen panjabi in a courtyard at dusk with warm string lights behind him, warm glow, elegant festive evening, soft bokeh"),
    ("the-festive-edit-wide", WIDE, "wide fashion photo, a Bangladeshi woman in a black silk kurta and a man in an ivory panjabi in a lantern-lit courtyard at dusk, warm glow, festive evening, soft bokeh, elegant and minimal"),
    # Hero slider: model in the right third, the left half quiet for the text panel.
    ("hero-winter", WIDE, "luxury fashion campaign photo, a Bangladeshi man in a charcoal wool blazer and oatmeal cashmere shawl on a misty Dhaka rooftop in winter, on the right of the frame, plain pale fog along the top and the left, muted grey tones, 35mm film"),
    ("hero-festive", WIDE, "luxury fashion campaign photo, a Bangladeshi woman in a stone silk-blend kurta and a man in an ivory linen panjabi in a bright lime-washed Dhaka house with marigold garlands, on the right of the frame, warm daylight, light airy palette, 35mm film"),
    ("hero-essentials", WIDE, "luxury fashion campaign photo, a Bangladeshi man in a crisp white cotton shirt and black trousers sitting on pale concrete steps against a plain light concrete wall, on the right of the frame, light and plain along the top, minimal, 35mm film"),
]


def main():
    jobs = []
    for name, person, noun, garment, crop, colours in PRODUCTS:
        s = slug(name)
        for c in colours:
            look = styled(garment, c)
            jobs.append({
                "id": f"{s}-{slug(c)}-1",
                "out": f"public/images/products/{s}/{slug(c)}-1.jpg",
                "size": PORTRAIT,
                "prompt": f"fashion photo of a Bangladeshi {person} wearing {look}, {stated(noun, c)}, {FRAME[crop]}, {studio(c)}",
            })
            jobs.append({
                "id": f"{s}-{slug(c)}-2",
                "out": f"public/images/products/{s}/{slug(c)}-2.jpg",
                "size": PORTRAIT,
                "prompt": f"close-up photo of a Bangladeshi {person} wearing {look}, {stated(noun, c)}, cropped chin to waist, clean fabric, {studio(c)}",
            })
    for name, noun, item, colours in STILL:
        s = slug(name)
        for c in colours:
            look = item.format(c=COLOUR[c])
            jobs.append({
                "id": f"{s}-{slug(c)}-1",
                "out": f"public/images/products/{s}/{slug(c)}-1.jpg",
                "size": PORTRAIT,
                "prompt": f"still life product photo of {look}, softly folded on a pale limestone surface, the {noun} is {COLOUR[c]}, soft natural window light, realistic texture, luxury brand catalogue",
            })
            jobs.append({
                "id": f"{s}-{slug(c)}-2",
                "out": f"public/images/products/{s}/{slug(c)}-2.jpg",
                "size": PORTRAIT,
                "prompt": f"fashion e-commerce photo of a Bangladeshi woman in a plain top with {look} draped over her shoulders, {stated(noun, c)}, shot from head to waist, {studio(c)}",
            })
    for name, size, prompt in BANNERS:
        jobs.append({"id": f"banner-{name}", "out": f"public/images/banners/{name}.jpg", "size": size, "prompt": prompt})

    for j in jobs:
        j["prompt"] = re.sub(r"\ba ([aeiou])", r"an \1", j["prompt"])
    (HERE / "jobs.json").write_text(json.dumps(jobs, indent=1), encoding="utf-8")
    print(f"{len(jobs)} jobs written")


if __name__ == "__main__":
    main()
