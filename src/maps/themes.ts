import { COLOR } from '../design/palette';
import { SUNSET, type Theme } from '../design/theme';

/**
 * One look per world. `sky` holds all colors of its backdrop; what each one is
 * for is said in the world's file in ./worlds.
 *
 * Skies are middle tones or dark, never white: then the bright edge of the
 * ground, its darker body and the player all stand out from them.
 */

/** Sandstone at noon, under a dusty turquoise sky. */
export const PYRAMIDS: Theme = {
  id: 'pyramids', material: 'sandstone',
  sky: ['#79b3b9', '#aecdb6', '#f0dba0', '#deb06a', '#b98549', '#7c5230', '#fff1c4'],
  edge: '#fff6d6', light: '#e2a552', mid: '#bd7a35', dark: '#8a5226', deep: '#5f351c',
  line: '#6e4426', outline: '#2b170d', void: '#1d0f0a', voidSpark: COLOR.red,
};
/** A tiled station at night. The edge is the yellow safety line. */
export const METRO: Theme = {
  id: 'metro', material: 'tile',
  sky: ['#0b0d11', '#1b2227', '#2b363b', '#46555a', '#83908f', '#f2dfa6', '#2c6a50', '#c4742e'],
  edge: '#ffd21f', light: '#efeadb', mid: '#c2c0b4', dark: '#7f8583', deep: '#454d50',
  line: '#8b9698', outline: '#07080a', void: '#030304', voidSpark: COLOR.red,
};
/** A happy little forest in the morning. */
export const FOREST: Theme = {
  id: 'forest', material: 'wood',
  sky: ['#a9d5dc', '#f7f0c6', '#bcd68a', '#8dbb62', '#5f9850', '#3a6c42', '#fff8d8', '#f0a7a0'],
  edge: '#d6f25a', light: '#b87a41', mid: '#8b5630', dark: '#5f3921', deep: '#412617',
  line: '#4d8a34', outline: '#1b2414', void: '#10150d', voidSpark: COLOR.red,
};
/** Above the weather. */
export const CLOUDS: Theme = {
  id: 'clouds', material: 'cloud',
  sky: ['#6fa6d2', '#93c0e0', '#bcdaea', '#f8dfca', '#fff7e8', '#dd9f96', '#4d7ba8'],
  edge: '#ffffff', light: '#f3f6ff', mid: '#c9d4ee', dark: '#92a1cc', deep: '#6b78a8',
  line: '#4f638f', outline: '#23304f', void: '#1c2138', voidSpark: COLOR.red,
};
/** Rooftops between neon signs. */
export const CITY: Theme = {
  id: 'city', material: 'brick',
  sky: ['#0c0a1a', '#19132f', '#2f1f4c', '#54306a', '#f0569c', '#e9b15a', '#3d8f9c', '#e8dcc0'],
  edge: '#ffb0dc', light: '#b07a72', mid: '#875760', dark: '#5c3c4c', deep: '#3a2738',
  line: '#8a7396', outline: '#08060f', void: '#040308', voidSpark: COLOR.red,
};
/** The night shift in a big old hall. */
export const FACTORY: Theme = {
  id: 'factory', material: 'metal',
  sky: ['#12160f', '#20281e', '#334031', '#586b4d', '#d99a2e', '#a9b88a'],
  edge: '#f3f7d2', light: '#a7b0a2', mid: '#76827a', dark: '#4c5752', deep: '#2f3835',
  line: '#8d9a82', outline: '#0a0d09', void: '#050604', voidSpark: COLOR.red,
};
/** High up on a cold, clear morning. */
export const SNOW: Theme = {
  id: 'snow', material: 'rock',
  sky: ['#7f9bb6', '#a5bccd', '#cbd9e0', '#f1e6d4', '#647f9c', '#3f5774', '#ffffff'],
  edge: '#ffffff', light: '#d3e0ea', mid: '#7e90a8', dark: '#55657f', deep: '#3a4760',
  line: '#40536e', outline: '#182033', void: '#10141f', voidSpark: COLOR.red,
};
/** Cake for breakfast. */
export const CANDY: Theme = {
  id: 'candy', material: 'candy',
  sky: ['#f7b3c8', '#fbd0d4', '#fdeccf', '#e88aaa', '#b9dcc0', '#f3cd7c', '#a85a80'],
  edge: '#ffffff', light: '#ffe3ea', mid: '#c98953', dark: '#8a5034', deep: '#5e3127',
  line: '#a3476f', outline: '#3b1626', void: '#2a0f1c', voidSpark: COLOR.red,
};
/** Mushrooms that glow in the dark. */
export const CAVE: Theme = {
  id: 'cave', material: 'rock',
  sky: ['#0a1112', '#11201f', '#1c3531', '#33554a', '#d98f3c', '#f6d58c', '#a34d72'],
  edge: '#cfe85e', light: '#7d8f4c', mid: '#55694f', dark: '#3b4d46', deep: '#273632',
  line: '#7c8c6c', outline: '#060a0a', void: '#030505', voidSpark: COLOR.red,
};
/** Inside an old arcade machine. */
export const ARCADE: Theme = {
  id: 'arcade', material: 'tile',
  sky: ['#07040f', '#140a2b', '#28124c', '#4a2280', '#d9389f', '#f2d43c', '#3a93a6', '#e9e2ff'],
  edge: '#a6ff4a', light: '#f266bd', mid: '#b93594', dark: '#7a2476', deep: '#461a56',
  line: '#7d5aa8', outline: '#040208', void: '#020104', voidSpark: COLOR.red,
};
/** What is left of a temple, far from everything. */
export const SPACE: Theme = {
  id: 'space', material: 'rock',
  sky: ['#04050c', '#0d1122', '#1e2440', '#ecd9ad', '#c79a68', '#855a4c', '#ffffff', '#8a4a66'],
  edge: '#f4f0ff', light: '#aaa6bd', mid: '#7a768f', dark: '#524f68', deep: '#343247',
  line: '#7f7a99', outline: '#020308', void: '#000001', voidSpark: COLOR.red,
};

/** Every look a map can have. */
export const THEMES: readonly Theme[] =
  [SUNSET, PYRAMIDS, METRO, FOREST, CLOUDS, CITY, FACTORY, SNOW, CANDY, CAVE, ARCADE, SPACE];
