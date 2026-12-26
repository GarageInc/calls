/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import help from './Help.tsx?raw';

const css = readFileSync(resolve('src/App.css'), 'utf8');
const callCss = readFileSync(resolve('src/call.css'), 'utf8');
const wallpaper = readFileSync(resolve('public/wallpaper.jpg'));

describe('фон рабочего стола', () => {
  it('стол стоит на том же фото, что и кабинет', () => {
    expect(css).toContain("url('/wallpaper.jpg')");
    expect(css).toContain('center / cover no-repeat');
    expect(css).not.toContain('#62ad3f 47%');
    expect(callCss).toContain("url('/wallpaper.jpg')");
    expect(wallpaper.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    expect(wallpaper.byteLength).toBeGreaterThan(50_000);
  });

  it('справка называет автора фото и лицензию', () => {
    expect(help).toContain('Marco Rosanova');
    expect(help).toContain('CC BY 3.0');
    expect(help).toContain('https://commons.wikimedia.org/wiki/File:Xp_Reloaded_(67866923).jpeg');
  });
});
