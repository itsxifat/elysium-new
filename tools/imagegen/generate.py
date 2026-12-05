"""
Generates Elysium's product photos and banners locally with SDXL-Lightning (4-step).

Runs on a CPU with ~15 GB of RAM, so memory is handled carefully:
  1. A child process encodes every prompt with the two CLIP text encoders and caches the
     embeddings on disk, then exits (so all of its memory goes back to the OS).
  2. The UNet's fp16 weights are memory-mapped read-only from the safetensors file instead of
     being copied into RAM: Windows can page them in and out freely without growing the page file.
     Each layer is upcast to fp32 only while it runs.
Finished images are skipped, so the run can be stopped and resumed at any time.

    python generate.py jobs.json [--only id1,id2] [--limit N]

Model files are expected under $ELYSIUM_MODELS (default D:/elysium-imagegen/models):
    sdxl-base/        selected files from stabilityai/stable-diffusion-xl-base-1.0
    unet-lightning/   config.json + diffusion_pytorch_model.safetensors from ByteDance/SDXL-Lightning
"""

import gc
import hashlib
import json
import mmap
import os
import struct
import subprocess
import sys
import time
import warnings
from pathlib import Path

import torch

MODELS = Path(os.environ.get("ELYSIUM_MODELS", "D:/elysium-imagegen/models"))
BASE = MODELS / "sdxl-base"
UNET = MODELS / "unet-lightning"
WORK = Path(os.environ.get("ELYSIUM_GEN_WORK", "D:/elysium-imagegen"))
EMBEDS = WORK / "embeds"
LOG = WORK / "gen.log"
ROOT = Path(__file__).resolve().parents[2]  # project root

DTYPES = {"F16": torch.float16, "BF16": torch.bfloat16, "F32": torch.float32}


def log(msg: str) -> None:
    line = f"{time.strftime('%H:%M:%S')} {msg}"
    print(line, flush=True)
    with LOG.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def seed_for(job_id: str) -> int:
    return int(hashlib.sha256(job_id.encode()).hexdigest()[:8], 16)


def embed_path(prompt: str) -> Path:
    return EMBEDS / (hashlib.sha256(prompt.encode()).hexdigest()[:20] + ".pt")


# ------------------------------------------------------------------ phase 1: prompts


def encode_prompts(jobs) -> None:
    from transformers import CLIPTextModel, CLIPTextModelWithProjection, CLIPTokenizer

    todo = [j for j in jobs if not embed_path(j["prompt"]).exists()]
    if not todo:
        return
    EMBEDS.mkdir(parents=True, exist_ok=True)
    tok1 = CLIPTokenizer.from_pretrained(BASE / "tokenizer")
    tok2 = CLIPTokenizer.from_pretrained(BASE / "tokenizer_2")
    te1 = CLIPTextModel.from_pretrained(BASE / "text_encoder", variant="fp16", torch_dtype=torch.float32).eval()
    te2 = CLIPTextModelWithProjection.from_pretrained(BASE / "text_encoder_2", variant="fp16", torch_dtype=torch.float32).eval()

    with torch.inference_mode():
        for job in todo:
            prompt = job["prompt"]
            n_tokens = len(tok1(prompt).input_ids)
            if n_tokens > 77:
                log(f"  ! {job['id']}: prompt is {n_tokens} tokens; CLIP keeps the first 77")
            hidden = []
            pooled = None
            for tok, enc in ((tok1, te1), (tok2, te2)):
                ids = tok(prompt, padding="max_length", max_length=tok.model_max_length, truncation=True, return_tensors="pt").input_ids
                res = enc(ids, output_hidden_states=True)
                hidden.append(res.hidden_states[-2])
                pooled = res[0]  # text_embeds from the projection model (second encoder)
            torch.save({"prompt_embeds": torch.cat(hidden, dim=-1).clone(), "pooled": pooled.clone()}, embed_path(prompt))
    log(f"encoded {len(todo)} prompts")


# ------------------------------------------------------------------ phase 2: render


def mmap_safetensors(path: Path) -> dict[str, torch.Tensor]:
    """Zero-copy tensors backed by a read-only memory map of a .safetensors file."""
    f = open(path, "rb")
    mm = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
    f.close()
    n = struct.unpack("<Q", mm[:8])[0]
    header = json.loads(mm[8 : 8 + n])
    header.pop("__metadata__", None)
    out = {}
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", UserWarning)  # "buffer is not writable": the weights are never written
        for name, info in header.items():
            dtype = DTYPES[info["dtype"]]
            start, end = info["data_offsets"]
            count = (end - start) // torch.empty((), dtype=dtype).element_size()
            out[name] = torch.frombuffer(mm, dtype=dtype, count=count, offset=8 + n + start).view(info["shape"])
    return out


def upcast_while_running(model: torch.nn.Module, compute=torch.float32) -> None:
    """Swaps each module's own weights to fp32 copies for the duration of its forward call."""

    def up(x):
        return x.to(compute) if isinstance(x, torch.Tensor) and x.is_floating_point() and x.dtype != compute else x

    def pre(mod, args, kwargs):
        mod._stored = {k: p.data for k, p in mod.named_parameters(recurse=False)}
        for _, p in mod.named_parameters(recurse=False):
            p.data = p.data.to(compute)
        return tuple(up(a) for a in args), {k: up(v) for k, v in kwargs.items()}

    def post(mod, _args, _out):
        for k, p in mod.named_parameters(recurse=False):
            p.data = mod._stored[k]
        mod._stored = None

    for m in model.modules():
        if any(True for _ in m.parameters(recurse=False)):
            m.register_forward_pre_hook(pre, with_kwargs=True)
            m.register_forward_hook(post)


class _Fp32Unet:
    """Mixin: report fp32 so the pipeline keeps prompt embeddings and latents in fp32."""

    @property
    def dtype(self):
        return torch.float32


def load_pipeline():
    from accelerate import init_empty_weights
    from diffusers import AutoencoderKL, EulerDiscreteScheduler, StableDiffusionXLPipeline, UNet2DConditionModel

    with init_empty_weights():
        unet = UNet2DConditionModel.from_config(UNet2DConditionModel.load_config(UNET))
    state = mmap_safetensors(UNET / "diffusion_pytorch_model.safetensors")
    missing, unexpected = unet.load_state_dict(state, strict=False, assign=True)
    if missing or unexpected:
        raise SystemExit(f"UNet weights do not match its config: missing {missing[:5]}, unexpected {unexpected[:5]}")
    unet.requires_grad_(False).eval()
    upcast_while_running(unet)
    unet.__class__ = type("Fp32UNet", (_Fp32Unet, UNet2DConditionModel), {})

    vae = AutoencoderKL.from_pretrained(BASE / "vae", variant="fp16", torch_dtype=torch.float32).eval()
    # SDXL-Lightning is distilled for "trailing" timesteps.
    scheduler = EulerDiscreteScheduler.from_pretrained(BASE / "scheduler", timestep_spacing="trailing")
    pipe = StableDiffusionXLPipeline(
        vae=vae, unet=unet, scheduler=scheduler,
        text_encoder=None, text_encoder_2=None, tokenizer=None, tokenizer_2=None,
    )
    pipe.set_progress_bar_config(disable=True)
    return pipe


def render(pending) -> None:
    from PIL import Image  # noqa: F401  (pipeline returns PIL images)

    t0 = time.time()
    pipe = load_pipeline()
    log(f"loaded UNet and VAE in {time.time() - t0:.0f}s")

    for i, job in enumerate(pending, 1):
        t = time.time()
        emb = torch.load(embed_path(job["prompt"]), weights_only=True)
        w, h = job.get("size", [896, 1152])
        with torch.inference_mode():
            image = pipe(
                prompt_embeds=emb["prompt_embeds"],
                pooled_prompt_embeds=emb["pooled"],
                num_inference_steps=4,
                guidance_scale=0.0,
                width=w,
                height=h,
                generator=torch.Generator("cpu").manual_seed(job.get("seed", seed_for(job["id"]))),
            ).images[0]
        out = ROOT / job["out"]
        out.parent.mkdir(parents=True, exist_ok=True)
        crop = job.get("crop")  # optional [w, h], centre crop after rendering
        if crop:
            cw, ch = crop
            left, top = (image.width - cw) // 2, (image.height - ch) // 2
            image = image.crop((left, top, left + cw, top + ch))
        image.convert("RGB").save(out, "JPEG", quality=88, optimize=True, progressive=True)
        log(f"[{i}/{len(pending)}] {job['id']} -> {job['out']} ({time.time() - t:.0f}s)")
        gc.collect()


def main():
    args = sys.argv[1:]
    if not args:
        sys.exit(__doc__)
    jobs = json.loads(Path(args[0]).read_text(encoding="utf-8"))
    only = set(args[args.index("--only") + 1].split(",")) if "--only" in args else None
    limit = int(args[args.index("--limit") + 1]) if "--limit" in args else None

    if only is not None:
        pending = [j for j in jobs if j["id"] in only]  # re-render on request, even if it exists
    else:
        pending = [j for j in jobs if not (ROOT / j["out"]).exists()]
    if limit:
        pending = pending[:limit]

    if "--encode" in args:  # child process
        encode_prompts(pending)
        return

    WORK.mkdir(parents=True, exist_ok=True)
    log(f"{len(pending)} of {len(jobs)} images to render (threads: {torch.get_num_threads()})")
    if not pending:
        return
    if any(not embed_path(j["prompt"]).exists() for j in pending):
        t0 = time.time()
        subprocess.run([sys.executable, __file__, *args, "--encode"], check=True)
        log(f"prompt encoding took {time.time() - t0:.0f}s")
    render(pending)


if __name__ == "__main__":
    main()
