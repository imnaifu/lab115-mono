# Avatar parts

The 工牌 avatar's parts (0.8.0): the Notion-style "Noto avatar" illustration pack by Felix Wong,
as shipped in Mayandev/notion-avatar (`public/avatar/preview/<part>/<n>.svg`), whose README says
"Assets licensed under CC0". The pack's own sale page (abstractlab.gumroad.com/l/noto-avatar)
states no licence and asks that it not be used for NFTs.

Each file is one part drawn on the same 1080 × 1080 canvas, so stacking them in order makes a face.
Number 0 of glasses, hair, accessories, details and beard is empty (none). The game doesn't read
these files: tools/build_avatar_parts.py packs them into scripts/avatar_parts.gd.
