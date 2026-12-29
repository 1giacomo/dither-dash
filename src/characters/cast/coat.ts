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
  // not animals
  mug: ['#5fa39b', '#5a3622'], cookie: ['#cf9550', '#6a3d20'], corn: ['#f0be45', '#a8701f'], toadstool: ['#cb4437', '#7c241f'], sock: ['#7d8f5a', '#a5532f'],
  toaster: ['#aeb9c2', '#8a5530'], disk: ['#5c72ad', '#33406e'], bulb: ['#f6dc78', '#8d7a5c'], fire: ['#f58b2e', '#74452a'], pointer: ['#eceff2', '#8b93a3'],
  clock: ['#3f9a94', '#235a5c'], balloon: ['#dd566b', '#8c2f47'], cactus: ['#5f9f55', '#2f6138'], chest: ['#a8703a', '#58381f'], brick: ['#b9593f', '#7b3829'],
  paper: ['#efe7d3', '#7f8db0'],
  // variants of the animals
  boneRabbit: ['#ece2c8', '#b89a88'], boneGiraffe: ['#eadfc0', '#b5473a'], boneCat: ['#e6ddca', '#9a8b70'], boneDog: ['#ece2c8', '#8f5a36'], fossil: ['#cfae7a', '#6f4c2e'],
  fishbone: ['#dfe3d8', '#5f8799'], ghost: ['#dce8f2', '#8aa9cf'], lcd: ['#b9c65a', '#3d4a24'], arcade: ['#5b8fd0', '#2f4f8a'], terminal: ['#86d38a', '#3f7f55'],
  balloonDog: ['#d65c9e', '#8d2f6a'], tin: ['#6ea852', '#b98b3a'], plush: ['#7c98b8', '#c7775a'], ice: ['#a9d5e8', '#2f3b58'], undead: ['#9db06c', '#6e4a5e'],
  linen: ['#ddd0ae', '#a97b45'], sheep: ['#ebe4d6', '#66768b'], sky: ['#34457f', '#93a8e0'],
} as const;

export const COAT = Object.fromEntries(Object.entries(coats).map(([name, [color, shade]]) => [name, { color, shade }])) as Record<keyof typeof coats, Tint>;
