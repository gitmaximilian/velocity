import type { Recipe } from './Bank';
import { effectRecipes } from './effects';
import { gunRecipes } from './guns';

export const allRecipes = (): Record<string, Recipe> => ({ ...effectRecipes(), ...gunRecipes() });
