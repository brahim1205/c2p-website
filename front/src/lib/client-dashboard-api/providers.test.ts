import { expect, it } from 'vitest';
import { uniqueLabels } from './providers';

it('n’affiche chaque catégorie qu’une fois', () => {
  expect(uniqueLabels(['artisanat', 'Artisanat', null, 'Réparation fuite'])).toEqual(['Artisanat', 'Réparation fuite']);
});
