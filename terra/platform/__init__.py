"""Terra Aperta as a platform: the five destinations (Hoy, Explorar, Observar, Participar, Mi mundo) around a place.

`catalog` holds the versioned local catalogue (guides, seasonal cards, routes, questions, protocols), `pages` draws the
static pages in Spanish and French, and `write(docs)` emits them with the public catalogue JSON. Nothing here reads
private data or calls a service: the pages read the published edition and the catalogue, and everything a person
records stays in their browser (docs/plataforma.js).
"""
from .pages import write  # noqa: F401
