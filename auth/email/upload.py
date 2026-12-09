# Uploads out/email-templates.json (from build.py) to Logto, then reads the live set back.
# Needs a machine-to-machine app with the "Logto Management API access" role, its id and
# secret in ~/.config/secrets/logto.env (see the root README, "Sign-in"):
#   set -a; . ~/.config/secrets/logto.env; set +a; python3 -I auth/email/upload.py
# A PUT adds or replaces templates by (language, type); it never deletes one.
import base64
import collections
import json
import os
import pathlib
import sys
import urllib.error
import urllib.parse
import urllib.request

ENDPOINT = 'https://auth.lab115.com'
# The Management API of the tenant every site signs in to (self-hosted Logto's "default").
RESOURCE = 'https://default.logto.app/api'
# Cloudflare sits in front of auth.lab115.com and may turn away Python's default user agent.
USER_AGENT = 'lab115-email-templates'


def call(method: str, url: str, body: bytes | None = None, headers: dict | None = None):
    http_request = urllib.request.Request(url, data=body, method=method, headers={'User-Agent': USER_AGENT, **(headers or {})})
    try:
        with urllib.request.urlopen(http_request, timeout=30) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        sys.exit(f'{method} {url} -> {error.code} {error.read().decode(errors="replace")[:300]}')


def main() -> None:
    app_id = os.environ.get('LOGTO_M2M_APP_ID')
    app_secret = os.environ.get('LOGTO_M2M_APP_SECRET')
    if not app_id or not app_secret:
        sys.exit('LOGTO_M2M_APP_ID / LOGTO_M2M_APP_SECRET are not set (load ~/.config/secrets/logto.env first)')
    templates_file = pathlib.Path(__file__).parent / 'out' / 'email-templates.json'
    if not templates_file.exists():
        sys.exit('out/email-templates.json is missing: run build.py first')

    basic = base64.b64encode(f'{app_id}:{app_secret}'.encode()).decode()
    token = call(
        'POST',
        f'{ENDPOINT}/oidc/token',
        urllib.parse.urlencode({'grant_type': 'client_credentials', 'resource': RESOURCE, 'scope': 'all'}).encode(),
        {'Authorization': f'Basic {basic}', 'Content-Type': 'application/x-www-form-urlencoded'},
    )['access_token']
    bearer = {'Authorization': f'Bearer {token}'}

    saved = call('PUT', f'{ENDPOINT}/api/email-templates', templates_file.read_bytes(), {**bearer, 'Content-Type': 'application/json'})
    print('uploaded:', len(saved))
    live = call('GET', f'{ENDPOINT}/api/email-templates', headers=bearer)
    per_language = collections.Counter(template['languageTag'] for template in live)
    print('live:', len(live), dict(sorted(per_language.items())))


if __name__ == '__main__':
    main()
