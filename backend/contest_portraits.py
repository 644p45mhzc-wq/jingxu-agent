"""Resolve AI interpretations against the material collected for one competition."""
import json
import logging
from pathlib import Path
from typing import Annotated
from urllib.parse import urlsplit

from pydantic import BaseModel, Field


PORTRAIT_DIR = Path(__file__).with_name('portrait_data')
Text = Annotated[str, Field(min_length=1, max_length=1000)]


class PortraitTerm(BaseModel):
    label: Text
    label_en: Text
    meaning: Text
    meaning_en: Text
    field: Text
    quote: Text


class Portrait(BaseModel):
    summary: Text
    summary_en: Text
    terms: list[PortraitTerm] = Field(min_length=4, max_length=6)


def source_material(contest, excerpts):
    material = {}

    def add(field, text, title, url=None, kind='catalog'):
        if text:
            material[field] = dict(text=text, source_title=title, source_url=url, source_kind=kind)

    for field, title in [('description', '赛事简介'), ('scope', '赛项范围'),
                         ('fit_reason', '适合人群'), ('pending', '待核对事项')]:
        add(field, contest.get(field), title)
    for i, stage in enumerate(contest.get('learning_path', [])):
        for field in ('stage', 'action', 'deliverable'):
            add(f'learning_path.{i}.{field}', stage.get(field), '备赛路径 · ' + stage['stage'])
    for i, event in enumerate(contest.get('timeline', [])):
        add(f'timeline.{i}.detail', event.get('detail'), '赛程整理 · ' + event['label'], event.get('source'))
    for i, resource in enumerate(contest.get('resources', [])):
        add(f'resources.{i}.note', resource.get('note'), '资料架 · ' + resource['title'], resource.get('url'))
    for i, excerpt in enumerate(excerpts):
        url = urlsplit(excerpt['url'])
        if url.scheme != 'https' or not url.hostname:
            raise ValueError('Published excerpts require an HTTPS source')
        kind = excerpt['kind']
        if kind not in ('official', 'interview'):
            raise ValueError('Unknown evidence type')
        add(f'excerpts.{i}', excerpt['text'], excerpt['title'], excerpt['url'], kind)
    return material


def resolve_portrait(draft, material):
    portrait = Portrait.model_validate(draft)
    terms = []
    seen = set()
    for term in portrait.terms:
        source = material.get(term.field)
        if not source or not term.quote.strip() or term.quote not in source['text']:
            raise ValueError('Unmatched evidence for ' + term.field)
        if term.label in seen:
            raise ValueError('Duplicate keyword')
        seen.add(term.label)
        terms.append({
            **term.model_dump(exclude={'field'}),
            **{key: source[key] for key in ('source_title', 'source_url', 'source_kind')},
        })
    return dict(summary=portrait.summary, summary_en=portrait.summary_en, terms=terms)


def contest_portrait(contest):
    try:
        snapshot = json.loads((PORTRAIT_DIR / (contest['id'] + '.json')).read_text(encoding='utf-8'))
        return resolve_portrait(snapshot, source_material(contest, snapshot['excerpts']))
    except FileNotFoundError:
        return None
    except (OSError, KeyError, TypeError, ValueError):
        # A stale citation disables this portrait without blocking plans or chat.
        logging.getLogger(__name__).warning('Invalid portrait for contest %s', contest['id'])
        return None
