import type { Tint } from '../frame';

/** Natural colours for everybody who is not in the game. Whoever joins takes theirs along to COLOR in palette.ts. */
const coats = {
  // drawn first
  chameleon: ['#58ad5e', '#2b6b3a'], snail: ['#cf9f6a', '#7a4f33'], frog: ['#5fb548', '#2f6e2c'], crab: ['#dd6f55', '#8f3a33'], goat: ['#cdbfa8', '#7f6c58'],
  owl: ['#b28a5f', '#6b4a32'], jelly: ['#c3a0dc', '#7d5ba6'], yak: ['#80583d', '#472e22'], amethyst: ['#a184d4', '#5d4593'], ostrich: ['#a58f86', '#5d4a48'],
  dachshund: ['#b8703a', '#6b3a1f'], goldfish: ['#f5933a', '#2f709c'], dust: ['#aaa3a0', '#69625f'], greycat: ['#8b93a0', '#505764'], trio: ['#c08e62', '#74503a'],
  // drawn later
  flamingo: ['#f493a4', '#bb4f70'], viper: ['#48a878', '#1f664c'], egg: ['#ecd9ae', '#a8875a'], panda: ['#ece5da', '#453f4a'], mole: ['#8b7987', '#4f414e'],
  moose: ['#9c6b45', '#583a27'], giraffe: ['#e3ad5c', '#90572a'], duck: ['#f1e8d3', '#e58a2b'], axolotl: ['#f2aaa8', '#c45a70'], hamster: ['#dca066', '#8e582f'],
  dinosaur: ['#8fa05a', '#53632f'], anteater: ['#9a8a7f', '#4c403d'], spider: ['#96705f', '#523a35'], cloud: ['#a4bdd6', '#5a7696'], penguin: ['#566b86', '#2f3c50'],
  sloth: ['#ab9474', '#66533e'], elephant: ['#9ba4b2', '#5d6675'], kangaroo: ['#c98d5f', '#7f4e33'], seal: ['#7790a0', '#43586a'], raccoon: ['#9b9794', '#413c45'],
} as const;

export const COAT = Object.fromEntries(Object.entries(coats).map(([name, [color, shade]]) => [name, { color, shade }])) as Record<keyof typeof coats, Tint>;
