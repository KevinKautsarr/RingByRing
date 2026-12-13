import { readFileSync } from 'node:fs';

test('story code never imports the ride modules directly', () => {
  const src = readFileSync('src/main.js', 'utf8');
  expect(src).not.toMatch(/from ['"]\.\/ride\//);
  expect(src).toMatch(/import\(['"]\.\/ride\/rideMode\.js['"]\)/);
});
