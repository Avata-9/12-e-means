"""Download verified CIFAR-100/OpenAI weights and export fixed gallery/query splits."""

import argparse
import csv
import hashlib
import json
import pickle
import shutil
import tarfile
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
import torch
from PIL import Image
from scipy.io import savemat


ROOT = Path(__file__).resolve().parents[1]
DATASET = "cifar-100-python.tar.gz"
DATASET_MD5 = "eb9058c3a382ffc7106e4002c42a8d85"
DATASET_BYTES = 169001437
MODEL = "ViT-B-32.pt"
MODEL_SHA = "40d365715913c9da98579312b702a82c18be219cc2a73407c4526f58eba950af"
MODEL_URL = f"https://openaipublic.azureedge.net/clip/models/{MODEL_SHA}/{MODEL}"
DATASET_URLS = (
    "https://www.cs.toronto.edu/~kriz/cifar-100-python.tar.gz",
    "https://storage.googleapis.com/tensorflow/tf-keras-datasets/cifar-100-python.tar.gz",
)
MEAN = (0.48145466, 0.4578275, 0.40821073)
STD = (0.26862954, 0.26130258, 0.27577711)
FILES = (("train", 50000), ("test", 10000))
DIM = 512


def download_ranges(path, url, size):
    block_size = 4 * 1024 * 1024

    def download(start):
        end = min(start+block_size, size)-1
        request = Request(f"{url}?chunk={start}", headers={"Range": f"bytes={start}-{end}"})
        for attempt in range(3):
            try:
                with urlopen(request, timeout=45) as response:
                    expected_range = f"bytes {start}-{end}/{size}"
                    if response.status != 206 or response.headers.get("Content-Range") != expected_range:
                        raise ValueError(f"invalid content range for offset {start}")
                    payload = response.read()
                if len(payload) != end-start+1:
                    raise ValueError(f"incomplete block at offset {start}")
                return start, payload
            except (OSError, ValueError):
                if attempt == 2:
                    raise
                time.sleep(2**attempt)

    with path.open("wb") as stream, ThreadPoolExecutor(max_workers=8) as pool:
        stream.truncate(size)
        jobs = [pool.submit(download, start) for start in range(0, size, block_size)]
        for job in as_completed(jobs):
            start, payload = job.result()
            stream.seek(start)
            stream.write(payload)


def fetch(path, urls, algorithm, checksum, range_size=None):
    def verified(candidate):
        if not candidate.exists():
            return False
        with candidate.open("rb") as stream:
            return hashlib.file_digest(stream, algorithm).hexdigest() == checksum

    if verified(path):
        print(f"Verified cached {path.name} ({algorithm}={checksum})", flush=True)
        return
    temp = path.with_suffix(path.suffix + ".download")
    for url in urls:
        try:
            print(f"Downloading {url}", flush=True)
            with urlopen(url, timeout=45) as response, temp.open("wb") as stream:
                shutil.copyfileobj(response, stream, 1024 * 1024)
            if not verified(temp):
                raise ValueError("source checksum mismatch")
            temp.replace(path)
            print(f"Verified {path.name} ({algorithm}={checksum})", flush=True)
            return
        except (OSError, ValueError) as error:
            print(f"Download attempt failed: {error}", flush=True)
    if range_size is not None:
        print(f"Downloading verified byte ranges from {urls[-1]}", flush=True)
        download_ranges(temp, urls[-1], range_size)
        if verified(temp):
            temp.replace(path)
            print(f"Verified {path.name} ({algorithm}={checksum})", flush=True)
            return
    raise RuntimeError(f"Unable to download and verify {path.name}")


def read_cifar(path):
    # Read only known members from the publisher archive after checking its MD5.
    with tarfile.open(path, "r:gz") as archive:
        splits = {}
        for split, expected in (*FILES, ("meta", 0)):
            with archive.extractfile(f"cifar-100-python/{split}") as stream:
                entry = pickle.load(stream, encoding="bytes")
            if split == "meta":
                names = [name.decode("utf-8") for name in entry[b"fine_label_names"]]
                continue
            images = entry[b"data"].reshape(expected, 3, 32, 32).transpose(0, 2, 3, 1)
            labels = np.asarray(entry[b"fine_labels"], dtype=np.int32)
            if not np.array_equal(np.bincount(labels, minlength=100), np.full(100, expected // 100)):
                raise ValueError(f"Unexpected official {split} class counts")
            splits[split] = (images, labels)
    return splits, names


def json_write(path, payload):
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    temp.replace(path)


def encode_split(model, images, split, batch_size, output, configuration):
    path = output / f"{split}_embeddings.npy"
    progress = output / f"{split}_progress.json"
    expected = (len(images), DIM)
    if progress.exists():
        saved = json.loads(progress.read_text(encoding="utf-8"))
        if saved["configuration"] != configuration or not path.is_file():
            raise ValueError(f"Cannot resume {split}: checkpoint configuration or data changed")
        start = saved["completed"]
        vectors = np.load(path, mmap_mode="r+")
        if vectors.shape != expected or vectors.dtype != np.float32 or not 0 <= start <= len(images):
            raise ValueError(f"Invalid {split} checkpoint")
    elif path.exists():
        raise ValueError(f"Found {path.name} without its progress record")
    else:
        start = 0
        json_write(progress, {"configuration": configuration, "completed": start})
        vectors = np.lib.format.open_memmap(path, mode="w+", dtype=np.float32, shape=expected)

    mean = torch.tensor(MEAN, device="cuda")[None, :, None, None]
    std = torch.tensor(STD, device="cuda")[None, :, None, None]
    next_checkpoint = start + 2048
    begin = time.perf_counter()
    lo = start
    with torch.inference_mode():
        while lo < len(images):
            hi = min(lo + batch_size, len(images))
            # Square CIFAR images resize to 224x224. The CLIP center crop is then an identity.
            pixels = np.stack([np.asarray(Image.fromarray(image).resize((224, 224), Image.Resampling.BICUBIC))
                               for image in images[lo:hi]])
            try:
                on_device = torch.from_numpy(pixels).to("cuda").permute(0, 3, 1, 2)
                pixel_values = ((on_device.float() / 255.0 - mean) / std).contiguous()
                raw = model.encode_image(pixel_values).float()
                batch = torch.nn.functional.normalize(raw, dim=1).cpu().numpy()
            except torch.cuda.OutOfMemoryError:
                if batch_size <= 1:
                    raise
                batch_size //= 2
                torch.cuda.empty_cache()
                print(f"Reduced CLIP batch size to {batch_size}", flush=True)
                continue
            if batch.shape != (hi - lo, DIM) or not np.isfinite(batch).all():
                raise ValueError(f"Invalid {split} embeddings at row {lo}")
            vectors[lo:hi] = batch
            lo = hi
            if lo >= next_checkpoint or lo == len(images):
                vectors.flush()
                json_write(progress, {"configuration": configuration, "completed": lo})
                seconds = time.perf_counter() - begin
                print(f"CLIP {split} {lo}/{len(images)} elapsed={seconds:.1f}s", flush=True)
                next_checkpoint = lo + 2048
    if not np.allclose(np.linalg.norm(vectors, axis=1), 1.0, atol=2e-6):
        raise ValueError(f"Found non-unit {split} embeddings")
    return vectors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--batch-size", type=int, default=48)
    args = parser.parse_args()
    if args.batch_size <= 0 or not torch.cuda.is_available():
        parser.error("a positive batch size and CUDA device 0 are required")
    cache = ROOT / "cache"
    output = ROOT / "data"
    cache.mkdir(exist_ok=True)
    output.mkdir(exist_ok=True)
    fetch(cache / DATASET, DATASET_URLS, "md5", DATASET_MD5, range_size=DATASET_BYTES)
    fetch(cache / MODEL, (MODEL_URL,), "sha256", MODEL_SHA)
    configuration = {
        "model": "OpenAI CLIP ViT-B/32 (original TorchScript checkpoint)",
        "model_url": MODEL_URL, "model_sha256": MODEL_SHA,
        "dataset_urls": DATASET_URLS, "dataset_md5": DATASET_MD5,
        "resize": "PIL RGB bicubic 224x224; identity center crop for square images",
        "rgb_mean": MEAN, "rgb_std": STD, "pytorch": torch.__version__,
        "device": torch.cuda.get_device_name(0), "cuda": torch.version.cuda,
        "dimension": DIM, "storage": "float32 L2 unit vectors",
    }
    # Keep checkpoint configuration in JSON-native form across retries.
    configuration = json.loads(json.dumps(configuration))
    splits, names = read_cifar(cache / DATASET)
    with (output / "image_manifest.csv").open("w", newline="", encoding="utf-8") as stream:
        writer = csv.writer(stream)
        writer.writerow(("split", "row_id", "image_id", "fine_label", "class_name"))
        for split, (_, labels) in splits.items():
            writer.writerows((split, row, f"{split}:{row}", label, names[label])
                             for row, label in enumerate(labels))

    model = torch.jit.load(str(cache / MODEL), map_location="cuda:0").eval()
    mat = {}
    for split, (images, labels) in splits.items():
        mat[f"X_{split}"] = encode_split(model, images, split, args.batch_size, output, configuration)
        mat[f"labels_{split}"] = labels
    temp_mat = output / "clip_embeddings.tmp"
    savemat(temp_mat, mat, appendmat=False, oned_as="column")
    temp_mat.replace(output / "clip_embeddings.mat")
    json_write(output / "embedding_manifest.json", {
        **configuration,
        "splits": {"train": "50000 official train images; gallery and center training",
                   "test": "10000 official test images; held-out queries"},
        "row_ids": "zero-based within the official split, unchanged dataset order",
        "shapes": {split: [n, DIM] for split, n in FILES},
    })
    print("EMBEDDINGS_COMPLETE train=50000 test=10000 dim=512", flush=True)


if __name__ == "__main__":
    main()
