"""Offline image-to-GLB adapter for Microsoft TRELLIS at 193e050."""
import argparse
import json
import os
from pathlib import Path
import sys
import time
from unittest.mock import patch

from PIL import Image, ImageOps


def prepare(path):
    """Require a local cutout so rembg cannot fetch u2net during inference."""
    with Image.open(path) as src:
        rgba = ImageOps.exif_transpose(src).convert("RGBA")
    alpha = rgba.getchannel("A")
    bounds = alpha.point(lambda x: 255 if x > 204 else 0).getbbox()
    if not bounds or alpha.getextrema()[0] == 255:
        raise ValueError(f"{path} needs a transparent background and an opaque subject")
    left, top, right, bottom = bounds
    side = round(1.2 * max(right-left, bottom-top))
    x, y = (left+right-side)//2, (top+bottom-side)//2
    cropped = rgba.crop((x, y, x+side, y+side)).resize((518, 518), Image.Resampling.LANCZOS)
    rgb = Image.new("RGB", cropped.size)
    rgb.paste(cropped, mask=cropped.getchannel("A"))
    return rgb


def run(pipeline, images, seed, mode, simplify, size, fill_holes, to_glb):
    options = dict(seed=seed, formats=["mesh", "gaussian"], preprocess_image=False)
    if len(images) == 1:
        outputs = pipeline.run(images[0], **options)
    else:
        outputs = pipeline.run_multi_image(images, mode=mode, **options)
    return to_glb(outputs["gaussian"][0], outputs["mesh"][0], simplify=simplify,
                  texture_size=size, fill_holes=fill_holes)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("images", type=Path, nargs="+", help="RGBA cutouts of the same prop")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--prepare-only", action="store_true", help="Write crops into a new directory")
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[2]/".references/TRELLIS")
    parser.add_argument("--weights", type=Path, help="Local TRELLIS-image-large directory")
    parser.add_argument("--dino", type=Path, help="Local DINOv2 checkout")
    parser.add_argument("--dino-weights", type=Path, help="DINOv2 state_dict matching pipeline.json")
    parser.add_argument("--mode", choices=["stochastic","multidiffusion"], default="stochastic")
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--simplify", type=float, default=.95, help="Fraction of faces removed")
    parser.add_argument("--texture-size", type=int, choices=[512,1024,2048], default=512)
    parser.add_argument("--fill-holes", action="store_true")
    args = parser.parse_args()
    if not 0 <= args.simplify < 1:
        parser.error("simplify must be in [0, 1)")
    if args.output.exists():
        parser.error("Use a new output path to preserve existing art")
    images = [prepare(p) for p in args.images]
    if args.prepare_only:
        args.output.mkdir(parents=True)
        for i, image in enumerate(images):
            image.save(args.output/f"crop-{i:02}.png")
        return
    if args.output.suffix != ".glb" or not all([args.weights,args.dino,args.dino_weights]):
        parser.error("Inference needs --weights, --dino, --dino-weights and a .glb output")
    for p in (args.repo/"trellis/pipelines/trellis_image_to_3d.py", args.weights/"pipeline.json",
              args.dino/"hubconf.py", args.dino_weights):
        if not p.is_file():
            parser.error(f"Missing {p}")
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ.setdefault("SPCONV_ALGO","native")
    sys.path.insert(0, str(args.repo.resolve()))
    import torch
    if not torch.cuda.is_available():
        parser.error("TRELLIS requires NVIDIA CUDA")
    from trellis.pipelines import TrellisImageTo3DPipeline
    from trellis.utils.postprocessing_utils import to_glb

    load = torch.hub.load

    def local_dino(repo, name, **kwargs):
        if repo != "facebookresearch/dinov2":
            raise ValueError(f"Unexpected model source {repo}")
        net = load(str(args.dino.resolve()), name, source="local", pretrained=False)
        net.load_state_dict(torch.load(args.dino_weights, weights_only=True, map_location="cpu"))
        return net

    started = time.perf_counter()
    torch.cuda.reset_peak_memory_stats()
    with patch.object(torch.hub, "load", local_dino):
        pipeline = TrellisImageTo3DPipeline.from_pretrained(str(args.weights.resolve()))
    pipeline.cuda()
    result = run(pipeline, images, args.seed, args.mode, args.simplify, args.texture_size,
                 args.fill_holes, to_glb)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    with args.output.open("xb") as dst:
        dst.write(result.export(file_type="glb"))
    print(json.dumps(dict(seed=args.seed, views=len(images), mode=args.mode, triangles=len(result.faces),
                          seconds=round(time.perf_counter()-started,2),
                          peak_torch_mib=round(torch.cuda.max_memory_allocated()/1048576))))


if __name__ == "__main__":
    main()
