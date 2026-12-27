import './ui/styles.css';
import { Game } from './core/Game';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const appRoot = document.getElementById('app-root') as HTMLElement;

new Game(canvas, appRoot);
