"""Tiny keyword retriever over the bundled manuals (3 appliances, so no vector store needed)."""
from __future__ import annotations

import re
from functools import lru_cache

from src import config
from src.models.schemas import Appliance

STOP = {"the", "a", "an", "is", "it", "and", "or", "of", "to", "in", "on", "my", "not", "with", "from", "for", "this", "that", "are", "be"}


@lru_cache(maxsize=8)
def _sections(manual_file: str) -> tuple[str, ...]:
    path = config.MANUALS_DIR / manual_file
    if not path.exists():
        return ()
    parts = re.split(r"(?m)^## ", path.read_text(encoding="utf-8"))
    return tuple(("## " + p).strip() for p in parts[1:] if p.strip())


def _tokens(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z]{3,}", text.lower()) if w not in STOP}


def search(appliance: Appliance, query: str, k: int = 4) -> list[str]:
    if not appliance.manual_file:
        return ["No bundled manufacturer manual for this model. Rely on visual observations and general appliance safety; stay conservative if model-specific specs are needed."]
    sections = _sections(appliance.manual_file)
    if not sections:
        return ["No bundled manufacturer manual for this model. Rely on visual observations and general appliance safety; stay conservative if model-specific specs are needed."]
    q = _tokens(query)
    scored = sorted(((len(q & _tokens(s)), s) for s in sections), key=lambda x: -x[0])
    picked = [s for score, s in scored[:k] if score > 0]
    return picked or list(sections[:2])
