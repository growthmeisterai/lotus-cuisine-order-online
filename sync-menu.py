"""Refresh the development snapshot from the restaurant's public Toast page.
This is not the authenticated Toast API. Public page structure can change.
"""
import datetime
import json
from pathlib import Path
import re
import urllib.request

SOURCE = 'https://lotuscuisineofindia.toast.site/order'

def main():
    with urllib.request.urlopen(SOURCE, timeout=30) as response:
        html = response.read().decode('utf-8')
    marker = re.search(r'window\.__OO_STATE__\s*=\s*', html)
    if not marker:
        raise RuntimeError('Toast menu format changed; existing snapshot preserved.')
    state, _ = json.JSONDecoder().raw_decode(html[marker.end():])
    menus = []
    for menu in state.values():
        if not isinstance(menu, dict) or menu.get('__typename') != 'Menu' or not menu.get('groups'):
            continue
        groups = []
        for group in menu['groups']:
            items = []
            for item in group['items']:
                items.append(dict(id=item['guid'], name=item['name'], description=item.get('description') or '', prices=item.get('prices', []), outOfStock=item.get('outOfStock', False), image=(item.get('imageUrls') or {}).get('small'), hasModifiers=item.get('hasModifiers', False)))
            groups.append(dict(id=group['guid'], name=group['name'], items=items))
        menus.append(dict(id=menu['id'], name=menu['name'], groups=groups))
    if not menus:
        raise RuntimeError('No menus returned; existing snapshot preserved.')
    data = dict(source=SOURCE, fetchedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(), mode='public-menu-snapshot', menus=menus)
    target = Path(__file__).with_name('menu.json')
    temporary = target.with_suffix('.json.tmp')
    temporary.write_text(json.dumps(data, indent=2))
    temporary.replace(target)
    print(f'Refreshed {len(menus)} menus.')

if __name__ == '__main__':
    main()
