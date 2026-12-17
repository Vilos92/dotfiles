"""Seam-finding tests on synthetic audio. Run: uv run --no-project --with numpy --with scipy --with pytest pytest stitch-clips"""

import sys
from fractions import Fraction
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from stitch_clips import (  # noqa: E402
    DEFAULT_MIN_SCORE,
    Segment,
    locate,
    place_clips,
    plan_segments,
)

RATE = 1000
FPS = Fraction(60)
CLIP_SECONDS = 30


def recording(seconds: float, seed: int) -> np.ndarray:
    """Noise stands in for game audio: it matches only at its true offset."""
    return np.random.default_rng(seed).standard_normal(round(seconds * RATE))


def cut(source: np.ndarray, start: float, seconds: float = CLIP_SECONDS) -> np.ndarray:
    return source[round(start * RATE) : round((start + seconds) * RATE)]


def stitch(clips: list[np.ndarray]) -> tuple[list, list[Segment]]:
    durations = [len(c) / RATE for c in clips]
    placements = place_clips(clips, durations, RATE, DEFAULT_MIN_SCORE)
    return placements, plan_segments(placements, FPS)


def test_locate_finds_the_overlap():
    source = recording(60, seed=1)
    found = locate(cut(source, 0), cut(source, 16.02), RATE, DEFAULT_MIN_SCORE)
    assert found is not None
    offset, score = found
    assert abs(offset - 16.02) < 1 / RATE
    assert score > 0.99


def test_locate_rejects_unrelated_audio():
    a = recording(30, seed=1)
    b = recording(30, seed=2)
    assert locate(a, b, RATE, DEFAULT_MIN_SCORE) is None


def test_redundant_clip_is_left_out():
    # The PlayStation case: clip 3 is covered by clips 2 and 4 together.
    source = recording(80, seed=3)
    starts = [0, 16.02, 36.04, 39.04]
    placements, segments = stitch([cut(source, s) for s in starts])

    assert [round(p.start, 3) for p in placements] == starts
    assert [s.clip for s in segments] == [0, 1, 3]
    assert segments[0] == Segment(0, 0, round(16.02 * FPS))
    assert segments[1] == Segment(1, 0, round(23.02 * FPS))
    assert segments[2].first == 0


def test_clip_without_seam_is_appended():
    first = recording(30, seed=4)
    second = recording(30, seed=5)
    placements, segments = stitch([first, second])

    assert placements[1].score is None
    assert placements[1].start == placements[0].end
    assert [(s.clip, s.first) for s in segments] == [(0, 0), (1, 0)]
    assert segments[0].stop == CLIP_SECONDS * FPS


def test_short_overlap_still_joins():
    # Too short for the confirming window, so only the primary one decides.
    source = recording(60, seed=6)
    starts = [0, 27]
    placements, segments = stitch([cut(source, s) for s in starts])

    assert placements[1].score is not None
    assert segments[0].stop == 27 * FPS
