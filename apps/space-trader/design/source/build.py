"""把 plan.html、../整体设计.md 和 ../机制.md 打包成单个离线文件 ../第一版方案.html。之后在 server/ 里运行 npm run numbers 填入数值表。"""
import base64
import html
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
encoded = lambda path: base64.b64encode(path.read_bytes()).decode()


def inline(text):
    text = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', html.escape(text, quote=False))
    return re.sub(r'`(.+?)`', r'<b>\1</b>', text)


def markdown_html(markdown, name):
    """只支持这两份 .md 用到的写法：二级标题、段落、表格、列表（含一层缩进）和加粗。"""
    parts, titles = [], []
    for block in re.split(r'\n\s*\n', markdown.strip()):
        lines = block.split('\n')
        if lines[0].startswith('# '):
            parts.append(f'<h2><span>{inline(lines[0][2:])}</span></h2>')
        elif lines[0].startswith('## '):
            titles.append(lines[0][3:])
            parts.append(f'<h3 id="{name}-{len(titles)}">{inline(titles[-1])}</h3>')
        elif lines[0].startswith('|'):
            rows = [[inline(cell.strip()) for cell in line.strip('|').split('|')] for line in lines if not line.startswith('|---')]
            body = ''.join('<tr>' + ''.join(f'<{tag}>{cell}</{tag}>' for cell in row) + '</tr>' for tag, row in zip(['th'] + ['td'] * len(rows), rows))
            parts.append(f'<div class="scroll"><table>{body}</table></div>')
        elif re.match(r'(- |\d+\. )', lines[0]):
            tag = 'ul' if lines[0].startswith('- ') else 'ol'
            items = []
            for line in lines:
                text = inline(re.sub(r'^\s*(- |\d+\. )', '', line))
                if line.startswith('  '):
                    items[-1][1].append(f'<li>{text}</li>')
                else:
                    items.append((text, []))
            parts.append(f'<{tag}>' + ''.join(f'<li>{text}{"<ul>" + "".join(inner) + "</ul>" if inner else ""}</li>' for text, inner in items) + f'</{tag}>')
        else:
            parts.append(f'<p>{inline(block)}</p>')
    contents = '<ul class="toc">' + ''.join(f'<li><a href="#{name}-{i}">{inline(title)}</a></li>' for i, title in enumerate(titles, 1)) + '</ul>'
    return '\n'.join(parts[:2] + [contents] + parts[2:])


page = (HERE / 'plan.html').read_text()
for name, source in (('overview', '整体设计.md'), ('rule', '机制.md')):
    page = page.replace(f'<!--{name}-->', markdown_html((HERE.parent / source).read_text(), name))
page = page.replace('__FONT__', encoded(HERE.parents[1] / 'public/fonts/nunito-latin-800-normal.woff2'))
page = page.replace('__ASTRO__', encoded(HERE / 'astronaut.webp'))
(HERE.parent / '第一版方案.html').write_text(page)
