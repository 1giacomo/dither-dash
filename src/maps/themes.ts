import { SUNSET, type Theme } from '../design/theme';

/** Sandstone under a hot, dusty sky. */
export const PYRAMIDS: Theme = {
  id: 'pyramids', material: 'sandstone',
  sky: ['#f2c98a', '#e3a866', '#c98549', '#fff0c9'],
  edge: '#fff3cf', light: '#d9a05b', mid: '#b97a3f', dark: '#87522c', deep: '#5e3620',
  line: '#7a4a2a', outline: '#2c1710', void: '#2c1710', voidSpark: '#ee4427',
};
/** A tiled station at night. The edge is the yellow safety line. */
export const METRO: Theme = {
  id: 'metro', material: 'tile',
  sky: ['#15171c', '#2a2f37', '#465059', '#f4e9c8'],
  edge: '#ffd23e', light: '#e6e2d6', mid: '#b3b1a8', dark: '#6d6f70', deep: '#3a3e43',
  line: '#8b9196', outline: '#0a0b0e', void: '#050608', voidSpark: '#ee4427',
};
/** A happy little forest in the morning. */
export const FOREST: Theme = {
  id: 'forest', material: 'wood',
  sky: ['#fbeec2', '#cfe08e', '#8dbb58', '#4f8a3c'],
  edge: '#a6d83f', light: '#a9713d', mid: '#80502c', dark: '#573420', deep: '#3b2317',
  line: '#5c4326', outline: '#1d1a10', void: '#1d1a10', voidSpark: '#ee4427',
};
/** Above the weather. */
export const CLOUDS: Theme = {
  id: 'clouds', material: 'cloud',
  sky: ['#ffd9c2', '#ffbfae', '#f39aa0', '#fff6e6'],
  edge: '#ffffff', light: '#ffeef0', mid: '#f3c3d0', dark: '#c98aa8', deep: '#9c6189',
  line: '#a4688c', outline: '#3a1f3d', void: '#3a1f3d', voidSpark: '#ee4427',
};

/** Every look a map can have. */
export const THEMES: readonly Theme[] = [SUNSET, PYRAMIDS, METRO, FOREST, CLOUDS];
