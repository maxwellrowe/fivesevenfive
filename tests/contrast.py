"""Check semantic text pairs and control boundaries in both themes."""
from pathlib import Path
import re

def luminance(color):
    values = [int(color[i:i+2], 16) / 255 for i in (1, 3, 5)]
    values = [v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in values]
    return sum(v*w for v, w in zip(values, [.2126, .7152, .0722]))

def contrast(a, b):
    lo, hi = sorted([luminance(a), luminance(b)])
    return (hi+.05)/(lo+.05)

def resolve(tokens, key):
    value = tokens['--color-'+key]
    return resolve(tokens, value[12:-1]) if value.startswith('var(--color-') else value

css = Path('style.css').read_text()
base = dict(re.findall(r'(--[\w-]+):([^;{}]+)', css.split('[data-bs-theme="dark"]')[0]))
dark = dict(base)
dark.update(dict(re.findall(r'(--[\w-]+):([^;{}]+)', css.split('[data-bs-theme="dark"]')[1].split('}')[0])))
pairs = [('text','background'), ('text-muted','background'), ('text-muted','surface'),
         ('accent-text','background'), ('accent-text','surface'), ('on-action','action'),
         ('on-action','action-hover'), ('success','success-bg'), ('notice','notice-bg'),
         ('on-avatar','avatar'), ('on-hero','hero'), ('hero-muted','hero'),
         ('on-highlight','hero-highlight')]
for theme, tokens in [('light',base), ('dark',dark)]:
    for fg,bg in pairs:
        ratio = contrast(resolve(tokens,fg),resolve(tokens,bg))
        assert ratio >= 4.5, (theme,fg,bg,ratio)
    for bg in ['background','surface']:
        assert contrast(resolve(tokens,'control-border'),resolve(tokens,bg)) >= 3
    print(f'{theme}: {len(pairs)} text pairs pass 4.5:1; control borders pass 3:1.')
