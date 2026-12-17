#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "scipy"]
# ///
"""Join overlapping video clips into one video, cutting where they overlap.

Usage: stitch-clips -o <output.mp4> <clip> <clip> ...

Clips are joined in the order given. Each clip's opening audio is located
inside the earlier clips; the earlier clip is cut where the later one starts.
A clip whose footage is already fully covered is left out. A clip with no
overlap is appended after everything before it, and reported as "no seam".

Built for PlayStation captures, where consecutive exports repeat footage. All
clips must share one resolution and frame rate.
"""

import argparse
import json
import subprocess
import sys
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

import numpy as np
from scipy.signal import fftconvolve

# Audio is matched at this rate: 0.125 ms resolution, far finer than a frame.
MATCH_RATE = 8000
# Opening windows of a later clip, (start, length) in seconds, searched for
# inside an earlier clip. Starting past 0 skips any fade-in.
PRIMARY_WINDOW = (0.25, 2.0)
CONFIRM_WINDOW = (2.5, 2.0)
# Normalized correlation of a true overlap measured 0.99. Unrelated clips of
# the same game measured under 0.21.
DEFAULT_MIN_SCORE = 0.8
# A short overlap holds only the primary window, so demand a stronger match.
SINGLE_WINDOW_MIN_SCORE = 0.95
# Both windows must place the clip within one frame of each other.
CONFIRM_TOLERANCE_SECONDS = 0.017
# Visually near-lossless. Raise it for smaller files.
DEFAULT_CRF = 18
AUDIO_BITRATE = "192k"


@dataclass
class Placement:
    """Where a clip's first sample sits on the joined timeline, in seconds."""

    start: float
    duration: float
    score: float | None  # None when no overlap was found.
    matched: int | None  # Index of the clip it overlapped.

    @property
    def end(self) -> float:
        return self.start + self.duration


@dataclass
class Segment:
    """Frames [first, stop) of one clip go into the output."""

    clip: int
    first: int
    stop: int


def normalized_xcorr(haystack: np.ndarray, needle: np.ndarray) -> np.ndarray:
    """Pearson correlation of `needle` against every offset of `haystack`."""
    n = len(needle)
    if n == 0 or len(haystack) < n:
        return np.empty(0)
    needle = needle - needle.mean()
    energy = float((needle**2).sum())
    if energy == 0:
        return np.zeros(len(haystack) - n + 1)
    dot = fftconvolve(haystack, needle[::-1], mode="valid")
    sums = np.cumsum(np.r_[0.0, haystack])
    squares = np.cumsum(np.r_[0.0, haystack * haystack])
    window_sum = sums[n:] - sums[:-n]
    window_var = squares[n:] - squares[:-n] - window_sum**2 / n
    return dot / np.sqrt(np.maximum(window_var, 1e-12) * energy)


def best_match(haystack: np.ndarray, needle: np.ndarray) -> tuple[float, int]:
    scores = normalized_xcorr(haystack, needle)
    if scores.size == 0:
        return 0.0, 0
    index = int(scores.argmax())
    return float(scores[index]), index


def window(audio: np.ndarray, spec: tuple[float, float], rate: int) -> np.ndarray:
    start, length = spec
    return audio[round(start * rate) : round((start + length) * rate)]


def locate(
    earlier: np.ndarray, later: np.ndarray, rate: int, min_score: float
) -> tuple[float, float] | None:
    """Return (offset of `later`'s start inside `earlier` in seconds, score)."""
    primary = window(later, PRIMARY_WINDOW, rate)
    score, index = best_match(earlier, primary)
    if score < min_score:
        return None
    offset = index / rate - PRIMARY_WINDOW[0]

    confirm = window(later, CONFIRM_WINDOW, rate)
    confirm_start = round((offset + CONFIRM_WINDOW[0]) * rate)
    has_room = confirm_start + len(confirm) <= len(earlier)
    if not has_room:
        if score < SINGLE_WINDOW_MIN_SCORE:
            return None
        return offset, score

    confirm_score, confirm_index = best_match(earlier, confirm)
    confirm_offset = confirm_index / rate - CONFIRM_WINDOW[0]
    if confirm_score < min_score:
        return None
    if abs(confirm_offset - offset) > CONFIRM_TOLERANCE_SECONDS:
        return None
    return offset, min(score, confirm_score)


def place_clips(
    audio: list[np.ndarray], durations: list[float], rate: int, min_score: float
) -> list[Placement]:
    """Put every clip on one timeline by matching it against the clips before it."""
    placements = [Placement(0.0, durations[0], None, None)]
    for i in range(1, len(audio)):
        best: tuple[float, float, int] | None = None
        for j, earlier in enumerate(placements):
            found = locate(audio[j], audio[i], rate, min_score)
            if found is None:
                continue
            offset, score = found
            if best is None or score > best[1]:
                best = (earlier.start + offset, score, j)
        if best is None:
            timeline_end = max(p.end for p in placements)
            placements.append(Placement(timeline_end, durations[i], None, None))
            continue
        start, score, matched = best
        placements.append(Placement(start, durations[i], score, matched))
    return placements


def plan_segments(placements: list[Placement], fps: Fraction) -> list[Segment]:
    """Cover the timeline with as few cuts as possible, on frame boundaries.

    From the clip in use, switch to whichever clip that has started by its end
    reaches furthest, cutting where that clip begins. Clips that reach no
    further than the one in use are skipped.
    """
    order = sorted(range(len(placements)), key=lambda k: placements[k].start)
    current = order[0]
    first = 0
    segments: list[Segment] = []
    while True:
        here = placements[current]
        candidates = [
            k
            for k in order
            if placements[k].start <= here.end + 1e-6
            and placements[k].end > here.end + 1e-6
        ]
        if not candidates:
            segments.append(Segment(current, first, frame_count(here.duration, fps)))
            return segments
        nxt = max(candidates, key=lambda k: placements[k].end)
        cut_seconds = max(placements[nxt].start - here.start, first / fps)
        cut = min(round(cut_seconds * fps), frame_count(here.duration, fps))
        segments.append(Segment(current, first, cut))
        # Snapping moved the cut by up to half a frame. Start the next clip at
        # the same moment, which rounds to its first frame in practice.
        resume = here.start + cut / fps - placements[nxt].start
        first = max(0, round(resume * fps))
        current = nxt


def frame_count(duration: float, fps: Fraction) -> int:
    return int(duration * fps)


def probe(path: Path) -> dict:
    result = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration:stream=codec_type,width,height,r_frame_rate",
            "-of",
            "json",
            str(path),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    info = json.loads(result.stdout)
    video = next(s for s in info["streams"] if s["codec_type"] == "video")
    has_audio = any(s["codec_type"] == "audio" for s in info["streams"])
    return {
        "duration": float(info["format"]["duration"]),
        "size": (video["width"], video["height"]),
        "fps": Fraction(video["r_frame_rate"]),
        "has_audio": has_audio,
    }


def decode_audio(path: Path, rate: int) -> np.ndarray:
    result = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(rate)]
        + ["-f", "f32le", "-"],
        capture_output=True,
        check=True,
    )
    return np.frombuffer(result.stdout, dtype=np.float32).astype(np.float64)


def render(
    clips: list[Path], segments: list[Segment], fps: Fraction, output: Path, crf: int
) -> None:
    used = sorted({s.clip for s in segments})
    input_index = {clip: n for n, clip in enumerate(used)}
    filters = []
    labels = []
    for n, seg in enumerate(segments):
        src = input_index[seg.clip]
        start = float(seg.first / fps)
        end = float(seg.stop / fps)
        # PlayStation exports have a variable frame rate. Resampling to a
        # constant one first makes frame N sit at N / fps, matching the audio cut.
        filters.append(
            f"[{src}:v]fps={fps},trim=start_frame={seg.first}:end_frame={seg.stop},"
            f"setpts=PTS-STARTPTS[v{n}]"
        )
        filters.append(
            f"[{src}:a]atrim=start={start:.6f}:end={end:.6f},asetpts=PTS-STARTPTS[a{n}]"
        )
        labels.append(f"[v{n}][a{n}]")
    filters.append(f"{''.join(labels)}concat=n={len(segments)}:v=1:a=1[v][a]")

    command = ["ffmpeg", "-v", "error", "-stats", "-y"]
    for clip in used:
        command += ["-i", str(clips[clip])]
    command += ["-filter_complex", ";".join(filters), "-map", "[v]", "-map", "[a]"]
    command += ["-c:v", "libx264", "-crf", str(crf), "-preset", "medium"]
    command += ["-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", AUDIO_BITRATE]
    command += ["-movflags", "+faststart", str(output)]
    subprocess.run(command, check=True)


def describe(
    clips: list[Path],
    placements: list[Placement],
    segments: list[Segment],
    fps: Fraction,
) -> str:
    lines = ["Clips:"]
    for i, (clip, p) in enumerate(zip(clips, placements)):
        if i == 0:
            how = "first clip"
        elif p.score is None:
            how = "NO SEAM: appended after the clips before it"
        else:
            offset = p.start - placements[p.matched].start
            how = (
                f"starts {offset:.3f}s into clip {p.matched + 1} (score {p.score:.3f})"
            )
        lines.append(f"  {i + 1}. {clip.name}: {how}")
    used = {s.clip for s in segments}
    skipped = [i + 1 for i in range(len(clips)) if i not in used]
    if skipped:
        lines.append(f"Left out, fully covered by other clips: {skipped}")
    lines.append("Output:")
    total = 0
    for seg in segments:
        lines.append(
            f"  clip {seg.clip + 1}: {float(seg.first / fps):.3f}s"
            f" to {float(seg.stop / fps):.3f}s"
        )
        total += seg.stop - seg.first
    lines.append(f"  total {float(total / fps):.3f}s")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("clips", nargs="+", type=Path, help="clips, in order")
    parser.add_argument("-o", "--output", type=Path, help="output .mp4")
    parser.add_argument(
        "-n", "--dry-run", action="store_true", help="print the plan only"
    )
    parser.add_argument("--min-score", type=float, default=DEFAULT_MIN_SCORE)
    parser.add_argument("--crf", type=int, default=DEFAULT_CRF)
    args = parser.parse_args()

    if not args.dry_run and args.output is None:
        parser.error("--output is required unless --dry-run is given")
    if len(args.clips) < 2:
        parser.error("give at least two clips")

    infos = [probe(c) for c in args.clips]
    sizes = {i["size"] for i in infos}
    rates = {i["fps"] for i in infos}
    if len(sizes) > 1 or len(rates) > 1:
        print("error: clips differ in resolution or frame rate", file=sys.stderr)
        return 1
    missing = [c.name for c, i in zip(args.clips, infos) if not i["has_audio"]]
    if missing:
        print(f"error: no audio track, cannot match: {missing}", file=sys.stderr)
        return 1

    fps = rates.pop()
    audio = [decode_audio(c, MATCH_RATE) for c in args.clips]
    durations = [i["duration"] for i in infos]
    placements = place_clips(audio, durations, MATCH_RATE, args.min_score)
    segments = plan_segments(placements, fps)
    print(describe(args.clips, placements, segments, fps))

    if args.dry_run:
        return 0
    render(args.clips, segments, fps, args.output, args.crf)
    print(f"Wrote {args.output}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
