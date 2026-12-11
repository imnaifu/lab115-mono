// Pictures for the order card, drawn flat on a canvas: what to order, as pictures only (never
// English), so choosing the right line means connecting the picture to the word heard.

import type { DrinkId, Extra, Milk, Pastry, Size } from './dialogue';

export type IconId =
  | `drink:${DrinkId}`
  | `size:${Size}`
  | 'temp:hot'
  | 'temp:iced'
  | `milk:${Milk}`
  | 'place:here'
  | 'place:to-go'
  | 'pay:card'
  | 'pay:cash'
  | `pastry:${Pastry}`
  | 'warm:yes'
  | 'warm:no'
  | `extra:${Extra}`;

const SIZE = 96;
const INK = '#4a3428';
const CUP = '#f7f4ee';
const COFFEE = '#6a4430';
const MILKY = '#c99f72';

const cache = new Map<IconId, string>();

/** The picture, as a data URL (drawn once). */
export function icon(id: IconId): string {
  let url = cache.get(id);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d')!;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    draw(ctx, id);
    url = canvas.toDataURL('image/png');
    cache.set(id, url);
  }
  return url;
}

function shape(ctx: CanvasRenderingContext2D, fill: string | null, stroke: string | null, path: () => void, width = 4): void {
  ctx.beginPath();
  path();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

/** A cup seen from the side, slightly from above: x is its centre, its rim at `top`. */
function cupSide(ctx: CanvasRenderingContext2D, x: number, top: number, width: number, height: number, fill = CUP): void {
  const bottom = top + height;
  shape(ctx, fill, INK, () => {
    ctx.moveTo(x - width / 2, top);
    ctx.lineTo(x - width * 0.38, bottom);
    ctx.lineTo(x + width * 0.38, bottom);
    ctx.lineTo(x + width / 2, top);
    ctx.closePath();
  });
}

/** A round cup with a handle and saucer; `surface` draws on the drink at the rim. */
function teaCup(ctx: CanvasRenderingContext2D, drink: string, surface?: () => void): void {
  shape(ctx, CUP, INK, () => ctx.ellipse(48, 78, 36, 8, 0, 0, Math.PI * 2));
  shape(ctx, CUP, INK, () => {
    ctx.moveTo(20, 40);
    ctx.quadraticCurveTo(22, 76, 48, 76);
    ctx.quadraticCurveTo(74, 76, 76, 40);
    ctx.closePath();
  });
  shape(ctx, null, INK, () => ctx.arc(80, 54, 9, -Math.PI / 2, Math.PI / 2), 5);
  shape(ctx, drink, INK, () => ctx.ellipse(48, 40, 28, 8, 0, 0, Math.PI * 2), 3);
  surface?.();
}

function steam(ctx: CanvasRenderingContext2D, colour = '#d0c3b4'): void {
  for (const x of [38, 52]) {
    shape(ctx, null, colour, () => {
      ctx.moveTo(x, 28);
      ctx.bezierCurveTo(x - 8, 20, x + 8, 14, x, 6);
    }, 4);
  }
}

/** A milk carton with a picture on its front. */
function carton(ctx: CanvasRenderingContext2D, colour: string, emblem: () => void): void {
  shape(ctx, '#ffffff', INK, () => {
    ctx.moveTo(26, 34);
    ctx.lineTo(70, 34);
    ctx.lineTo(70, 88);
    ctx.lineTo(26, 88);
    ctx.closePath();
  });
  shape(ctx, colour, INK, () => {
    ctx.moveTo(26, 34);
    ctx.lineTo(36, 14);
    ctx.lineTo(60, 14);
    ctx.lineTo(70, 34);
    ctx.closePath();
  });
  shape(ctx, colour, null, () => ctx.rect(28, 70, 40, 16));
  emblem();
}

function draw(ctx: CanvasRenderingContext2D, id: IconId): void {
  switch (id) {
    case 'drink:latte':
      // A tall glass: espresso under milk, a leaf of foam on top.
      shape(ctx, MILKY, INK, () => {
        ctx.moveTo(26, 16);
        ctx.lineTo(32, 88);
        ctx.lineTo(64, 88);
        ctx.lineTo(70, 16);
        ctx.closePath();
      });
      shape(ctx, COFFEE, null, () => ctx.rect(31, 66, 34, 20));
      shape(ctx, '#f6ede0', null, () => ctx.rect(28, 18, 40, 14));
      shape(ctx, null, INK, () => {
        ctx.moveTo(26, 16);
        ctx.lineTo(32, 88);
        ctx.lineTo(64, 88);
        ctx.lineTo(70, 16);
        ctx.closePath();
      });
      shape(ctx, null, MILKY, () => {
        ctx.moveTo(40, 25);
        ctx.quadraticCurveTo(48, 19, 56, 25);
        ctx.quadraticCurveTo(48, 31, 40, 25);
      }, 3);
      return;
    case 'drink:cappuccino':
      teaCup(ctx, '#f6ede0', () => {
        // A dome of foam, dusted with cocoa.
        shape(ctx, '#f6ede0', INK, () => {
          ctx.moveTo(22, 40);
          ctx.quadraticCurveTo(48, 6, 74, 40);
          ctx.closePath();
        }, 3);
        for (const [x, y] of [[40, 30], [50, 24], [58, 32], [46, 36], [36, 37]]) shape(ctx, '#8a5a3c', null, () => ctx.arc(x, y, 2.5, 0, Math.PI * 2));
      });
      return;
    case 'drink:americano':
      teaCup(ctx, '#3b2418');
      steam(ctx);
      return;
    case 'drink:mocha':
      teaCup(ctx, '#7a4a32', () => {
        // Whipped cream with a chocolate drizzle.
        for (const [x, y, r] of [[36, 34, 11], [60, 34, 11], [48, 26, 13]]) shape(ctx, '#ffffff', INK, () => ctx.arc(x, y, r, Math.PI, 0), 3);
        shape(ctx, null, '#5a3022', () => {
          ctx.moveTo(32, 30);
          ctx.lineTo(42, 22);
          ctx.lineTo(50, 30);
          ctx.lineTo(58, 22);
          ctx.lineTo(66, 30);
        }, 3);
      });
      return;
    case 'drink:tea':
      teaCup(ctx, '#c98a3e', () => {
        // The tea bag's string and tag over the rim.
        shape(ctx, null, INK, () => {
          ctx.moveTo(62, 40);
          ctx.quadraticCurveTo(72, 20, 64, 12);
        }, 2);
        shape(ctx, '#e0483e', INK, () => ctx.rect(56, 6, 14, 12), 2);
      });
      return;
    case 'size:small':
    case 'size:medium':
    case 'size:large': {
      const sizes: Size[] = ['small', 'medium', 'large'];
      const chosen = sizes.indexOf(id.slice(5) as Size);
      sizes.forEach((_, index) => {
        const height = 30 + index * 14;
        cupSide(ctx, 18 + index * 28 + index * 2, 88 - height, 18 + index * 4, height, index === chosen ? '#c8553d' : '#efe6d8');
      });
      return;
    }
    case 'temp:hot':
      cupSide(ctx, 48, 40, 44, 48);
      steam(ctx, '#e0483e');
      return;
    case 'temp:iced':
      cupSide(ctx, 48, 22, 50, 66, '#e5f3f8');
      for (const [x, y] of [[36, 30], [52, 36], [42, 50], [56, 56]]) {
        shape(ctx, '#ffffff', '#6fa9c9', () => ctx.rect(x - 7, y - 7, 14, 14), 3);
      }
      return;
    case 'milk:whole-milk':
      carton(ctx, '#4f86c6', () => {
        // Cow spots.
        for (const [x, y, r] of [[38, 48, 6], [56, 56, 5], [44, 62, 4]]) shape(ctx, '#2e2a28', null, () => ctx.arc(x, y, r, 0, Math.PI * 2));
      });
      return;
    case 'milk:oat-milk':
      carton(ctx, '#e2b84f', () => {
        // An ear of oats.
        shape(ctx, null, '#8a6a2e', () => {
          ctx.moveTo(48, 68);
          ctx.lineTo(48, 40);
        }, 3);
        for (const [x, y, side] of [[44, 46, -1], [52, 50, 1], [44, 56, -1], [52, 60, 1]]) {
          shape(ctx, '#e8c977', '#8a6a2e', () => ctx.ellipse(x, y, 4, 7, side * 0.6, 0, Math.PI * 2), 2);
        }
      });
      return;
    case 'milk:almond-milk':
      carton(ctx, '#a97a54', () => {
        shape(ctx, '#b07a4c', INK, () => {
          ctx.moveTo(48, 42);
          ctx.quadraticCurveTo(62, 54, 48, 68);
          ctx.quadraticCurveTo(34, 54, 48, 42);
        }, 3);
      });
      return;
    case 'place:here':
      // A mug on a table.
      shape(ctx, '#c9a77f', INK, () => ctx.rect(10, 70, 76, 10));
      cupSide(ctx, 44, 34, 40, 36);
      shape(ctx, null, INK, () => ctx.arc(66, 50, 9, -Math.PI / 2, Math.PI / 2), 5);
      return;
    case 'place:to-go':
      // A take-away cup with a lid, and an arrow out of the door.
      cupSide(ctx, 38, 26, 40, 58);
      shape(ctx, '#ffffff', INK, () => ctx.rect(16, 18, 44, 10));
      shape(ctx, '#b88a5a', INK, () => ctx.rect(21, 46, 34, 14), 3);
      shape(ctx, null, '#c8553d', () => {
        ctx.moveTo(64, 56);
        ctx.lineTo(88, 56);
        ctx.moveTo(80, 48);
        ctx.lineTo(88, 56);
        ctx.lineTo(80, 64);
      }, 5);
      return;
    case 'pay:card':
      shape(ctx, '#4f86c6', INK, () => ctx.rect(12, 26, 72, 46));
      shape(ctx, '#2e2a28', null, () => ctx.rect(12, 36, 72, 9));
      shape(ctx, '#f2c94c', INK, () => ctx.rect(20, 52, 14, 10), 2);
      return;
    case 'pay:cash':
      for (const offset of [8, 0]) {
        shape(ctx, '#8fbf7f', INK, () => ctx.rect(10 + offset, 30 - offset, 70, 38));
        shape(ctx, null, '#4f7a45', () => ctx.arc(45 + offset, 49 - offset, 10, 0, Math.PI * 2), 3);
      }
      return;
    case 'pastry:croissant':
      shape(ctx, '#d99a4e', INK, () => {
        ctx.moveTo(14, 64);
        ctx.quadraticCurveTo(48, 6, 82, 64);
        ctx.quadraticCurveTo(70, 54, 64, 66);
        ctx.quadraticCurveTo(48, 40, 32, 66);
        ctx.quadraticCurveTo(26, 54, 14, 64);
      });
      for (const x of [34, 48, 62]) shape(ctx, null, '#a8662c', () => {
        ctx.moveTo(x - 4, 34 + Math.abs(x - 48) * 0.5);
        ctx.lineTo(x + 4, 50 + Math.abs(x - 48) * 0.3);
      }, 3);
      return;
    case 'pastry:muffin':
      shape(ctx, '#e9d6b4', INK, () => {
        ctx.moveTo(24, 50);
        ctx.lineTo(30, 86);
        ctx.lineTo(66, 86);
        ctx.lineTo(72, 50);
        ctx.closePath();
      });
      for (const x of [38, 48, 58]) shape(ctx, null, '#c9b48e', () => {
        ctx.moveTo(x, 54);
        ctx.lineTo(x, 84);
      }, 2);
      shape(ctx, '#a2643d', INK, () => {
        ctx.moveTo(18, 52);
        ctx.quadraticCurveTo(48, 0, 78, 52);
        ctx.closePath();
      });
      for (const [x, y] of [[38, 34], [56, 30], [48, 42], [62, 44]]) shape(ctx, '#4a4a8a', null, () => ctx.arc(x, y, 4, 0, Math.PI * 2));
      return;
    case 'pastry:bagel':
      shape(ctx, '#c98a4a', INK, () => ctx.ellipse(48, 52, 36, 28, 0, 0, Math.PI * 2));
      shape(ctx, '#ffffff', INK, () => ctx.ellipse(48, 52, 11, 8, 0, 0, Math.PI * 2));
      for (const [x, y] of [[26, 44], [66, 40], [34, 68], [60, 66], [48, 32]]) shape(ctx, '#f4ead2', null, () => ctx.ellipse(x, y, 3, 1.5, 0.5, 0, Math.PI * 2));
      return;
    case 'pastry:cookie':
      shape(ctx, '#d9a35f', INK, () => ctx.arc(48, 50, 34, 0, Math.PI * 2));
      for (const [x, y] of [[36, 40], [56, 36], [46, 56], [62, 58], [32, 60]]) shape(ctx, '#4a2e22', null, () => ctx.rect(x - 4, y - 4, 8, 8));
      return;
    case 'warm:yes':
    case 'warm:no':
      // A flame; crossed out for "not warmed up".
      shape(ctx, '#f29a3d', INK, () => {
        ctx.moveTo(48, 12);
        ctx.bezierCurveTo(70, 36, 76, 60, 64, 76);
        ctx.quadraticCurveTo(48, 92, 32, 76);
        ctx.bezierCurveTo(20, 60, 30, 44, 40, 34);
        ctx.quadraticCurveTo(42, 48, 50, 50);
        ctx.quadraticCurveTo(48, 30, 48, 12);
      });
      shape(ctx, '#f2c94c', null, () => ctx.ellipse(48, 70, 9, 12, 0, 0, Math.PI * 2));
      if (id === 'warm:no') {
        shape(ctx, null, '#ffffff', () => {
          ctx.moveTo(14, 14);
          ctx.lineTo(82, 82);
        }, 13);
        shape(ctx, null, '#e0483e', () => {
          ctx.moveTo(14, 14);
          ctx.lineTo(82, 82);
        }, 7);
      }
      return;
    case 'extra:lid':
      shape(ctx, '#ffffff', INK, () => ctx.ellipse(48, 56, 38, 14, 0, 0, Math.PI * 2));
      shape(ctx, '#ffffff', INK, () => ctx.ellipse(48, 48, 28, 10, 0, 0, Math.PI * 2));
      shape(ctx, INK, null, () => ctx.ellipse(56, 46, 6, 2.5, 0, 0, Math.PI * 2));
      return;
    case 'extra:sleeve':
      shape(ctx, '#b88a5a', INK, () => {
        ctx.moveTo(18, 30);
        ctx.lineTo(78, 30);
        ctx.lineTo(72, 66);
        ctx.lineTo(24, 66);
        ctx.closePath();
      });
      shape(ctx, null, '#8a6040', () => {
        ctx.moveTo(30, 40);
        ctx.lineTo(66, 40);
        ctx.moveTo(32, 56);
        ctx.lineTo(64, 56);
      }, 3);
      return;
    case 'extra:straw':
      shape(ctx, null, INK, () => {
        ctx.moveTo(30, 86);
        ctx.lineTo(56, 18);
        ctx.lineTo(74, 10);
      }, 14);
      shape(ctx, null, '#5aa56b', () => {
        ctx.moveTo(30, 86);
        ctx.lineTo(56, 18);
        ctx.lineTo(74, 10);
      }, 8);
      return;
    case 'extra:napkin':
      for (const offset of [8, 0]) {
        shape(ctx, '#ffffff', INK, () => {
          ctx.moveTo(18 + offset, 26 + offset);
          ctx.lineTo(74 + offset, 22 + offset);
          ctx.lineTo(70 + offset, 74 + offset);
          ctx.lineTo(16 + offset, 70 + offset);
          ctx.closePath();
        });
      }
      shape(ctx, null, '#d0c8bc', () => {
        ctx.moveTo(24, 48);
        ctx.lineTo(68, 46);
      }, 3);
      return;
  }
}
