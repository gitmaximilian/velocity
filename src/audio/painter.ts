import { orders, render, type Painted } from './Bank';
import { allRecipes } from './recipes';

// Paints every sound of the game away from the picture and hands the samples over without copying them
const recipes = allRecipes();
const post = (m: Painted | null, move: Transferable[] = []): void =>
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(m, move);
for (const [key, take] of orders(recipes)) {
  const ears = render(key, recipes[key], take);
  post(
    { key, take, ears },
    ears.map((e) => e.buffer)
  );
}
post(null);
