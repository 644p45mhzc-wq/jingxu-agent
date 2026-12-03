"""Browser configuration for the Supabase-backed competition knowledge base."""
import base64
import json
import os
import re
from urllib.parse import urlsplit

from fastapi import APIRouter

router = APIRouter()


def _public_key(key):
    if key.startswith('sb_publishable_'):
        return bool(re.fullmatch(r'sb_publishable_[A-Za-z0-9_-]+', key))
    # A project's legacy anon key is also safe to publish. Never return a
    # service-role JWT, secret key or unrelated credential from this endpoint.
    if not re.fullmatch(r'[\w-]+\.[\w-]+\.[\w-]+', key, re.ASCII):
        return False
    try:
        _, payload, _ = key.split('.')
        claims = json.loads(base64.urlsafe_b64decode(payload + '=' * (-len(payload) % 4)))
        return isinstance(claims, dict) and claims.get('role') == 'anon'
    except (ValueError, TypeError):
        return False


@router.get('/api/knowledge/config')
def knowledge_config():
    url = os.environ.get('SUPABASE_URL', '').strip().rstrip('/')
    key = os.environ.get('SUPABASE_PUBLISHABLE_KEY', '').strip()
    empty = {'configured': False, 'url': None, 'publishable_key': None}
    if not url or not key:
        return {**empty, 'reason': 'missing'}
    try:
        parsed = urlsplit(url)
        local = parsed.hostname in ('localhost', '127.0.0.1', '::1')
        valid = parsed.hostname and (parsed.scheme == 'https' or (local and parsed.scheme == 'http'))
        if not valid or parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment:
            return {**empty, 'reason': 'invalid'}
        parsed.port  # Reject malformed port values before passing the URL to the browser.
    except ValueError:
        return {**empty, 'reason': 'invalid'}
    if not _public_key(key):
        return {**empty, 'reason': 'invalid'}
    return {'configured': True, 'url': url, 'publishable_key': key}
